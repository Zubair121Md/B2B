# 05 — DSA & Algorithms: Elite Engineering Reference

> **This document covers every non-trivial algorithm in the PPF platform.**
> Every function includes time complexity, space complexity, trade-off analysis,
> and why a simpler alternative was rejected. This is the standard we hold ourselves to.

---

## Complexity Notation Quick Reference

| Notation | Name | Example |
|----------|------|---------|
| O(1) | Constant | Hash table lookup, array index access |
| O(log n) | Logarithmic | Binary search, balanced BST |
| O(n) | Linear | Single array scan |
| O(n log n) | Linearithmic | Merge sort, heap sort |
| O(n²) | Quadratic | Nested loops, naive string matching |
| O(2ⁿ) | Exponential | Subset enumeration — NEVER in production |

**Our targets:**
- API endpoints: O(log n) or O(n) in data size
- Report queries: O(n log n) maximum, with proper DB indexes reducing to O(log n)
- Zero O(n²) or worse anywhere in the request path

---

## 1. Order Creation — Multi-Product Price Lookup

### The Problem

Buyer sends an order with n items. We need to fetch prices for all n products from the database in one shot — not n separate queries (N+1 problem).

### Naive Approach (WRONG — O(n) DB roundtrips)

```typescript
// ❌ N+1 Query — THIS IS WHAT WE DO NOT DO
for (const item of items) {
  const product = await prisma.product.findUnique({ where: { id: item.productId } })
  // Each iteration = 1 DB roundtrip over the network
  // 10 items = 10 roundtrips × ~50ms each = 500ms just for price lookup
}

// Time complexity: O(n) roundtrips
// Network overhead: O(n) × RTT (Round Trip Time to DB)
// For n=20 items: ~1000ms of network time alone. Unacceptable.
```

### Our Approach — Batch Fetch + Hash Map (O(n) total, O(1) lookups)

```typescript
// ✅ Batch fetch + HashMap lookup

async function validateAndPriceItems(
  items: Array<{ productId: string; quantity: number }>
): Promise<{ totalInPaise: number; validatedItems: ValidatedItem[] }> {

  // Step 1: Extract unique product IDs — O(n)
  const productIds = [...new Set(items.map(i => i.productId))]
  // Using Set ensures we don't fetch duplicate products if user somehow sends
  // the same productId twice. Set construction is O(n), spread is O(k) where k ≤ n

  // Step 2: ONE DB query for ALL products — O(log k) DB index scan
  // Prisma generates: SELECT * FROM products WHERE id = ANY($1::uuid[])
  // PostgreSQL uses the primary key index → O(k log k) max, often O(k) with bitmap index scan
  const products = await prisma.product.findMany({
    where: {
      id: { in: productIds },
      isActive: true,            // filter at DB level — never fetch then filter in JS
    },
    select: {
      id: true,
      name: true,
      priceInPaise: true,
      unit: true,
      stock: true,
      isActive: true,
    }
  })

  // Step 3: Build HashMap for O(1) lookup — O(k) to build
  const productMap = new Map<string, typeof products[0]>()
  for (const product of products) {
    productMap.set(product.id, product)
  }

  // Step 4: Validate each item and compute total — O(n)
  const validatedItems: ValidatedItem[] = []
  let totalInPaise = 0
  const errors: string[] = []

  for (const item of items) {
    const product = productMap.get(item.productId) // O(1) HashMap lookup

    if (!product) {
      errors.push(`Product ${item.productId} not found or inactive`)
      continue
    }

    if (product.stock < item.quantity) {
      errors.push(`Insufficient stock for ${product.name}: requested ${item.quantity}, available ${product.stock}`)
      continue
    }

    if (item.quantity <= 0 || !Number.isInteger(item.quantity)) {
      errors.push(`Invalid quantity for ${product.name}`)
      continue
    }

    // Integer arithmetic — never float multiplication of monetary values
    // Example: 4000 paise × 5 kg = 20000 paise (exact). Float: 40.00 * 5 = 199.9999...
    totalInPaise += product.priceInPaise * item.quantity

    validatedItems.push({
      productId: product.id,
      productName: product.name,
      quantity: item.quantity,
      priceInPaiseAtPurchase: product.priceInPaise,  // snapshot at purchase time
      unitAtPurchase: product.unit,
    })
  }

  if (errors.length > 0) {
    throw new AppError(errors.join('; '), 400)
  }

  return { totalInPaise, validatedItems }
}

/*
COMPLEXITY ANALYSIS:
  n = number of items in order
  k = number of unique product IDs (k ≤ n)

  Step 1: Set construction     → O(n)
  Step 2: DB query             → O(k log k) [DB index] + O(1) network roundtrip
  Step 3: HashMap construction → O(k)
  Step 4: Validation loop      → O(n) × O(1) lookup = O(n)

  TOTAL: O(n + k log k) ≈ O(n log n) worst case (k = n, all unique products)
  NETWORK: O(1) — exactly 1 DB roundtrip regardless of n

  vs Naive N+1: O(n) DB roundtrips, O(n × RTT) network time
  
  For n=20 items:
    Naive:  20 roundtrips × 50ms = 1000ms
    Ours:   1 roundtrip × 50ms = 50ms (20x faster)
  
  For n=100 items:
    Naive:  100 roundtrips × 50ms = 5000ms (5 seconds! unacceptable)
    Ours:   1 roundtrip × 50ms = 50ms (100x faster)
*/
```

