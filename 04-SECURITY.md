# 04 — Security Architecture & Threat Model

> **Every engineer reads this before writing their first endpoint.**
> Security is not additive. It is foundational. A system built insecurely cannot be secured later without a rewrite.

---

## Threat Model: STRIDE Analysis

| Threat | Example | Mitigation | Severity |
|--------|---------|-----------|----------|
| **S**poofing | Fake Razorpay webhook | HMAC-SHA256 + timingSafeEqual | CRITICAL |
| **T**ampering | Change price in checkout request | Price from DB only, never frontend | CRITICAL |
| **R**epudiation | "I never placed that order" | AuditLog + PaymentEvent with raw payload | HIGH |
| **I**nformation Disclosure | Stack trace in error response | Generic errors in production | HIGH |
| **D**enial of Service | Brute force login | Redis rate limiter per IP | HIGH |
| **E**levation of Privilege | B2B_BUYER accessing admin routes | Server-side role check on every route | CRITICAL |

---

## 1. Authentication Architecture

### 1.1 Why Dual Tokens (Not One JWT)

```
❌ Single long-lived JWT (common but wrong):
   - Stolen token = access until expiry (could be days/weeks)
   - No revocation possible (JWTs are stateless by design)
   - Logout is fake — token still works until expiry

✅ Our dual-token system:
   - Access token: 15 min. Stolen = 15 min max exposure. No DB needed to verify.
   - Refresh token: 90 days BUT httpOnly cookie (JavaScript cannot read it).
     Stored as SHA-256 hash in DB — raw value never persisted anywhere.
     Rotated on every use — stolen old token becomes invalid after legitimate use.
```

### 1.2 Token Storage — Why Memory Only

```
❌ localStorage — vulnerable to XSS
   Any <script> tag (including from a CDN you import) can do:
   localStorage.getItem('token') → stolen

❌ sessionStorage — same XSS problem

❌ Cookie (non-httpOnly) — still XSS vulnerable

✅ Zustand store (JS memory)
   - Cannot be read by other scripts
   - Cleared on tab close / page refresh
   - User re-authenticates silently via the httpOnly refresh cookie

✅ httpOnly cookie (refresh token only)
   - Browser sends it automatically with credentials: 'include'
   - NO JavaScript can read it — not even your own code
   - SameSite=Strict prevents CSRF (other sites cannot trigger a request that sends this cookie)
```

### 1.3 Full Auth Implementation

