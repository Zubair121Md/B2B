# 01 — System Architecture & Design Decisions

> **Audience:** All engineers. Read before writing any code.
> **Purpose:** Explains the full system, why every decision was made, and how everything connects.

---

## 1. System Overview

Purple Patch Farms is a multi-sided B2B logistics platform. Unlike a simple e-commerce app, it manages a full supply chain:

```
Farm / Seller
    │
    │  lists products
    ▼
Platform Catalog
    │
    │  buyer browses + orders
    ▼
B2B Buyer Order
    │
    │  admin confirms + assigns
    ▼
Driver picks up from seller
    │
    │  driver delivers to market
    ▼
Market / Delivery Point
    │
    │  buyer receives + invoice generated
    ▼
Payment settled (instant or via payment link)
```

---

## 2. Application Architecture

### 2.1 Three-App Design

```
┌─────────────────────────────────────────────────────────────────┐
│                    INTERNET / USERS                              │
└─────────────────────────────────────────────────────────────────┘
         │                                │
         ▼                                ▼
┌─────────────────┐              ┌──────────────────────┐
│  ppf-customer-  │              │   ppf-admin-pwa      │
│  pwa (Vercel)   │              │   (Vercel)           │
│                 │              │                      │
│  - Login        │              │  - Orders mgmt       │
│  - Catalog      │              │  - Seller mgmt       │
│  - Cart         │              │  - Driver dispatch   │
│  - Checkout     │              │  - Reports           │
│  - Order history│              │  - Bill Now          │
│  - Tracking     │              │  - Route planning    │
└────────┬────────┘              └──────────┬───────────┘
         │                                  │
         │     HTTPS + Bearer Token         │
         │     + httpOnly cookie            │
         ▼                                  ▼
┌─────────────────────────────────────────────────────────────────┐
│                  ppf-backend-api (Render Standard)              │
│                                                                 │
│  ┌─────────┐  ┌────────────┐  ┌──────────┐  ┌──────────────┐  │
│  │  Auth   │  │   Orders   │  │ Products │  │    Reports   │  │
│  │ Service │  │  Service   │  │ Service  │  │   Service    │  │
│  └────┬────┘  └─────┬──────┘  └────┬─────┘  └──────┬───────┘  │
│       │             │              │                │           │
│       └─────────────┴──────────────┴────────────────┘           │
│                             │                                   │
│                        Prisma ORM                               │
└─────────────────────────────┬───────────────────────────────────┘
                              │
         ┌────────────────────┼─────────────────────┐
         │                    │                     │
         ▼                    ▼                     ▼
┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐
│  Supabase       │  │  Supabase       │  │  Razorpay       │
│  PostgreSQL     │  │  Storage        │  │  Payment API    │
│  (Primary DB)   │  │  (PDFs, images) │  │  (India PG)     │
└─────────────────┘  └─────────────────┘  └─────────────────┘
         │
         ▼
┌─────────────────────────────┐
│  Supabase Realtime          │
│  (WebSocket push to admin)  │
└─────────────────────────────┘
```

### 2.2 Why Not One App?

The admin and customer apps are **completely different products**:

| Dimension | Customer PWA | Admin PWA |
|-----------|-------------|-----------|
| Users | Hundreds of buyers | ~10 ops staff |
| Primary action | Browse, buy, track | Manage, dispatch, report |
| Data volume per screen | Product cards, 1 order | All orders, complex tables |
| Report queries | None | Heavy aggregations |
| Realtime needs | Order status polling | Full realtime dashboard |
| Performance impact | Slow report → buyer checkout broken | Isolated |

Keeping them separate means one can deploy/fail without affecting the other.

---

## 3. Infrastructure Decisions

### 3.1 Why Render Standard (Not Free)