---

## 2. Idempotency Key Check — O(1) with Redis + DB Fallback

### The Problem

A buyer double-taps "Pay". Two requests arrive simultaneously. Without idempotency, two orders get created and two Razorpay charges happen.

### Solution: Two-Level Idempotency (Redis → DB)

```typescript
// ✅ Two-level check: Redis (O(1) in-memory) → DB (O(log n) index)

async function checkIdempotency(
  idempotencyKey: string,
  userId: string
): Promise<{ isDuplicate: boolean; existingOrder?: Order }> {

  const cacheKey = `ppf:idempotency:${userId}:${idempotencyKey}`

  // Level 1: Redis check — O(1) hash lookup, ~1ms
  const cached = await redisGet(cacheKey)
  if (cached) {
    const existingOrder = await prisma.order.findUnique({
      where: { id: JSON.parse(cached).orderId }
    })
    return { isDuplicate: true, existingOrder }
  }

  // Level 2: DB check — O(log n) on unique index, ~10ms
  // This handles the case where Redis was cleared/restarted
  const existingOrder = await prisma.order.findFirst({
    where: { idempotencyKey, buyerId: userId }
  })

  if (existingOrder) {
    // Warm the cache for future requests
    await redisSet(cacheKey, JSON.stringify({ orderId: existingOrder.id }), 86400) // 24hr TTL
    return { isDuplicate: true, existingOrder }
  }

  return { isDuplicate: false }
}

async function storeIdempotencyResult(
  idempotencyKey: string,
  userId: string,
  orderId: string
): Promise<void> {
  const cacheKey = `ppf:idempotency:${userId}:${idempotencyKey}`
  // Store for 24 hours — after that, a duplicate request creates a new order
  // (24 hours is reasonable for a checkout session)
  await redisSet(cacheKey, JSON.stringify({ orderId }), 86400)
}

/*
COMPLEXITY ANALYSIS:
  Happy path (new order):
    Redis check: O(1) → miss
    DB check: O(log n) on idempotencyKey unique index
    Total: O(log n)

  Duplicate request (Redis warm):
    Redis check: O(1) → hit
    DB fetch: O(log n) on primary key
    Total: O(log n)

  Duplicate request (Redis cold):
    Redis check: O(1) → miss
    DB check: O(log n) on unique index
    Total: O(log n)

  Worst case concurrent duplicates (race condition):
    Two requests pass idempotency check simultaneously →
    Prisma transaction + DB unique constraint catches them →
    Second insert throws P2002 (unique violation) →
    We handle P2002 as "duplicate, return existing order"
    
    This is the only correct way to handle race conditions:
    Optimistic approach (try insert, handle collision) > Pessimistic (lock before insert)
    because pessimistic locking serializes all order creation.
*/
```