```typescript
// src/services/auth.service.ts

import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import crypto from 'crypto'
import { prisma } from '../prisma/client'
import { redis } from '../config/redis'
import { AppError } from '../utils/errors'
import { logger } from '../utils/logger'

const BCRYPT_ROUNDS = 12
const ACCESS_TOKEN_EXPIRY = '15m'
const REFRESH_TOKEN_EXPIRY_DAYS = 90
const REFRESH_TOKEN_EXPIRY_MS = REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex')
}

export function signAccessToken(payload: { sub: string; role: string; email: string }): string {
  return jwt.sign(payload, process.env.JWT_ACCESS_SECRET!, {
    expiresIn: ACCESS_TOKEN_EXPIRY,
    issuer: 'ppf-api',
    audience: 'ppf-client',
  })
}

export async function login(email: string, password: string, userAgent?: string, ipAddress?: string) {
  // 1. Find user — use SELECT without passwordHash first to check existence
  const user = await prisma.user.findUnique({
    where: { email: email.toLowerCase().trim() },
    select: {
      id: true, email: true, passwordHash: true,
      role: true, companyName: true, isActive: true
    }
  })

  // 2. Always run bcrypt even if user not found (prevents user enumeration via timing)
  const dummyHash = '$2b$12$dummy.hash.to.prevent.timing.attacks.on.user.lookup'
  const passwordToCheck = user?.passwordHash ?? dummyHash
  const isValid = await bcrypt.compare(password, passwordToCheck)

  if (!user || !isValid) {
    logger.warn('Failed login attempt', { email, ip: ipAddress })
    throw new AppError('Invalid email or password', 401) // Same message for both cases
  }

  if (!user.isActive) {
    throw new AppError('Account is inactive. Contact support.', 403)
  }

  // 3. Issue access token
  const accessToken = signAccessToken({
    sub: user.id,
    role: user.role,
    email: user.email,
  })

  // 4. Generate refresh token
  const rawRefreshToken = crypto.randomBytes(32).toString('hex') // 256-bit random
  const tokenHash = hashToken(rawRefreshToken)
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRY_MS)

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt,
      userAgent: userAgent ?? null,
      ipAddress: ipAddress ?? null,
    }
  })

  return {
    accessToken,
    rawRefreshToken, // sent as httpOnly cookie — never stored, never returned in JSON
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      companyName: user.companyName,
    }
  }
}

export async function refresh(rawToken: string, userAgent?: string, ipAddress?: string) {
  const tokenHash = hashToken(rawToken)

  const stored = await prisma.refreshToken.findUnique({ where: { tokenHash } })

  if (!stored) {
    // Token not found — could be a replay attack after rotation
    logger.warn('Unknown refresh token presented', { ip: ipAddress })
    throw new AppError('Invalid session', 401)
  }

  if (stored.revokedAt !== null) {
    // ALERT: This token was already revoked. Someone is replaying it.
    // This is a sign of token theft. Revoke ALL sessions for this user.
    logger.error('SECURITY: Revoked refresh token reused — possible token theft', {
      userId: stored.userId,
      ip: ipAddress,
      tokenCreatedAt: stored.createdAt,
    })

    await prisma.refreshToken.updateMany({
      where: { userId: stored.userId, revokedAt: null },
      data: { revokedAt: new Date() }
    })

    throw new AppError('Session invalidated for security. Please login again.', 401)
  }

  if (stored.expiresAt < new Date()) {
    throw new AppError('Session expired. Please login again.', 401)
  }

  const user = await prisma.user.findUnique({
    where: { id: stored.userId },
    select: { id: true, email: true, role: true, companyName: true, isActive: true }
  })

  if (!user || !user.isActive) {
    throw new AppError('Account inactive', 403)
  }

  // Rotate: revoke old token, create new one
  const newRawToken = crypto.randomBytes(32).toString('hex')
  const newTokenHash = hashToken(newRawToken)
  const newExpiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRY_MS)

  await prisma.$transaction([
    prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() }
    }),
    prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: newTokenHash,
        expiresAt: newExpiresAt,
        userAgent: userAgent ?? null,
        ipAddress: ipAddress ?? null,
      }
    })
  ])

  const newAccessToken = signAccessToken({ sub: user.id, role: user.role, email: user.email })

  return { accessToken: newAccessToken, rawRefreshToken: newRawToken, user }
}

export async function logout(rawToken: string) {
  const tokenHash = hashToken(rawToken)
  await prisma.refreshToken.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() }
  })
}
```

### 1.4 Auth Middleware

```typescript
// src/middleware/auth.ts

import { Request, Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'
import { UserRole } from '@prisma/client'
import { AppError } from '../utils/errors'

interface JWTPayload {
  sub: string
  role: UserRole
  email: string
  iat: number
  exp: number
}

declare global {
  namespace Express {
    interface Request {
      user: JWTPayload
    }
  }
}

export function authMiddleware(req: Request, _res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization

  if (!authHeader?.startsWith('Bearer ')) {
    throw new AppError('Authentication required', 401)
  }

  const token = authHeader.slice(7)

  try {
    const decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET!, {
      issuer: 'ppf-api',
      audience: 'ppf-client',
    }) as JWTPayload

    req.user = decoded
    next()
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      throw new AppError('Token expired', 401)
    }
    throw new AppError('Invalid token', 401)
  }
}

// Role guard — always use AFTER authMiddleware
export function requireRole(roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      throw new AppError('Authentication required', 401)
    }
    if (!roles.includes(req.user.role)) {
      throw new AppError('Insufficient permissions', 403)
    }
    next()
  }
}
```

