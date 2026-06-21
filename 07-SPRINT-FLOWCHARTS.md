# 07 — Sprint Plan & Team Handbook

---

## 8-Week Sprint Roadmap to Production MVP

### Sprint 0 — Week 0: Infrastructure (BLOCKING — do this first)

**Exit criteria: Every engineer can run the full stack locally with `docker compose up`**

| Task | Owner | Done When |
|------|-------|-----------|
| Supabase project created, Mumbai region | DevOps | `psql $DATABASE_URL -c "SELECT 1"` succeeds |
| Razorpay test account + webhook configured | PM + DevOps | Test webhook sends, API returns 200 |
| GitHub repos created with branch protection | DevOps | PRs require 1 review on `main` |
| Docker Compose working locally | DevOps | `docker compose up` → API, Postgres, Redis all healthy |
| Upstash Redis provisioned | DevOps | `redis-cli -u $REDIS_URL ping` returns PONG |
| Render Standard service created | DevOps | `/health` returns 200 at Render URL |
| Vercel projects created for both PWAs | DevOps | Deployments green |
| `.env.example` committed, `.env` gitignored | All | `git log --all -- .env` returns nothing |
| 1Password vault created, all secrets stored | PM | Every engineer has access |
| All engineers: `docker compose up` works locally | All | No "works on my machine" exceptions |

---

### Sprint 1 — Weeks 1-2: Foundation

**Goal: Auth works end-to-end. Product catalog readable. No payments yet.**

```
Backend (BE-1 + BE-2):
  Week 1:
    [ ] B1: Project scaffold — Express + TypeScript + ESLint + Prettier + Winston
    [ ] B2: Prisma schema + migration + seed (all 14 tables)
    [ ] B3: Auth endpoints — register, login, refresh, logout
    [ ] Unit tests for auth service (bcrypt, JWT, token rotation)

  Week 2:
    [ ] Product CRUD endpoints (admin + buyer catalog)
    [ ] Market + Seller management endpoints
    [ ] Rate limiting (Redis) on /auth/login
    [ ] Error handler + request metrics middleware

Frontend (FE-1 + FE-2):
  Week 1:
    [ ] C1: Customer PWA scaffold + PWA manifest + service worker
    [ ] C2: Login page + Zustand auth store + API client with refresh interceptor
    [ ] Route protection middleware

  Week 2:
    [ ] A1: Admin PWA scaffold + sidebar layout + login
    [ ] Product catalog page (buyer)
    [ ] Admin dashboard skeleton

QA:
  [ ] Write test plan for auth flow
  [ ] Manual test: login → access protected route → logout → try again → 401
  [ ] Manual test: wait 15min → access → auto-refresh → success
```

---

### Sprint 2 — Weeks 3-4: Core Ordering + Payments

**Goal: Buyer can place an order, pay, see PAID status. Webhook works.**

```
Backend:
  Week 3:
    [ ] B5: POST /orders/create-order (with idempotency + stock decrement)
    [ ] B6: POST /webhooks/razorpay (MUST have Tech Lead review before merge)
    [ ] GET /orders/:id/status (polling endpoint)
    [ ] BullMQ queues: invoice + email jobs

  Week 4:
    [ ] B4: Admin order management (list, detail, status update)
    [ ] POST /admin/orders/:id/assign-driver
    [ ] Shipment status management

Frontend:
  Week 3:
    [ ] C3: Cart store (Zustand) + Add to cart flow
    [ ] Checkout page: idempotency key generation + order creation
    [ ] Razorpay checkout modal integration

  Week 4:
    [ ] POST /auth/refresh poll loop (status polling after payment)
    [ ] Success/failure/pending states after payment
    [ ] A2: Admin orders table + order detail page

QA:
  [ ] Payment happy path: add to cart → checkout → pay (test card) → see PAID
  [ ] Payment failure path: use Razorpay test failure card → see FAILED
  [ ] Idempotency: double-tap checkout button → only 1 order created
  [ ] Webhook replay: send same webhook twice → order PAID exactly once
```

---

### Sprint 3 — Weeks 5-6: Full Logistics Layer

**Goal: Drivers assigned. Deliveries tracked. Reports working.**