---

## 3. Pagination — Cursor-Based vs Offset

### Why Not Offset Pagination (and what we use instead)

```typescript
// ❌ OFFSET PAGINATION — wrong for production

// Frontend: GET /orders?page=5&limit=20
// Backend generates: SELECT * FROM orders ORDER BY created_at DESC LIMIT 20 OFFSET 80

/*
Problems with offset pagination:
1. Performance degrades with depth: OFFSET 10000 makes DB scan 10,020 rows to return 20
   O(offset + limit) = O(n) where n is the page position
   
2. Data shifting: while user is on page 5, a new order is inserted
   Items shift → user sees a duplicate or misses an item on page turn
   
3. Total count query: SELECT COUNT(*) on large tables is O(n) full table scan
*/

// ✅ CURSOR-BASED PAGINATION — O(log n) with proper index

// Frontend: GET /orders?cursor=eyJpZCI6Inh4eCIsImNyZWF0ZWRBdCI6Inh4eCJ9&limit=20
// cursor is base64-encoded JSON: { id: lastSeenId, createdAt: lastSeenDate }

interface CursorPayload {
  id: string
  createdAt: string
}

function encodeCursor(id: string, createdAt: Date): string {
  return Buffer.from(JSON.stringify({ id, createdAt: createdAt.toISOString() })).toString('base64url')
}

function decodeCursor(cursor: string): CursorPayload {
  try {
    return JSON.parse(Buffer.from(cursor, 'base64url').toString('utf-8'))
  } catch {
    throw new AppError('Invalid pagination cursor', 400)
  }
}

async function getOrdersPaginated(
  buyerId: string,
  cursor?: string,
  limit: number = 20
): Promise<{ orders: Order[]; nextCursor: string | null; hasMore: boolean }> {

  const safeLimit = Math.min(Math.max(1, limit), 100) // clamp: 1 ≤ limit ≤ 100

  let whereClause: any = { buyerId }

  if (cursor) {
    const { id, createdAt } = decodeCursor(cursor)
    // Fetch rows where (createdAt, id) is before the cursor
    // This is a "keyset pagination" pattern — uses composite index efficiently
    whereClause = {
      buyerId,
      OR: [
        { createdAt: { lt: new Date(createdAt) } },
        { createdAt: new Date(createdAt), id: { lt: id } }
      ]
    }
  }

  // Fetch limit + 1 to determine if there's a next page
  const orders = await prisma.order.findMany({
    where: whereClause,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], // stable sort: handle same-second creates
    take: safeLimit + 1,
    select: {
      id: true, status: true, totalInPaise: true, createdAt: true,
      _count: { select: { items: true } }
    }
  })

  const hasMore = orders.length > safeLimit
  const page = hasMore ? orders.slice(0, safeLimit) : orders

  const lastItem = page[page.length - 1]
  const nextCursor = hasMore && lastItem
    ? encodeCursor(lastItem.id, lastItem.createdAt)
    : null

  return { orders: page, nextCursor, hasMore }
}

/*
COMPLEXITY ANALYSIS:
  Cursor-based: O(log n) — uses (createdAt, id) composite index
    → PostgreSQL does an index range scan from the cursor position
    → Returns exactly `limit` rows
    → Performance is identical whether you're on "page 1" or "page 1000"

  Offset-based: O(offset + limit) → degrades linearly with depth
    → "Page 500" with limit 20 = scan 10,000 rows, return 20

  At 100,000 orders:
    Cursor page 5000: ~5ms (index seek to position, read 20 rows)
    Offset page 5000: ~2000ms (scan 100,000 rows, discard 99,980, return 20)
*/
```

---

## 4. Report Aggregation — Database vs Application Layer

### Consolidation Report Algorithm

