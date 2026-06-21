# 06 — Payment Flows & API Reference

---

## Razorpay Payment Flows — Complete

### Flow A: Standard Checkout

```
CLIENT                    BACKEND                   RAZORPAY
  │                          │                          │
  │  POST /orders/           │                          │
  │  create-order            │                          │
  │  {items,idempotencyKey}  │                          │
  │─────────────────────────>│                          │
  │                          │ 1. Idempotency check      │
  │                          │ 2. Fetch prices from DB   │
  │                          │ 3. Validate stock         │
  │                          │ 4. orders.create(amount)  │
  │                          │──────────────────────────>│
  │                          │  {razorpayOrderId, ...}   │
  │                          │<──────────────────────────│
  │                          │ 5. Save Order PENDING      │
  │                          │ 6. Decrement stock         │
  │  {orderId,               │                          │
  │   razorpayOrderId,       │                          │
  │   amountInPaise,         │                          │
  │   razorpayKeyId}         │                          │
  │<─────────────────────────│                          │
  │                          │                          │
  │ Load checkout.js         │                          │
  │ Open Razorpay modal      │                          │
  │ User pays via UPI/card   │                          │
  │──────────────────────────────────────────────────>  │
  │                          │                          │
  │ Razorpay fires webhook   │                          │
  │                          │<─ POST /webhooks/razorpay │
  │                          │   payment.captured        │
  │                          │                          │
  │                          │ HMAC verify               │
  │                          │ Idempotency check         │
  │                          │ Order → PAID              │
  │                          │ PaymentEvent created      │
  │                          │ 200 OK ─────────────────> │
  │                          │                          │
  │                          │ [async] invoice gen       │
  │                          │ [async] email send        │
  │                          │                          │
  │ Poll GET /orders/:id/status every 2s               │
  │─────────────────────────>│                          │
  │  {status: "PAID"} ───────│                          │
  │<─────────────────────────│                          │
  │ Show success screen      │                          │
  │ Clear cart               │                          │
```

### Flow B: Payment Link (B2B Invoice)

```
ADMIN PWA                 BACKEND                   RAZORPAY
  │                          │                          │
  │ POST /admin/orders/      │                          │
  │ :id/generate-payment-link│                          │
  │─────────────────────────>│                          │
  │                          │ paymentLinks.create()     │
  │                          │──────────────────────────>│
  │                          │ {paymentLinkId, shortUrl} │
  │                          │<──────────────────────────│
  │                          │ Store paymentLinkId        │
  │                          │ Order → INVOICED           │
  │  {paymentLinkUrl}        │                          │
  │<─────────────────────────│                          │
  │ Copy URL, send to buyer  │                          │
  │ (WhatsApp/email)         │                          │
  │                          │                          │
  [BUYER opens payment link in browser]
                             │                          │
                             │ Buyer pays on Razorpay   │
                             │ hosted page              │
                             │                          │
                             │<─ webhook payment_link.paid
                             │ Match by paymentLinkId    │
                             │ Order → PAID              │
                             │ Invoice generated         │
                             │ 200 ────────────────────> │
```

---

## Complete API Reference

### Authentication Endpoints

```
POST /auth/register
  Body: { email, password, companyName, phone? }
  Response 201: { id, email, role, companyName }
  Response 400: { error, details[] }
  Response 409: { error: "Email already registered" }
  Rate limit: 10/hour/IP

POST /auth/login
  Body: { email, password }
  Response 200: { accessToken, user: { id, email, role, companyName } }
  Sets cookie: refresh_token (httpOnly, Secure, SameSite=Strict, path=/auth/refresh)
  Response 401: { error: "Invalid email or password" }
  Response 403: { error: "Account inactive" }
  Rate limit: 5/15min/IP

POST /auth/refresh
  Cookie required: refresh_token
  Response 200: { accessToken, user }
  Sets new cookie: refresh_token (old one revoked)
  Response 401: { error: "Invalid session" }
  Rate limit: 20/15min/IP

POST /auth/logout
  Cookie required: refresh_token
  Response 200: { message: "logged out" }
  Clears cookie: refresh_token

GET /health
  Response 200: { status: "ok", timestamp: "ISO string" }
  No auth required. No DB call.

GET /health/db
  Response 200: { status: "ok", dbPing: true }
  Response 503: { status: "degraded", dbPing: false }
```

### Product Endpoints (Buyer)

```
GET /products
  Auth: Bearer token (any authenticated user)
  Query: ?search=tomato&sellerId=uuid&minPrice=1000&maxPrice=50000&unit=kg&cursor=xxx&limit=20
  Response 200: {
    products: [{ id, name, description, priceInPaise, unit, stock, imageUrl, seller: { businessName } }],
    nextCursor: string | null,
    hasMore: boolean
  }
  Only returns isActive=true products
```

### Order Endpoints (Buyer)

```
POST /orders/create-order
  Auth: Bearer token, role: B2B_BUYER
  Body: {
    items: [{ productId: uuid, quantity: int }],
    idempotencyKey: uuid,
    deliveryMarketId?: uuid,
    notes?: string
  }
  Response 200 (idempotent duplicate): existing order details
  Response 201: {
    orderId: uuid,
    razorpayOrderId: string,
    amountInPaise: int,
    currency: "INR",
    razorpayKeyId: string  // public key — safe for frontend
  }
  Response 400: { error: string, details?: [] }
  Response 409: { error: "Insufficient stock for ProductName" }

GET /orders
  Auth: Bearer token, role: B2B_BUYER
  Returns ONLY the authenticated buyer's orders (WHERE buyerId = req.user.id)
  Query: ?cursor=xxx&limit=20&status=PAID
  Response 200: { orders: [...], nextCursor, hasMore }

GET /orders/:id
  Auth: Bearer token
  Returns order only if req.user.id === order.buyerId OR role is ADMIN
  Response 200: { ...order, items, shipment, invoice? }
  Response 403: if accessing another buyer's order
  Response 404: if not found

GET /orders/:id/status
  Auth: Bearer token
  Lightweight — only returns { orderId, status, totalInPaise }
  Used by frontend polling after payment
  Response 200: { orderId, status, totalInPaise }
```