```
Backend:
  [ ] Driver + Route management endpoints
  [ ] Shipment status updates (PICKED_UP, DELIVERED)
  [ ] Proof photo upload → Supabase Storage
  [ ] B7: All 6 report endpoints with Redis caching
  [ ] B7: POST /admin/orders/:id/generate-payment-link
  [ ] Supabase Realtime integration (publish on order/shipment status change)

Frontend:
  [ ] C4: Order history page (buyer) + order detail with tracking steps
  [ ] Invoice download (signed Supabase Storage URL)
  [ ] A3: Reports dashboard (all 6 reports) with date pickers + CSV export
  [ ] A4: Shipment management + driver assignment modal
  [ ] A4: Route builder with market sequencing
  [ ] Admin: Supabase Realtime subscription → toast on order status change

QA:
  [ ] Full lifecycle test: place order → pay → assign driver → delivered → invoice downloadable
  [ ] Consolidation report matches expected totals for test orders
  [ ] Payment link: generate → buyer opens link → pays → admin sees PAID
```

---

### Sprint 4 — Weeks 7-8: Hardening + Production

**Goal: Security-hardened, monitored, zero known vulnerabilities. Real users.**

```
Security (Tech Lead + All):
  [ ] Full security audit per 04-SECURITY.md
  [ ] Run all 15 pen test cases, document results
  [ ] Dependency audit: npm audit --audit-level=high (zero high/critical)
  [ ] Scan for hardcoded secrets (secretlint)
  [ ] Verify: no NEXT_PUBLIC_ except RAZORPAY_KEY_ID and API_URL
  [ ] CSP headers: tested with browser dev tools (no CSP violations)
  [ ] HSTS preloading verified

DevOps:
  [ ] K8s manifests reviewed if migrating, OR Render health checks verified
  [ ] CI/CD pipeline: all quality gates passing
  [ ] Uptime monitoring configured (Better Uptime / UptimeRobot)
  [ ] Render alerts: 5xx rate, service crash, deploy failure
  [ ] Supabase keepalive cron configured and tested

QA:
  [ ] Full Playwright E2E suite: buyer journey + admin journey
  [ ] Load test: simulate 50 concurrent checkout requests → no 5xx
  [ ] PWA install prompt working on Android Chrome
  [ ] Service worker update detection working

Launch:
  [ ] UAT with real users (3-5 real buyers from Purple Patch Farms)
  [ ] All UAT feedback resolved
  [ ] Switch Razorpay from test keys to LIVE keys
  [ ] Update webhook URL to production if changed
  [ ] PM sign-off
  [ ] LAUNCH 🚀
```

---

## Definition of Done

**A feature is DONE when ALL of the following are true. Not most. ALL.**

```
□ Code compiles with zero TypeScript errors
□ ESLint passes with zero errors (warnings acceptable, errors not)
□ Unit tests written for all business logic functions
□ Unit tests pass (npm run test)
□ PR reviewed and approved by required reviewers
□ All PR reviewer comments addressed (not just acknowledged)
□ Deployed to staging and manually verified by developer
□ QA engineer has executed the test cases and signed off
□ Zero security checklist items flagged in PR review
□ Product Manager has verified acceptance criteria met
□ Deployed to production with zero 5xx errors in first 30 minutes
□ AuditLog rows created for all admin write operations (if applicable)
```

---

## 8. Team Handbook

### Git Workflow

```
Branch naming:
  feature/order-idempotency       ← new feature
  fix/webhook-duplicate-processing ← bug fix
  hotfix/payment-link-null-crash  ← emergency production fix
  chore/upgrade-prisma-5.8        ← dependency, tooling
  docs/api-reference-update       ← documentation only

Branch rules:
  main     → production. Requires PR + Tech Lead approval. Tag every release.
  staging  → pre-prod testing. Feature branches merge here first.
  feature/* → your work. Branch from staging. PR to staging when ready.

NEVER:
  - Push directly to main (branch protection enforced)
  - Merge your own PR without review
  - Merge on Fridays (no production changes before weekend)
  - Commit .env or any secret (git hooks prevent this)
```

### Pull Request Template