```typescript
// The consolidation report answers:
// "For delivery day X, for market M, what products and quantities do we need?"
// This must be O(n log n) or better where n = number of order items

// ❌ WRONG: Fetch all data into JS, aggregate in application layer
const allItems = await prisma.orderItem.findMany({
  where: { order: { deliveryMarketId: marketId, createdAt: { gte: start, lte: end } } },
  include: { product: true }
})
// Then loop and sum in JS: O(n) in memory, but n could be 50,000 items
// Memory: O(n) — could exhaust Node.js heap for large datasets

// ✅ RIGHT: Aggregate at database level using GROUP BY
// PostgreSQL does this with a sort + aggregate — O(n log n) but in the DB,
// not in your API server, and the result set is tiny (one row per product)

async function getConsolidationReport(
  marketId: string,
  deliveryDate: Date
): Promise<ConsolidationResult[]> {

  const startOfDay = new Date(deliveryDate)
  startOfDay.setHours(0, 0, 0, 0)
  const endOfDay = new Date(deliveryDate)
  endOfDay.setHours(23, 59, 59, 999)

  // Cache key — report doesn't change frequently
  const cacheKey = `ppf:report:consolidation:${marketId}:${deliveryDate.toISOString().split('T')[0]}`
  const cached = await redisGet(cacheKey)
  if (cached) return JSON.parse(cached) // O(1) cache hit

  // Single DB query with GROUP BY — O(n log n) in DB, O(k) network where k = unique products
  const result = await prisma.$queryRaw<ConsolidationRow[]>`
    SELECT
      p.id              AS "productId",
      p.name            AS "productName",
      p.unit            AS "unit",
      p."priceInPaise"  AS "priceInPaise",
      SUM(oi.quantity)  AS "totalQuantity",
      SUM(oi.quantity * oi."priceInPaiseAtPurchase") AS "totalValueInPaise",
      COUNT(DISTINCT o.id) AS "orderCount",
      s."businessName"  AS "sellerName"
    FROM order_items oi
    JOIN orders o     ON o.id = oi."orderId"
    JOIN products p   ON p.id = oi."productId"
    JOIN sellers s    ON s.id = p."sellerId"
    WHERE
      o."deliveryMarketId" = ${marketId}::uuid
      AND o.status IN ('CONFIRMED', 'PACKED', 'DISPATCHED', 'DELIVERED', 'PAID')
      AND o."createdAt" BETWEEN ${startOfDay} AND ${endOfDay}
    GROUP BY p.id, p.name, p.unit, p."priceInPaise", s."businessName"
    ORDER BY p.name ASC
  `

  // Parse bigint from PostgreSQL (SUM returns bigint)
  const parsed = result.map(row => ({
    ...row,
    totalQuantity: Number(row.totalQuantity),
    totalValueInPaise: Number(row.totalValueInPaise),
    orderCount: Number(row.orderCount),
  }))

  // Cache for 15 minutes — reports are slightly stale is OK
  await redisSet(cacheKey, JSON.stringify(parsed), 900)

  return parsed
}

/*
COMPLEXITY ANALYSIS:
  n = total order items in date range
  k = unique products (k << n)

  DB computation: O(n log n) — PostgreSQL sort + aggregate
  Network transfer: O(k) — only aggregated results returned
  Application layer: O(k) — parse + convert types
  
  Total with cache hit:  O(1)
  Total without cache:   O(n log n) [in DB] + O(k) [in app]

  For 10,000 order items, 200 unique products:
    Our approach: DB aggregates → 200 rows returned → ~50ms
    Naive (fetch all, sum in JS): 10,000 rows × row size → ~500MB RAM spike → possible OOM
*/
```

---

## 5. Refresh Token Lookup — Hash Collision Resistance