```
Render Free Tier problems for a payment API:

Problem 1: Cold starts
  - Spins down after 15 minutes of no traffic
  - Takes 10-40 seconds to wake up
  - A buyer hits checkout → blank screen for 40 seconds → abandons
  - Razorpay webhook arrives → server asleep → webhook times out → Razorpay retries
  - Result: payment collected but order never marked PAID → support ticket chaos

Problem 2: Free tier minutes
  - 750 hours/month = 25 hours/day
  - A cron ping every 5 minutes = 288 pings/day
  - Each wakes the server = 288 × 30-40 seconds ≈ 2.5-3 hours/day used
  - 3 hours/day × 30 days = 90 hours on just keeping alive
  - That's 12% of your quota on pings, not actual users
  - PLUS: you only get 25 hours/day. After that = cold starts again

Solution: Render Standard at $7/month
  - Always on, always warm
  - Zero cold starts
  - Built-in cron jobs (don't count against any quota)
  - Singapore region (lowest latency to India)
```

### 3.2 Why Supabase for Database

| Need | Supabase Feature | Alternative |
|------|-----------------|-------------|
| PostgreSQL | Managed Postgres | Neon, PlanetScale |
| File storage | Supabase Storage | Cloudinary, S3 |
| Realtime push | Supabase Realtime | Pusher, Ably |
| Access control | Row Level Security | Application-level |
| Connection pooling | Built-in pgBouncer | Self-managed |

One service covers 4 needs. No extra accounts, no extra billing, no integration complexity.

**Supabase Free → Pro migration path:**
- Free: 500MB DB, 1GB storage, 50k realtime messages → good for launch/beta
- Pro ($25/mo): 8GB DB, 100GB storage, unlimited realtime → when you have 500+ active buyers

### 3.3 Why Vercel for Frontend

- Next.js is Vercel's own framework — zero config, perfect integration
- Edge CDN: static assets served from Mumbai PoP → <30ms latency in India
- Preview deploys: every PR gets a live URL automatically
- Free tier: 100GB bandwidth, unlimited projects, enough for production

### 3.4 Why Razorpay

- **India-first**: UPI, Rupay, all major Indian bank net banking, wallets
- **No USD conversion needed**: settles directly in INR to Indian bank account
- **Webhook quality**: reliable, documented, retry mechanism built in
- **Payment Links**: built-in feature for B2B invoice flows
- **Test mode**: full test environment with real-feeling UX, test card numbers

---

## 4. Request Flow — Complete Picture

### 4.1 Authenticated API Request

```
Browser (Customer PWA)
    │
    │  1. Request arrives (e.g. GET /orders)
    │
    ▼
Next.js (Vercel Edge)
    │
    │  2. Fetch with:
    │     - Authorization: Bearer <access_token>    ← stored in Zustand (memory only)
    │     - Cookie: refresh_token=<raw_token>       ← httpOnly, auto-sent by browser
    │     - credentials: 'include'
    │
    ▼
Express API (Render)
    │
    │  3. authMiddleware runs:
    │     - Extracts Bearer token
    │     - jwt.verify(token, JWT_ACCESS_SECRET)
    │     - Attaches decoded payload to req.user
    │     - If expired → 401
    │
    │  4. requireRole(['B2B_BUYER']) runs:
    │     - Checks req.user.role against allowed roles
    │     - If wrong role → 403
    │
    │  5. Controller handles request
    │     - Zod validates request body/query
    │     - Service performs business logic
    │     - Prisma queries database
    │
    ▼
Response → Browser
```

### 4.2 Token Refresh Flow (Automatic)

```
API returns 401 (access token expired)
    │
    ▼
API Client interceptor catches 401
    │
    │  Calls POST /auth/refresh
    │  with credentials: 'include' (refresh cookie sent automatically)
    │
    ▼
Backend /auth/refresh:
    - Reads refresh_token cookie
    - SHA-256 hashes it
    - Looks up hash in RefreshToken table
    - Validates: not revoked, not expired
    - Issues new access token
    - Revokes old refresh token row
    - Creates new refresh token row
    - Sets new refresh_token cookie
    │
    ▼
API Client:
    - Updates accessToken in Zustand store
    - Retries original request with new token
    - User never sees a login page
```