```markdown
## What Changed
[2-3 sentences describing what this PR does]

## Why
[Business reason or ticket link]

## How to Test
1. [Exact steps to verify this works]
2. [Including any test credentials or setup needed]

## Security Checklist
- [ ] No hardcoded secrets
- [ ] Input validated with Zod
- [ ] Auth + role check on new routes
- [ ] No stack trace in error responses
- [ ] Prices from DB only (if payment-related)

## AuditLog
- [ ] Admin write operations log to AuditLog (if applicable)

## Breaking Changes
[None / or describe what breaks and migration path]
```

### Code Review Standards

**Every PR reviewer MUST check:**

```
Authentication & Authorization:
  □ Is every new route protected with authMiddleware?
  □ Does every admin route have requireRole(['ADMIN'])?
  □ Is role checked server-side (not trusting req.body.role)?

Payment Integrity:
  □ Is price coming from DB? (never req.body.price)
  □ Is all monetary arithmetic integer paise? (no floats)

Input Validation:
  □ Does every new endpoint have a Zod schema?
  □ Is schema applied BEFORE business logic?

Error Handling:
  □ Does any error path return a stack trace?
  □ Does any error path return raw Prisma/DB error?

Secrets:
  □ Any hardcoded key, password, token, or connection string?
  □ Any NEXT_PUBLIC_ variable that shouldn't be public?

Logging:
  □ Is any password, token, or PII being logged?

Database:
  □ Any N+1 queries? (nested loops with DB calls)
  □ Any raw SQL with string interpolation? (injection risk)
  □ Missing index for new query pattern?

Tests:
  □ Is there a test for the happy path?
  □ Is there a test for the main failure path?
```

**Non-negotiable PR blockers (cannot merge regardless of other quality):**

1. Hardcoded secret of any kind
2. Stack trace returned to client in production path
3. Admin route without server-side role check
4. Price accepted from client for payment calculation
5. Token stored in localStorage
6. CORS wildcard with credentials:true
7. Missing Zod validation on new endpoint
8. N+1 query in a response path (background jobs: OK)

### Incident Protocol

```
P0 — Production down (payment system, all users affected)
  ← Immediate (15 min) — all hands
  1. Check status pages: render.com/status, status.supabase.com, razorpay.com/status
  2. Check recent deploy: Render dashboard → Deployments
     → If deploy in last 30 min: rollback immediately
  3. Check Render logs: any 500s? OOM? DB connection errors?
  4. If DB issue: check Supabase dashboard → Database → Logs
  5. PM communicates to affected users within 30 minutes
  6. Post-mortem document within 48 hours

P1 — Payment discrepancy
  ← 1 hour — Tech Lead + PM
  1. STOP: do not process any manual refunds until cause is known
  2. Check PaymentEvent table for the order
  3. Cross-check with Razorpay Dashboard → Payments
  4. If amounts differ: email support@razorpay.com with payment ID
  5. Notify buyer within 24 hours

P2 — Feature broken (not payment, not all users)
  ← 4 hours during business hours
  Create GitHub issue, assign, fix in hotfix branch, PR + deploy

P3 — Performance degraded (slow, not failing)
  ← Next business day
  Check Supabase query performance, check report cache TTLs,
  check for missing indexes

On-call rotation: Tech Lead primary, Backend Lead secondary.
  PagerDuty escalation after 15 minutes of no response.
```

---

# 08 — System Flowcharts

## Complete User Journey Maps

### Flow 1: New B2B Buyer Onboarding

```
Buyer opens app
    │
    ▼
/register page
    │
    ├─ Fill: email, password, company name, phone
    ├─ POST /auth/register
    └─ Server: validate → hash password → create User (isActive=false pending approval)
         │
         ▼
    "Account created. Pending admin approval."
         │
         ▼
    [Admin receives notification in admin dashboard]
    /admin/pending-customers
         │
         ├─ Admin reviews company details
         │
         ├─ APPROVE: PATCH /admin/pending-customers/:id/approve
         │    → isActive = true
         │    → Buyer receives approval email
         │    → Buyer can now login
         │
         └─ REJECT: PATCH /admin/pending-customers/:id/reject
              → Rejection reason stored
              → Buyer receives rejection email
```

### Flow 2: Full Purchase Lifecycle