```typescript
// Why SHA-256 for token hashing (not MD5, not SHA-1)

/*
We store only H(token) in the database, where H is SHA-256.
On each /auth/refresh: H(incoming_cookie) → lookup by hash.

Security properties required:
1. Preimage resistance: given H(token), cannot find token. ✅ SHA-256
2. Collision resistance: cannot find two tokens with same hash. ✅ SHA-256
3. Speed: we compute this on EVERY refresh request (potentially thousands/second).

SHA-256 characteristics:
  Output: 256 bits (32 bytes, 64 hex chars)
  Speed: ~500MB/s on modern hardware — our 32-byte token hashes in microseconds
  Collision space: 2^256 ≈ 10^77 — brute force is computationally impossible

Why not bcrypt for tokens? bcrypt is intentionally slow (400ms at cost 12).
  Token hash: called on every authenticated API call → 400ms × 1000 req/s = system dead
  Password hash: called only on login → 400ms is acceptable and desirable (slows brute force)
  
  Token = high entropy random (256-bit). Brute force is impossible. Fast hash is fine.
  Password = user-chosen, low entropy possible. Slow hash is essential.
*/

function hashRefreshToken(rawToken: string): string {
  return crypto
    .createHash('sha256')
    .update(rawToken, 'utf8')
    .digest('hex')
  // Time: O(|token|) = O(1) since token length is constant (64 chars)
  // Always the same operation regardless of system state
}

// Lookup uses the @unique index on tokenHash
// B-tree index lookup: O(log n) where n = number of refresh token rows
// For 100,000 active sessions: log₂(100,000) ≈ 17 comparisons → effectively O(1)
```

---

## 6. Route Optimization — Driver Dispatch (Nearest Neighbor Heuristic)

```typescript
// Problem: Admin assigns a driver to deliver to multiple markets.
// Find an efficient route (not necessarily optimal — TSP is NP-hard).
// We use Nearest Neighbor heuristic: O(n²) which is fine for n ≤ 20 markets.

interface MarketLocation {
  id: string
  name: string
  lat: number
  lng: number
}

// Haversine distance: O(1) — great-circle distance between two lat/lng points
function haversineKm(a: MarketLocation, b: MarketLocation): number {
  const R = 6371 // Earth radius in km
  const dLat = (b.lat - a.lat) * Math.PI / 180
  const dLng = (b.lng - a.lng) * Math.PI / 180
  const sinDLat = Math.sin(dLat / 2)
  const sinDLng = Math.sin(dLng / 2)

  const h = sinDLat * sinDLat +
    Math.cos(a.lat * Math.PI / 180) *
    Math.cos(b.lat * Math.PI / 180) *
    sinDLng * sinDLng

  return 2 * R * Math.asin(Math.sqrt(h))
}

// Nearest Neighbor TSP heuristic: O(n²)
// Produces routes within ~20-25% of optimal — good enough for logistics
function optimizeRouteOrder(
  startLocation: MarketLocation,
  markets: MarketLocation[]
): MarketLocation[] {

  if (markets.length === 0) return []
  if (markets.length === 1) return markets

  const unvisited = new Set(markets.map((_, i) => i)) // O(n) to construct
  const route: MarketLocation[] = []
  let current = startLocation

  while (unvisited.size > 0) {
    let nearestIdx = -1
    let nearestDist = Infinity

    // Find nearest unvisited market — O(n) scan
    for (const idx of unvisited) {
      const dist = haversineKm(current, markets[idx]) // O(1)
      if (dist < nearestDist) {
        nearestDist = dist
        nearestIdx = idx
      }
    }

    unvisited.delete(nearestIdx) // O(1) Set deletion
    route.push(markets[nearestIdx])
    current = markets[nearestIdx]
  }

  return route
}

/*
COMPLEXITY ANALYSIS:
  n = number of markets on route

  Outer while loop: O(n) iterations
  Inner for loop: O(n) scan of unvisited set
  Total: O(n²)

  For n = 20 markets: 400 operations — completes in microseconds
  For n = 50 markets: 2500 operations — still microseconds

  Why not use the exact TSP solution?
  TSP is NP-hard: O(n! × n) for brute force, O(2ⁿ × n²) for dynamic programming.
  For n = 20: 2^20 × 400 = 419 million operations — ~500ms. Too slow for an API call.
  For n = 50: 2^50 × 2500 — impossible.

  Nearest neighbor gives us a ~20-25% suboptimal but instant result.
  For delivery route planning, this is perfectly acceptable.
  
  If optimality matters more: use Google Maps Distance Matrix API (external service).
*/
```