---

## 2. API Security Hardening

### 2.1 Helmet Configuration

```typescript
// src/middleware/security.ts
import helmet from 'helmet'
import cors from 'cors'

export const helmetConfig = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      imgSrc: ["'self'", 'data:', 'https://*.supabase.co'],
      connectSrc: ["'self'"],
      frameSrc: ["'none'"],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: [],
    },
  },
  hsts: {
    maxAge: 31536000,          // 1 year in seconds
    includeSubDomains: true,
    preload: true,
  },
  frameguard: { action: 'deny' },       // X-Frame-Options: DENY
  noSniff: true,                         // X-Content-Type-Options: nosniff
  xssFilter: true,
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
})

const allowedOrigins = [
  process.env.FRONTEND_CUSTOMER_URL!,
  process.env.FRONTEND_ADMIN_URL!,
].filter(Boolean)

export const corsConfig = cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (same-origin, Postman in dev, webhooks)
    if (!origin) return callback(null, true)
    if (allowedOrigins.includes(origin)) return callback(null, true)
    callback(new Error(`CORS: ${origin} not allowed`))
  },
  credentials: true,       // required for httpOnly cookie
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
})
```

### 2.2 Input Validation (Zod Schemas)

```typescript
// src/validators/order.validator.ts
import { z } from 'zod'

export const createOrderSchema = z.object({
  items: z.array(z.object({
    productId: z.string().uuid('Invalid product ID'),
    quantity: z.number().int().positive().max(10000, 'Quantity too large'),
  })).min(1, 'Cart cannot be empty').max(100, 'Too many items in one order'),

  idempotencyKey: z.string().uuid('Idempotency key must be a UUID'),

  deliveryMarketId: z.string().uuid().optional(),

  notes: z.string().max(500).optional(),
})

export const loginSchema = z.object({
  email: z.string().email('Invalid email').toLowerCase().trim(),
  password: z.string().min(1, 'Password required').max(200), // max prevents DoS via huge bcrypt input
})

export const registerSchema = z.object({
  email: z.string().email().toLowerCase().trim(),
  password: z.string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain uppercase letter')
    .regex(/[0-9]/, 'Password must contain a number')
    .max(200),
  companyName: z.string().min(2).max(200).trim(),
  phone: z.string().regex(/^\+?[0-9]{10,15}$/).optional(),
})

// Middleware factory
export function validate(schema: z.ZodSchema) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body)
    if (!result.success) {
      return res.status(400).json({
        error: 'Validation failed',
        details: result.error.errors.map(e => ({
          field: e.path.join('.'),
          message: e.message,
        }))
      })
    }
    req.body = result.data  // use parsed/sanitized data
    next()
  }
}
```

### 2.3 Centralized Error Handler

```typescript
// src/middleware/errorHandler.ts
import { Request, Response, NextFunction } from 'express'
import { logger } from '../utils/logger'

export class AppError extends Error {
  constructor(
    public message: string,
    public statusCode: number = 500,
    public code?: string,
  ) {
    super(message)
    this.name = 'AppError'
  }
}

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
) {
  // Log full error server-side (with stack trace)
  logger.error('Request error', {
    error: err.message,
    stack: err.stack,
    method: req.method,
    path: req.path,
    userId: req.user?.id,
    ip: req.ip,
  })

  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
    })
  }

  // Prisma errors — map to safe messages
  if (err.constructor.name === 'PrismaClientKnownRequestError') {
    const prismaErr = err as any
    if (prismaErr.code === 'P2002') {
      return res.status(409).json({ error: 'Resource already exists' })
    }
    if (prismaErr.code === 'P2025') {
      return res.status(404).json({ error: 'Resource not found' })
    }
    // Don't leak other Prisma error details
    return res.status(400).json({ error: 'Database operation failed' })
  }

  // Generic 500 — NEVER leak stack trace in production
  const isProd = process.env.NODE_ENV === 'production'
  return res.status(500).json({
    error: isProd ? 'Internal server error' : err.message,
    ...(isProd ? {} : { stack: err.stack }),
  })
}
```