```
[BUYER AUTHENTICATED]
    │
    ▼
/catalog
├── GET /products?search=&limit=20 (cursor pagination)
├── Browse, search, filter
└── Add items to cart (Zustand — memory only)
    │
    ▼
/cart (cart review)
├── See items, quantities, prices (from Zustand)
├── Adjust quantities
└── "Proceed to Checkout"
    │
    ▼
/checkout
├── crypto.randomUUID() → idempotencyKey (stored in useRef — stable across re-renders)
├── POST /orders/create-order
│     Body: { items, idempotencyKey, deliveryMarketId? }
│     │
│     ├─ IDEMPOTENCY HIT → return existing order (buyer double-tapped)
│     │
│     └─ NEW ORDER:
│           Fetch prices from DB
│           Validate stock
│           Create Razorpay Order (server-side)
│           Create Order PENDING + OrderItems
│           Decrement stock
│           Return { razorpayOrderId, amountInPaise, razorpayKeyId }
│
├── Load checkout.razorpay.com/v1/checkout.js
├── Open Razorpay modal
│
├── [USER PAYS]
│
├── Razorpay handler fires (client-side callback)
│   ← DO NOT trust this for success. It can be forged.
│
└── START POLLING: GET /orders/:id/status every 2000ms
      │
      ├─ status = PAID within 30s → SUCCESS screen, clearCart()
      │
      ├─ status = FAILED → show "payment failed, try again"
      │
      └─ 30s elapsed, still PENDING → "We're confirming your payment..."
           (webhook may be slightly delayed — show reassurance, not failure)
```

### Flow 3: Admin Operations — Order to Delivery

```
[NEW PAID ORDER appears in admin dashboard via Supabase Realtime]
    │
    ▼
/admin/orders → Status badge: PAID
    │
    ├─ Admin reviews: buyer, items, quantities, delivery market
    │
    ├─ PATCH /admin/orders/:id/status { status: "CONFIRMED" }
    │   → AuditLog entry
    │
    ▼
Assign to driver:
    │
    ├─ POST /admin/orders/:id/assign-driver { driverId, routeId }
    │   → Creates Shipment (ASSIGNED)
    │   → Driver receives notification
    │   → AuditLog entry
    │
    ▼
[DRIVER opens Driver view — future: driver mobile app or PWA]
    │
    ├─ PATCH /admin/shipments/:id/status { status: "PICKED_UP" }
    │   → Records pickedUpAt timestamp
    │
    ├─ PATCH /admin/shipments/:id/status { status: "IN_TRANSIT" }
    │
    └─ PATCH /admin/shipments/:id/status { status: "DELIVERED" }
         │ → Body includes: proofImageUrl (uploaded to Supabase Storage)
         │ → Records deliveredAt timestamp
         │
         ▼
    Order → DELIVERED
    Invoice auto-generated (BullMQ job):
         ├─ Compute totals from OrderItems
         ├─ Generate PDF
         ├─ Upload to Supabase Storage
         ├─ Create Invoice record with invoiceNumber (PPF-2024-00001)
         └─ Buyer can download from /orders/:id
```

### Flow 4: B2B Payment Link (Invoice Flow)

```
Admin identifies order that needs invoicing (large B2B order, net-30 terms):
    │
    ▼
/admin/orders/:id
    │
    └─ "Generate Payment Link" button
         │
         ▼
    POST /admin/orders/:id/generate-payment-link
         │
         ├─ Razorpay Payment Links API: paymentLinks.create({
         │     amount: order.totalInPaise,
         │     currency: "INR",
         │     description: `Order ${order.id}`,
         │     callback_url: "https://app.ppf.com/orders/:id",
         │     expire_by: 7 days from now
         │   })
         │
         ├─ Store paymentLinkId on Order
         ├─ Order status → INVOICED
         ├─ AuditLog entry
         │
         └─ Response: { paymentLinkUrl: "https://rzp.io/i/xxx" }
              │
              ▼
    Admin copies URL → sends to buyer via WhatsApp/email
              │
              ▼
    [BUYER clicks link — opens Razorpay-hosted page]
    [BUYER pays via UPI/card/net banking]
              │
              ▼
    Razorpay fires: POST /webhooks/razorpay
    Event: payment_link.paid
    Matched by: paymentLinkId (stored on Order)
    Order → PAID
    Invoice PDF generated
```