---

## 7. Report Caching Strategy — Cache Invalidation

```typescript
// Cache invalidation is one of the two hard problems in CS.
// Our strategy: TTL-based with targeted invalidation on mutations.

class ReportCache {
  private readonly TTL_SECONDS = 900 // 15 minutes

  // Build cache key deterministically from query parameters
  // O(k) where k = number of filter params — always small
  private buildKey(reportType: string, params: Record<string, string | undefined>): string {
    // Sort params for canonical key — same params in different order = same key
    const sortedParams = Object.keys(params)
      .sort()
      .filter(k => params[k] !== undefined)
      .map(k => `${k}:${params[k]}`)
      .join('|')

    return `ppf:report:${reportType}:${sortedParams}`
  }

  async get<T>(reportType: string, params: Record<string, string | undefined>): Promise<T | null> {
    const key = this.buildKey(reportType, params)
    const cached = await redisGet(key)
    return cached ? JSON.parse(cached) : null
  }

  async set<T>(reportType: string, params: Record<string, string | undefined>, data: T): Promise<void> {
    const key = this.buildKey(reportType, params)
    await redisSet(key, JSON.stringify(data), this.TTL_SECONDS)
  }

  // Called when an order status changes — invalidates reports that would show stale data
  // Pattern: ppf:report:* → scan and delete all report keys
  // O(k) where k = number of cached report keys — usually < 1000
  async invalidateAllReports(): Promise<void> {
    try {
      const keys = await redis.keys('ppf:report:*')
      if (keys.length > 0) {
        await redis.del(...keys) // O(k) — DEL multiple keys in one command
      }
    } catch {
      // Non-fatal — stale reports will expire on their own TTL
      logger.warn('Failed to invalidate report cache')
    }
  }

  // More targeted: invalidate only reports for a specific date
  async invalidateDate(date: Date): Promise<void> {
    const dateStr = date.toISOString().split('T')[0]
    const keys = await redis.keys(`ppf:report:*:*${dateStr}*`)
    if (keys.length > 0) {
      await redis.del(...keys)
    }
  }
}

export const reportCache = new ReportCache()

// Hook into order status changes:
// prisma.$use middleware or service layer calls reportCache.invalidateDate(order.createdAt)
// when an order's status changes to PAID, DELIVERED, or CANCELLED
```

---

## 8. Stock Decrement — Race Condition Prevention

```typescript
// Problem: 10 buyers simultaneously order the last 5 kg of tomatoes.
// Naive: check stock, then decrement → 10 buyers all see stock=5, all succeed → stock = -45

// ❌ WRONG: Check then decrement (race condition)
const product = await prisma.product.findUnique({ where: { id: productId } })
if (product.stock < quantity) throw new Error('Out of stock')
await prisma.product.update({ where: { id: productId }, data: { stock: { decrement: quantity } } })
// Race condition: 2 requests both read stock=5, both think it's enough

// ✅ RIGHT: Atomic conditional update
// UPDATE products SET stock = stock - $quantity
// WHERE id = $id AND stock >= $quantity
// Returns count of rows updated: 0 = stock insufficient, 1 = success

async function decrementStockAtomically(
  tx: Prisma.TransactionClient,
  productId: string,
  quantity: number
): Promise<boolean> {

  const result = await tx.$executeRaw`
    UPDATE products
    SET stock = stock - ${quantity},
        "updatedAt" = NOW()
    WHERE id = ${productId}::uuid
      AND stock >= ${quantity}
      AND "isActive" = true
  `

  // result = number of rows affected: 1 = success, 0 = insufficient stock
  return result === 1
}

// Usage inside order creation transaction:
await prisma.$transaction(async (tx) => {
  for (const item of validatedItems) {
    const success = await decrementStockAtomically(tx, item.productId, item.quantity)
    if (!success) {
      throw new AppError(`Insufficient stock for ${item.productName}`, 409)
    }
  }
  // Create order + order items only if ALL stock decrements succeed
  // If any fail, entire transaction rolls back — stock restored
})

/*
CORRECTNESS ANALYSIS:
  The WHERE stock >= quantity condition is evaluated atomically in PostgreSQL.
  PostgreSQL acquires a row-level lock on the product row for the duration of the UPDATE.
  
  Scenario: 10 concurrent buyers ordering 2kg each from stock=5
  → Request 1: UPDATE stock=5-2=3 WHERE stock>=2 ✅ → stock now 3
  → Request 2: UPDATE stock=3-2=1 WHERE stock>=2 ✅ → stock now 1
  → Request 3: UPDATE stock=1-2 WHERE stock>=2 ❌ → 0 rows affected → AppError
  → Requests 4-10: all get AppError
  
  Result: Exactly 2 buyers succeed (1kg combined). Stock never goes negative.
  This is the ONLY correct way to handle concurrent inventory updates.
*/
```