---

## 3. Webhook Security (Critical Path)

```typescript
// src/controllers/webhook.controller.ts
import { Request, Response } from 'express'
import crypto from 'crypto'
import { prisma } from '../prisma/client'
import { enqueueInvoiceGeneration, enqueueOrderEmail } from '../queues'
import { logger } from '../utils/logger'

export async function handleRazorpayWebhook(req: Request, res: Response) {
  // STEP 1: Verify signature FIRST — before touching anything else
  const signature = req.headers['x-razorpay-signature'] as string
  const rawBody = req.body // Buffer — must use express.raw() for this route

  if (!signature) {
    logger.warn('Webhook missing signature header', { ip: req.ip })
    return res.status(400).json({ error: 'Missing signature' })
  }

  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET!
  const expectedSig = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex')

  // timingSafeEqual: prevents timing attacks
  // (if you use ===, an attacker can measure response time to guess signature byte by byte)
  const sigBuffer = Buffer.from(signature, 'hex')
  const expectedBuffer = Buffer.from(expectedSig, 'hex')

  const isValid = sigBuffer.length === expectedBuffer.length &&
    crypto.timingSafeEqual(sigBuffer, expectedBuffer)

  if (!isValid) {
    logger.warn('Webhook signature mismatch — possible spoofing attempt', {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    })
    return res.status(400).json({ error: 'Invalid signature' })
  }

  // STEP 2: Parse payload (safe — signature already verified)
  let payload: any
  try {
    payload = JSON.parse(rawBody.toString())
  } catch {
    return res.status(400).json({ error: 'Invalid JSON payload' })
  }

  const razorpayEventId = payload.id
  const eventType = payload.event

  if (!razorpayEventId || !eventType) {
    return res.status(400).json({ error: 'Malformed webhook payload' })
  }

  // STEP 3: Idempotency check — Razorpay retries webhooks on timeout
  // Without this, one payment could mark an order PAID multiple times
  const existingEvent = await prisma.paymentEvent.findUnique({
    where: { razorpayEventId }
  })
  if (existingEvent) {
    logger.info('Duplicate webhook received, skipping', { razorpayEventId, eventType })
    return res.status(200).json({ status: 'already_processed' })
  }

  // STEP 4: Process event inside a transaction
  let orderId: string | null = null

  try {
    await prisma.$transaction(async (tx) => {
      let order: any = null

      if (eventType === 'payment.captured') {
        const razorpayOrderId = payload.payload?.payment?.entity?.order_id
        if (!razorpayOrderId) throw new Error('Missing order_id in payment.captured')

        order = await tx.order.findFirst({
          where: { razorpayOrderId }
        })
        if (!order) throw new Error(`Order not found for razorpayOrderId: ${razorpayOrderId}`)

        await tx.order.update({
          where: { id: order.id, status: 'PENDING' }, // status guard
          data: { status: 'PAID' }
        })

      } else if (eventType === 'payment.failed') {
        const razorpayOrderId = payload.payload?.payment?.entity?.order_id
        if (!razorpayOrderId) throw new Error('Missing order_id in payment.failed')

        order = await tx.order.findFirst({ where: { razorpayOrderId } })
        if (order) {
          await tx.order.update({
            where: { id: order.id },
            data: { status: 'FAILED' }
          })
        }

      } else if (eventType === 'payment_link.paid') {
        const paymentLinkId = payload.payload?.payment_link?.entity?.id
        if (!paymentLinkId) throw new Error('Missing payment_link id')

        order = await tx.order.findFirst({
          where: { paymentLinkId, status: { in: ['PENDING', 'INVOICED'] } }
        })
        if (order) {
          await tx.order.update({
            where: { id: order.id },
            data: { status: 'PAID' }
          })
        }
      }

      // STEP 5: Always record PaymentEvent (for audit + idempotency)
      await tx.paymentEvent.create({
        data: {
          orderId: order?.id ?? 'unknown',
          razorpayEventId,
          eventType,
          rawPayload: payload,    // full raw payload — essential for debugging
          razorpayPaymentId: payload.payload?.payment?.entity?.id ?? null,
        }
      })

      orderId = order?.id ?? null
    })

  } catch (err: any) {
    logger.error('Webhook processing failed', {
      error: err.message,
      razorpayEventId,
      eventType,
    })
    // Return 500 → Razorpay will retry
    return res.status(500).json({ error: 'Processing failed' })
  }

  // STEP 6: Respond 200 IMMEDIATELY — then do async work
  // Razorpay marks webhook as failed if no 200 within ~5 seconds
  res.status(200).json({ status: 'ok' })

  // Fire-and-forget after response sent
  if (orderId && eventType === 'payment.captured') {
    enqueueInvoiceGeneration(orderId).catch(logger.error)
    enqueueOrderEmail(/* buyer email */'', orderId).catch(logger.error)
  }
}
```