---

## 5. Data Flow — Order to Delivery

```
┌─────────────────────────────────────────────────────────────────┐
│                    COMPLETE ORDER LIFECYCLE                      │
└─────────────────────────────────────────────────────────────────┘

[BUYER] Adds items to cart
    → Cart state in Zustand (memory), NOT localStorage
    → Items: { productId, quantity } — NO prices stored client-side

[BUYER] Goes to checkout
    → crypto.randomUUID() generates idempotency key (once, on page mount)

[BUYER] Taps "Place Order"
    → POST /orders/create-order
    → Body: { items: [{productId, qty}], idempotencyKey, deliveryMarketId }

[BACKEND] Processes order creation
    → Checks idempotency: Order with this key + userId already exists? Return it. Stop.
    → Fetches prices from DB (NEVER trusts frontend price)
    → Validates stock for each item
    → Calls Razorpay Orders API (server-side, secret key never leaves backend)
    → Creates Order (PENDING) + OrderItems in DB transaction
    → Returns: { orderId, razorpayOrderId, amountInPaise, razorpayKeyId }

[BUYER] Razorpay modal opens
    → Loaded from checkout.razorpay.com (their CDN, not ours)
    → User sees UPI / card / net banking options

[USER] Pays successfully on Razorpay

[RAZORPAY] Fires webhook → POST /webhooks/razorpay
    → HMAC-SHA256 verified (timingSafeEqual)
    → PaymentEvent idempotency check
    → Order status → PAID
    → PaymentEvent record created

[BUYER] Frontend polling GET /orders/:id/status
    → Sees status: PAID
    → Shows success screen
    → Cart cleared

[ADMIN] Sees new paid order in dashboard (Supabase Realtime push)

[ADMIN] Confirms order → CONFIRMED
[ADMIN] Assigns Driver + Route → Shipment created → ASSIGNED

[DRIVER] Picks up from seller/warehouse → PICKED_UP
[DRIVER] Departs → IN_TRANSIT
[DRIVER] Delivers, uploads proof photo → DELIVERED

[SYSTEM] Invoice PDF generated, stored in Supabase Storage
[BUYER] Can download invoice from order detail page
```

---

## 6. Scaling Path

The architecture is designed to scale without re-architecture:

```
Phase 1 (0-100 buyers): Current setup
  Render Standard + Supabase Free = ~$7/month

Phase 2 (100-1000 buyers):
  Supabase Pro ($25/month) = more DB, more storage, PITR backups
  Total: ~$32/month

Phase 3 (1000+ buyers):
  Render → multiple instances (Render auto-scales)
  Supabase → read replicas for reports
  Consider: Redis for report caching (Upstash free tier → paid)
  Total: ~$100-200/month

The code architecture (service layer, separated repos, cursor-based queries)
does NOT need to change. Infrastructure scales under it.
```

---

## 7. Monitoring Architecture

```
Production Health Monitoring

Render Dashboard
  ├── Service health (auto-restart on crash)
  ├── CPU / Memory metrics
  ├── Deploy history + rollback
  └── Log streaming (searchable)

Supabase Dashboard
  ├── Query performance (pg_stat_statements)
  ├── Connection pool usage
  ├── Storage usage
  └── Realtime connection count

Razorpay Dashboard
  ├── Payment success/failure rates
  ├── Webhook delivery history
  ├── Settlement reports
  └── Dispute management

What to Alert On:
  ├── /health endpoint returns non-200 → immediate page
  ├── 5xx error rate > 1% in 5 minutes → page
  ├── Webhook 400 responses (signature mismatch) → investigate
  ├── DB connection exhaustion → urgent
  └── Any payment amount mismatch in AuditLog → critical
```

---

*Next: Read `02-DATABASE-SCHEMA.md` →*