---

## 9. Payment Amount Validation — Integer Arithmetic

```typescript
// Monetary arithmetic: always integers, never floats.
// This is not a style preference. It is a correctness requirement.

// ❌ WRONG: Float arithmetic
const price = 40.00  // ₹40.00 per kg
const qty = 3
const subtotal = price * qty  // 120.00000000000001 (IEEE 754 float issue)
// When you subtract two floats: 120.00000000000001 - 120 = 1e-14 (not 0)
// Run these 10,000 times: errors compound. Financial discrepancy.

// ✅ RIGHT: Integer paise arithmetic
const priceInPaise = 4000  // 40 rupees = 4000 paise (integer)
const qty = 3
const subtotalInPaise = priceInPaise * qty  // 12000 (exact integer)
// Display: (subtotalInPaise / 100).toFixed(2) → "120.00"

function toRupees(paise: number): string {
  // toFixed avoids float display issues
  return (paise / 100).toFixed(2)
}

function computeTotal(items: Array<{ priceInPaiseAtPurchase: number; quantity: number }>): number {
  // Array.reduce: O(n), single pass, integer accumulator
  return items.reduce((sum, item) => {
    // Both operands are integers → result is always integer
    // No floating point operations involved
    return sum + (item.priceInPaiseAtPurchase * item.quantity)
  }, 0)
}

// Verify computed total matches Razorpay captured amount
function validatePaymentAmount(
  computedPaise: number,
  razorpayCapturedPaise: number
): void {
  if (computedPaise !== razorpayCapturedPaise) {
    // This should never happen in normal operation
    // If it does: potential fraud or bug — alert immediately
    logger.error('PAYMENT_AMOUNT_MISMATCH', {
      computed: computedPaise,
      captured: razorpayCapturedPaise,
      diff: Math.abs(computedPaise - razorpayCapturedPaise),
    })
    // Do NOT throw here — the payment happened. Alert and investigate.
    // Do NOT process refund automatically without human review.
  }
}
```

---

## 10. Complexity Summary — All Endpoints

| Endpoint | Time Complexity | Space Complexity | Notes |
|----------|----------------|-----------------|-------|
| `POST /auth/login` | O(1) | O(1) | bcrypt is O(2^cost) but constant for fixed cost |
| `POST /auth/refresh` | O(log n) | O(1) | B-tree index on tokenHash |
| `GET /products` | O(log n + k) | O(k) | Index seek + k results |
| `POST /orders/create-order` | O(n log n) | O(n) | n items, one DB roundtrip |
| `GET /orders/:id/status` | O(log n) | O(1) | Primary key lookup |
| `POST /webhooks/razorpay` | O(log n) | O(1) | HMAC O(1) + idempotency O(log n) |
| `GET /admin/orders` | O(log n + k) | O(k) | Composite index + pagination |
| `GET /admin/reports/*` | O(1) cache hit | O(1) | O(n log n) DB first time |
| `POST /admin/orders/:id/assign-driver` | O(log n) | O(1) | PK lookup + update |

**All endpoints O(n²) or worse: zero. This is the standard.**