---

## 4. Penetration Testing Checklist

Run all of these manually before any production launch. Document results.

### 4.1 Authentication

```bash
# Test 1: Brute force protection
for i in {1..6}; do
  curl -X POST https://api.ppf.com/auth/login \
    -H "Content-Type: application/json" \
    -d '{"email":"test@test.com","password":"wrong"}' \
    -w "\nStatus: %{http_code}\n"
done
# Expected: First 5 return 401. 6th returns 429 Too Many Requests.

# Test 2: Expired token rejected
ACCESS_TOKEN=$(curl -X POST .../auth/login -d '...' | jq -r .accessToken)
sleep 901  # wait 15 minutes + 1 second
curl -H "Authorization: Bearer $ACCESS_TOKEN" .../orders
# Expected: 401 Unauthorized

# Test 3: Admin route with buyer token
BUYER_TOKEN="..."
curl -H "Authorization: Bearer $BUYER_TOKEN" .../admin/orders
# Expected: 403 Forbidden

# Test 4: Refresh token rotation
OLD_COOKIE="refresh_token=old_raw_token"
# Use legitimate refresh once (rotates the token)
curl -X POST .../auth/refresh --cookie "$OLD_COOKIE"
# Try to reuse old token
curl -X POST .../auth/refresh --cookie "$OLD_COOKIE"
# Expected: 401 — old token revoked after first use

# Test 5: Role escalation attempt
curl -X POST .../auth/register \
  -d '{"email":"x@x.com","password":"Abcd1234","companyName":"x","role":"SUPER_ADMIN"}'
# Expected: role is ignored, user created as B2B_BUYER
```

### 4.2 Payment Security

```bash
# Test 6: Price tampering
# Create order — intercept /orders/create-order — modify priceInPaise in the request
# Expected: Price comes from DB, tampered price is ignored

# Test 7: Webhook replay
VALID_PAYLOAD='{"id":"evt_test123",...}'
VALID_SIG="real_computed_sig"
# Send the same webhook twice
curl -X POST .../webhooks/razorpay \
  -H "x-razorpay-signature: $VALID_SIG" \
  -d "$VALID_PAYLOAD"
curl -X POST .../webhooks/razorpay \
  -H "x-razorpay-signature: $VALID_SIG" \
  -d "$VALID_PAYLOAD"
# Expected: First returns 200 {status:ok}. Second returns 200 {status:already_processed}.
# Order PAID exactly once.

# Test 8: Fake webhook signature
curl -X POST .../webhooks/razorpay \
  -H "x-razorpay-signature: fakesignature" \
  -d '{"id":"evt_fake","event":"payment.captured"}'
# Expected: 400 Invalid signature. Order not touched.

# Test 9: IDOR — access another buyer's order
BUYER_A_TOKEN="..."
BUYER_B_ORDER_ID="..."
curl -H "Authorization: Bearer $BUYER_A_TOKEN" .../orders/$BUYER_B_ORDER_ID/status
# Expected: 404 or 403 — never returns another buyer's order
```