### Admin Endpoints

```
All /admin/* routes require:
  Authorization: Bearer token
  role: SUPER_ADMIN or ADMIN
  Every write inserts an AuditLog row

GET  /admin/orders
  Query: ?status=PAID&buyerId=&sellerId=&marketId=&dateFrom=&dateTo=&cursor=&limit=
  Response 200: { orders: [full order details], nextCursor, hasMore, total }

GET  /admin/orders/:id              → Full order with all relations
PATCH /admin/orders/:id/status      → Body: { status: OrderStatus, reason? }
POST /admin/orders/:id/assign-driver → Body: { driverId, routeId }
POST /admin/orders/:id/generate-payment-link → Response: { paymentLinkUrl }

GET  /admin/sellers                 → List with filters
POST /admin/sellers                 → Create seller
PATCH /admin/sellers/:id            → Update
PATCH /admin/sellers/:id/verify     → Set isVerified=true

GET  /admin/products                → List with filters
POST /admin/products                → Create product
PATCH /admin/products/:id           → Update (set isActive=false to deactivate)

GET  /admin/markets                 → List
POST /admin/markets                 → Create
PATCH /admin/markets/:id            → Update

GET  /admin/routes                  → List with markets
POST /admin/routes                  → Create
PATCH /admin/routes/:id             → Update
POST /admin/routes/:id/markets      → Body: { marketId, sequence }
DELETE /admin/routes/:id/markets/:marketId

GET  /admin/drivers                 → List with ?isAvailable=true
POST /admin/drivers                 → Body: { userId, licenseNumber, vehicleNumber }
PATCH /admin/drivers/:id            → Update availability, route assignment

GET  /admin/pending-customers       → Users with isActive=false or unverified
PATCH /admin/pending-customers/:id/approve
PATCH /admin/pending-customers/:id/reject → Body: { reason }

GET /admin/shipments                → List with status filter
PATCH /admin/shipments/:id/status   → Update status (PICKED_UP, DELIVERED etc)
```

### Report Endpoints

```
All cache for 15 minutes (TTL-based, invalidated on order status change)
All accept: ?dateFrom=ISO&dateTo=ISO&marketId?&sellerId?

GET /admin/reports/consolidation
  Response: [{
    marketId, marketName,
    products: [{ productId, productName, unit, totalQuantity, totalValueInPaise, sellerName }]
  }]

GET /admin/reports/product-sales
  Response: [{
    productId, productName, unit, sellerName,
    totalQuantitySold, totalRevenueInPaise, orderCount
  }]

GET /admin/reports/order-vs-sale
  Response: [{
    orderId, buyerCompany, createdAt,
    orderedItems: [{ name, quantity }],
    finalStatus, deliveredAt, variance: boolean
  }]

GET /admin/reports/customer
  Response: [{
    buyerId, companyName, email,
    totalOrders, totalSpendInPaise, avgOrderValueInPaise, lastOrderAt
  }]

GET /admin/reports/market-sales
  Response: [{
    marketId, marketName, city,
    totalOrders, totalRevenueInPaise, avgOrderValueInPaise
  }]

GET /admin/reports/driver-performance
  Response: [{
    driverId, driverName, vehicleNumber,
    totalDeliveries, onTimeDeliveries, failedDeliveries, onTimeRate
  }]
```

### Webhook Endpoint

```
POST /webhooks/razorpay
  Content-Type: application/json (raw Buffer — NOT parsed)
  Header required: x-razorpay-signature
  CORS: EXEMPT (server-to-server from Razorpay)
  Rate limit: 200/minute (generous but present)
  
  Events handled:
    payment.captured    → Order status → PAID
    payment.failed      → Order status → FAILED
    payment_link.paid   → Order status → PAID (matched by paymentLinkId)
    refund.created      → Log PaymentEvent (manual review)
  
  Always responds 200 if signature valid (even for unhandled events)
  Responds 400 only for invalid signature
  Responds 500 (triggering Razorpay retry) if DB transaction fails
```

---

## Error Response Format

All errors follow a consistent shape:

```typescript
// 4xx Client Error
{
  "error": "Human-readable message",
  "code": "MACHINE_READABLE_CODE",  // optional
  "details": [                       // optional — only for validation errors
    { "field": "items.0.quantity", "message": "Must be a positive integer" }
  ]
}

// 5xx Server Error (production)
{
  "error": "Internal server error"
  // NO stack trace. NO db error message. NO sensitive details.
}

// 5xx Server Error (development only)
{
  "error": "actual error message",
  "stack": "Error: ...\n    at ..."
}
```

## HTTP Status Codes Used

| Code | When |
|------|------|
| 200 | Success (including idempotent duplicate order) |
| 201 | Resource created |
| 400 | Validation error, malformed request |
| 401 | Not authenticated (no token, expired token) |
| 403 | Authenticated but not authorized (wrong role, wrong user) |
| 404 | Resource not found |
| 409 | Conflict (email already exists, insufficient stock) |
| 429 | Rate limit exceeded |
| 500 | Server error (client cannot fix this) |
| 503 | Service unavailable (DB down) |