### Flow 5: Refresh Token Rotation Security Model

```
[T=0] User logs in
  → Access token issued (expires T+15min)
  → Refresh token R1 issued, H(R1) stored in DB
  → Cookie: refresh_token = R1 (httpOnly, Secure)

[T=14min] Access token about to expire
  → API returns 401
  → Client sends POST /auth/refresh with cookie (browser auto-includes)
  → Server: H(R1) found, valid, not revoked
  → Server: R1 revoked (revokedAt = now)
  → Server: R2 issued, H(R2) stored in DB
  → Server: new cookie sent with R2
  → New access token issued
  → User continues seamlessly

[ATTACK SCENARIO: Attacker steals R1]
  → Attacker presents R1 to /auth/refresh
  
  Case A: Legitimate user refreshed first (R1 is revoked):
    → H(R1) found in DB, revokedAt is set
    → ALERT: revoked token reused — possible theft
    → ALL sessions for this user revoked immediately
    → User is logged out on all devices → forced to re-login
    → Attacker's stolen R1 is now completely useless
  
  Case B: Attacker refreshes first (R1 still valid):
    → R1 accepted, rotated to R2
    → When legitimate user tries to refresh with R1:
      → R1 is now revoked → ALERT → all sessions wiped
    → Attacker's R2 is also invalidated
    → Both parties are logged out → security restored
    
  This is why rotation MUST happen: it creates a tripwire.
```

### Flow 6: Report Caching Lifecycle

```
Admin loads Consolidation Report for today:
    │
    ├─ Cache key: "ppf:report:consolidation:marketId:2024-06-17"
    │
    ├─ Redis GET → MISS (first load or expired)
    │
    └─ Run DB aggregation query:
         SELECT product, SUM(quantity) GROUP BY ...
         (O(n log n) in DB, returns ~200 rows)
         │
         Redis SET (TTL: 900 seconds)
         │
         Return to admin (fast — ~50ms DB + ~5ms Redis)

Admin loads same report 3 minutes later:
    │
    └─ Redis GET → HIT → return immediately (~2ms)

New order delivered (status → DELIVERED):
    │
    └─ Order service calls: reportCache.invalidateDate(order.createdAt)
         │
         └─ Redis DEL keys matching "ppf:report:*:2024-06-17*"
              │
              Next report load: cache miss → fresh DB query
```

---

# Appendix: Environment Variables Quick Reference

```bash
# ppf-backend-api
DATABASE_URL=           # Supabase pooled (port 6543) — runtime
DIRECT_URL=             # Supabase direct (port 5432) — migrations only
JWT_ACCESS_SECRET=      # 64+ hex chars (openssl rand -hex 32)
JWT_REFRESH_SECRET=     # 64+ hex chars (DIFFERENT from above)
REDIS_URL=              # rediss://... (Upstash)
RAZORPAY_KEY_ID=        # public — rzp_test_xxx or rzp_live_xxx
RAZORPAY_KEY_SECRET=    # BACKEND ONLY. Never in frontend. Ever.
RAZORPAY_WEBHOOK_SECRET=# From Razorpay webhook settings
SUPABASE_URL=           # https://xxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY= # BACKEND ONLY
NODE_ENV=production
PORT=4000
FRONTEND_CUSTOMER_URL=  # https://app.purplepatchfarms.com
FRONTEND_ADMIN_URL=     # https://admin.purplepatchfarms.com
RESEND_API_KEY=         # optional — for transactional emails
EMAIL_FROM=             # noreply@purplepatchfarms.com

# ppf-customer-pwa
NEXT_PUBLIC_API_URL=    # https://api.purplepatchfarms.com
NEXT_PUBLIC_RAZORPAY_KEY_ID= # rzp_test_xxx (public — safe)
# THESE TWO ARE THE ONLY NEXT_PUBLIC_ VARS ALLOWED IN THIS PROJECT

# ppf-admin-pwa
NEXT_PUBLIC_API_URL=    # https://api.purplepatchfarms.com
# No payment keys needed in admin — admin never opens Razorpay modal
```