### 4.3 Injection Attacks

```bash
# Test 10: SQL injection via email field
curl -X POST .../auth/login \
  -d '{"email":"admin@ppf.com'\'' OR 1=1 --","password":"x"}'
# Expected: 401 Invalid email or password (Zod validation rejects invalid email format)

# Test 11: SQL injection in search params
curl ".../products?search=tomato%27%3BDROP%20TABLE%20users%3B--"
# Expected: Empty results or validation error. Never SQL error. Never data corruption.

# Test 12: XSS via product name (stored XSS test)
# Create product with name: <script>alert(document.cookie)</script>
# View product in admin panel
# Expected: Rendered as text — no script executes
```

### 4.4 Infrastructure

```bash
# Test 13: CORS enforcement
curl -H "Origin: https://evil-site.com" .../orders \
  -H "Authorization: Bearer $TOKEN"
# Expected: No Access-Control-Allow-Origin header for evil-site.com

# Test 14: HTTP to HTTPS redirect
curl -v http://api.purplepatchfarms.com/health
# Expected: 301/302 redirect to https://

# Test 15: Sensitive headers not exposed
curl -I https://api.purplepatchfarms.com/health
# Expected: X-Powered-By header absent (helmet removes it)
# Expected: Server header shows nginx or nothing (not "Express")
```

---

## 5. Incident Response Runbook

### Severity Levels

| Severity | Example | Response Time | Who Acts |
|----------|---------|--------------|---------|
| P0 | Payment system down, all transactions failing | 15 minutes | All hands |
| P1 | Payment amount discrepancy detected | 1 hour | Tech Lead + PM |
| P2 | Admin panel inaccessible | 4 hours | Backend team |
| P3 | Slow report queries | Next business day | Backend team |

### P0: Payment System Down

```
1. Check Render service health → https://status.render.com
2. Check Razorpay status → https://status.razorpay.com
3. Check Supabase status → https://status.supabase.com
4. Check recent deploy: did something deploy in the last 30 min?
   → kubectl rollout undo deployment/ppf-api   (K8s)
   → Render Dashboard → Rollback button         (Render)
5. Check logs for errors: kubectl logs -f deployment/ppf-api
6. If webhook failures: check /webhooks/razorpay in Razorpay dashboard
   → Razorpay shows delivery history + error responses
7. Communicate status to PM → PM communicates to affected buyers
```

### P1: Payment Discrepancy

```
1. DO NOT process any manual refunds until you understand what happened
2. Check PaymentEvent table: SELECT * FROM payment_events WHERE order_id = X
3. Cross-reference with Razorpay Dashboard → Payments → filter by date
4. Compare: Razorpay captured amount vs Order.totalInPaise
5. If discrepancy: escalate to Razorpay support immediately
   → Email: support@razorpay.com with payment ID, amount, timestamp
6. Log full incident in AuditLog manually if needed
7. Notify affected user within 24 hours
```

### Security Breach Response

```
1. Suspected credential leak:
   → Immediately rotate: JWT_ACCESS_SECRET + JWT_REFRESH_SECRET
   → Rotating JWT secrets invalidates ALL active sessions platform-wide
   → All users are forced to login again (acceptable for security event)

2. Database breach:
   → Rotate DATABASE_URL password in Supabase immediately
   → RLS means attacker without service_role sees nothing, but assume worst
   → Notify users per local data protection law (72hr GDPR / IT Act)

3. Razorpay keys compromised:
   → Deactivate compromised keys in Razorpay dashboard immediately
   → Generate new keys
   → Update production environment variables
   → Test webhook signature with new secret
```
