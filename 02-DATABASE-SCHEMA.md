# 02 — Complete Database Schema

> **Audience:** Backend engineers, DevOps, Tech Lead.
> **Rule #1:** Every monetary value is stored in PAISE (integer). Never float. Never decimal. A float cannot exactly represent 0.1 — which means 10 paise stored as float may come back as 9.99999... paise. Financial systems do not round. We use integers.

---

## Schema Design Principles

| Principle | Implementation | Why |
|-----------|---------------|-----|
| Money = integer paise | `priceInPaise Int` | Eliminates float rounding errors |
| UUIDs everywhere | `@default(dbgenerated("gen_random_uuid()"))` | Cannot enumerate IDs, no conflicts |
| Soft deletes | `isActive Boolean @default(true)` | Preserves audit trail forever |
| UTC always | `@db.Timestamptz` | Convert to IST only at display layer |
| No hard deletes | Use `isActive = false` | Order history must remain intact |
| Snapshot prices | `priceInPaiseAtPurchase` on OrderItem | Historic orders show original price |
| Full audit trail | AuditLog table on every admin write | Non-negotiable for financial systems |

---

## Complete Prisma Schema

```prisma
// schema.prisma
// Database: PostgreSQL via Supabase
// Connection pooling: PgBouncer (use DATABASE_URL with port 6543 for app)
// Direct connection: use DIRECT_URL with port 5432 for migrations ONLY

generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")   // Supabase pooled URL (port 6543)
  directUrl = env("DIRECT_URL")     // Supabase direct URL (port 5432) — migrations only
}

// ─── ENUMS ───────────────────────────────────────────────────────────────────

enum UserRole {
  SUPER_ADMIN
  ADMIN
  SELLER
  B2B_BUYER
  DRIVER
}

enum OrderStatus {
  PENDING      // Created, payment not yet captured
  CONFIRMED    // Admin confirmed the order
  PACKED       // Items packed and ready
  DISPATCHED   // Driver picked up
  DELIVERED    // Delivered to market/buyer
  PAID         // Payment captured (set by webhook ONLY)
  FAILED       // Payment failed
  REFUNDED     // Refunded by admin
  CANCELLED    // Cancelled by buyer or admin
  INVOICED     // Payment link sent, awaiting payment
}

enum ShipmentStatus {
  ASSIGNED        // Driver assigned
  PICKED_UP       // Driver picked up from seller
  IN_TRANSIT      // En route to market
  DELIVERED       // Delivered successfully
  FAILED_DELIVERY // Could not deliver
}

enum PaymentMethod {
  RAZORPAY_CHECKOUT  // Standard checkout modal
  PAYMENT_LINK       // B2B invoice payment link
  CASH_ON_DELIVERY   // COD
  BANK_TRANSFER      // Manual bank transfer
}

// ─── MODELS ──────────────────────────────────────────────────────────────────

model User {
  id          String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  email       String   @unique
  passwordHash String
  role        UserRole @default(B2B_BUYER)
  companyName String
  phone       String?
  gstNumber   String?
  isActive    Boolean  @default(true)
  createdAt   DateTime @default(now()) @db.Timestamptz
  updatedAt   DateTime @updatedAt @db.Timestamptz

  // Relations
  refreshTokens  RefreshToken[]
  sellerProfile  Seller?
  driverProfile  Driver?
  orders         Order[]          @relation("BuyerOrders")
  auditLogs      AuditLog[]
  managedMarkets Market[]

  @@index([email])
  @@index([role])
  @@index([isActive])
}

model RefreshToken {
  id         String    @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  userId     String    @db.Uuid
  tokenHash  String    @unique // SHA-256 hash of the raw token — raw token NEVER stored
  expiresAt  DateTime  @db.Timestamptz
  revokedAt  DateTime? @db.Timestamptz // null = active, timestamp = revoked
  userAgent  String?
  ipAddress  String?
  createdAt  DateTime  @default(now()) @db.Timestamptz

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
  @@index([tokenHash])
  @@index([expiresAt])
}

model Seller {
  id           String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  userId       String   @unique @db.Uuid
  businessName String
  gstNumber    String?
  bankDetails  Json?    // { accountNumber, ifscCode, bankName, accountHolderName }
  isVerified   Boolean  @default(false)
  isActive     Boolean  @default(true)
  createdAt    DateTime @default(now()) @db.Timestamptz
  updatedAt    DateTime @updatedAt @db.Timestamptz

  user     User      @relation(fields: [userId], references: [id])
  products Product[]
  orders   Order[]

  @@index([isVerified])
  @@index([isActive])
}

model Product {
  id          String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  sellerId    String   @db.Uuid
  name        String
  description String?
  priceInPaise Int     // PAISE. Never float. ₹100 = 10000 paise.
  unit        String   // "kg", "piece", "dozen", "box", "crate"
  sku         String   @unique
  stock       Int      @default(0)
  isActive    Boolean  @default(true)
  imageUrl    String?
  createdAt   DateTime @default(now()) @db.Timestamptz
  updatedAt   DateTime @updatedAt @db.Timestamptz

  seller     Seller      @relation(fields: [sellerId], references: [id])
  orderItems OrderItem[]

  @@index([sellerId])
  @@index([isActive])
  @@index([sku])
  @@index([priceInPaise]) // for price range filters
}

model Market {
  id        String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  name      String
  address   String
  city      String
  lat       Float?   // for future map features
  lng       Float?
  managerId String?  @db.Uuid // user who manages this market
  isActive  Boolean  @default(true)
  createdAt DateTime @default(now()) @db.Timestamptz

  manager   User?         @relation(fields: [managerId], references: [id])
  routeMarkets RouteMarket[]
  orders    Order[]

  @@index([isActive])
  @@index([city])
}

model Route {
  id        String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  name      String
  isActive  Boolean  @default(true)
  createdAt DateTime @default(now()) @db.Timestamptz

  routeMarkets RouteMarket[]
  drivers      Driver[]
  shipments    Shipment[]
}

model RouteMarket {
  id        String @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  routeId   String @db.Uuid
  marketId  String @db.Uuid
  sequence  Int    // order of stops on the route

  route  Route  @relation(fields: [routeId], references: [id])
  market Market @relation(fields: [marketId], references: [id])

  @@unique([routeId, marketId])
  @@unique([routeId, sequence])
  @@index([routeId])
}

model Driver {
  id             String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  userId         String   @unique @db.Uuid
  licenseNumber  String?
  vehicleNumber  String?
  currentRouteId String?  @db.Uuid
  isAvailable    Boolean  @default(true)
  createdAt      DateTime @default(now()) @db.Timestamptz
  updatedAt      DateTime @updatedAt @db.Timestamptz

  user         User       @relation(fields: [userId], references: [id])
  currentRoute Route?     @relation(fields: [currentRouteId], references: [id])
  shipments    Shipment[]

  @@index([isAvailable])
  @@index([currentRouteId])
}

model Order {
  id              String        @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  buyerId         String        @db.Uuid
  sellerId        String?       @db.Uuid
  status          OrderStatus   @default(PENDING)
  totalInPaise    Int           // PAISE. Computed from OrderItems at creation.
  razorpayOrderId String?       @unique // from Razorpay Orders API
  paymentLinkId   String?       @unique // from Razorpay Payment Links API
  paymentMethod   PaymentMethod?
  idempotencyKey  String        @unique // UUID from client — prevents double orders
  deliveryMarketId String?      @db.Uuid
  notes           String?
  createdAt       DateTime      @default(now()) @db.Timestamptz
  updatedAt       DateTime      @updatedAt @db.Timestamptz

  buyer         User           @relation("BuyerOrders", fields: [buyerId], references: [id])
  seller        Seller?        @relation(fields: [sellerId], references: [id])
  deliveryMarket Market?       @relation(fields: [deliveryMarketId], references: [id])
  items         OrderItem[]
  shipment      Shipment?
  invoice       Invoice?
  paymentEvents PaymentEvent[]

  @@index([buyerId])
  @@index([status])
  @@index([createdAt])
  @@index([sellerId])
  @@index([deliveryMarketId])
  // Composite for common admin query: all orders in date range by status
  @@index([status, createdAt])
}

model OrderItem {
  id                    String @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  orderId               String @db.Uuid
  productId             String @db.Uuid
  quantity              Int
  priceInPaiseAtPurchase Int   // SNAPSHOT of price at time of purchase
  unitAtPurchase        String // SNAPSHOT of unit at time of purchase

  order   Order   @relation(fields: [orderId], references: [id], onDelete: Cascade)
  product Product @relation(fields: [productId], references: [id])

  @@index([orderId])
  @@index([productId])
}

model Shipment {
  id            String         @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  orderId       String         @unique @db.Uuid // one shipment per order
  driverId      String?        @db.Uuid
  routeId       String?        @db.Uuid
  status        ShipmentStatus @default(ASSIGNED)
  assignedAt    DateTime?      @db.Timestamptz
  pickedUpAt    DateTime?      @db.Timestamptz
  deliveredAt   DateTime?      @db.Timestamptz
  proofImageUrl String?        // Supabase Storage URL
  notes         String?
  createdAt     DateTime       @default(now()) @db.Timestamptz
  updatedAt     DateTime       @updatedAt @db.Timestamptz

  order  Order   @relation(fields: [orderId], references: [id])
  driver Driver? @relation(fields: [driverId], references: [id])
  route  Route?  @relation(fields: [routeId], references: [id])

  @@index([driverId])
  @@index([status])
  @@index([routeId])
}

model Invoice {
  id            String    @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  orderId       String    @unique @db.Uuid
  invoiceNumber String    @unique // PPF-2024-00001 format
  pdfUrl        String?   // Supabase Storage signed URL
  issuedAt      DateTime  @default(now()) @db.Timestamptz
  dueAt         DateTime? @db.Timestamptz
  paidAt        DateTime? @db.Timestamptz
  createdAt     DateTime  @default(now()) @db.Timestamptz

  order Order @relation(fields: [orderId], references: [id])

  @@index([invoiceNumber])
}

model PaymentEvent {
  id                 String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  orderId            String   @db.Uuid
  razorpayPaymentId  String?  // payment entity ID from Razorpay
  razorpayEventId    String   @unique // Razorpay event ID — UNIQUE prevents duplicate processing
  eventType          String   // "payment.captured", "payment.failed", "payment_link.paid"
  rawPayload         Json     // full Razorpay webhook payload — for audit + debugging
  processedAt        DateTime @default(now()) @db.Timestamptz

  order Order @relation(fields: [orderId], references: [id])

  @@index([orderId])
  @@index([razorpayPaymentId])
  // razorpayEventId @unique above serves as the idempotency index
}

model AuditLog {
  id         String   @id @default(dbgenerated("gen_random_uuid()")) @db.Uuid
  userId     String?  @db.Uuid // null for system actions
  action     String   // "ORDER_STATUS_CHANGED", "PRODUCT_DEACTIVATED", "DRIVER_ASSIGNED"
  entityType String   // "Order", "Product", "User", "Shipment"
  entityId   String   // UUID of the entity that changed
  metadata   Json?    // { before: {...}, after: {...} } snapshot of what changed
  ipAddress  String?
  userAgent  String?
  createdAt  DateTime @default(now()) @db.Timestamptz

  user User? @relation(fields: [userId], references: [id])

  @@index([userId])
  @@index([entityType, entityId]) // "all changes to Order X"
  @@index([createdAt])            // "all changes in last 24 hours"
  @@index([action])
}
```

---

## Index Strategy Explained

| Index | Query It Serves |
|-------|----------------|
| `Order(buyerId)` | `GET /orders` — buyer's own orders |
| `Order(status)` | Admin filter by PENDING, PAID, etc. |
| `Order(createdAt)` | Date range queries in reports |
| `Order(status, createdAt)` | "All PAID orders this week" — composite avoids two scans |
| `Product(sellerId)` | Filter products by seller |
| `Product(isActive)` | Catalog page — only active products |
| `Shipment(driverId)` | Driver's assigned deliveries |
| `Shipment(status)` | Ops dashboard filter |
| `AuditLog(entityType, entityId)` | "Show all changes to Order X" |
| `PaymentEvent(razorpayEventId)` | Idempotency check — unique constraint |
| `RefreshToken(tokenHash)` | Token lookup on every /auth/refresh call |

---

## Migration Commands

```bash
# First time setup
npx prisma migrate dev --name init

# After schema changes (development)
npx prisma migrate dev --name describe_your_change

# Deploy migrations to production
npx prisma migrate deploy

# Reset development database (DANGEROUS — data loss)
npx prisma migrate reset

# Open Prisma Studio (visual DB browser)
npx prisma studio

# Generate client after schema change
npx prisma generate
```

---

## Seed Data (prisma/seed.ts)

```typescript
// Creates the initial SUPER_ADMIN and sample data for development
import { PrismaClient, UserRole } from '@prisma/client'
import bcrypt from 'bcrypt'

const prisma = new PrismaClient()

async function main() {
  const passwordHash = await bcrypt.hash('Admin@123', 12)

  const admin = await prisma.user.upsert({
    where: { email: 'admin@purplepatchfarms.com' },
    update: {},
    create: {
      email: 'admin@purplepatchfarms.com',
      passwordHash,
      role: UserRole.SUPER_ADMIN,
      companyName: 'Purple Patch Farms',
      isActive: true,
    },
  })

  console.log(`✅ Super admin created: ${admin.email}`)

  // Sample seller
  const sellerUser = await prisma.user.upsert({
    where: { email: 'seller@farmco.com' },
    update: {},
    create: {
      email: 'seller@farmco.com',
      passwordHash: await bcrypt.hash('Seller@123', 12),
      role: UserRole.SELLER,
      companyName: 'Farm Co.',
      isActive: true,
      sellerProfile: {
        create: {
          businessName: 'Farm Co. Fresh Produce',
          isVerified: true,
          isActive: true,
        }
      }
    },
    include: { sellerProfile: true }
  })

  // Sample products
  if (sellerUser.sellerProfile) {
    await prisma.product.createMany({
      skipDuplicates: true,
      data: [
        { sellerId: sellerUser.sellerProfile.id, name: 'Tomatoes', priceInPaise: 4000, unit: 'kg', sku: 'TOM-001', stock: 500, isActive: true },
        { sellerId: sellerUser.sellerProfile.id, name: 'Potatoes', priceInPaise: 2500, unit: 'kg', sku: 'POT-001', stock: 1000, isActive: true },
        { sellerId: sellerUser.sellerProfile.id, name: 'Onions', priceInPaise: 3000, unit: 'kg', sku: 'ONI-001', stock: 800, isActive: true },
      ]
    })
  }

  // Sample market
  await prisma.market.upsert({
    where: { id: '00000000-0000-0000-0000-000000000001' },
    update: {},
    create: {
      id: '00000000-0000-0000-0000-000000000001',
      name: 'APMC Market Hyderabad',
      address: 'Bowenpally, Secunderabad',
      city: 'Hyderabad',
      isActive: true,
    }
  })

  console.log('✅ Sample data created')
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
```

---

## Common Queries Reference

```typescript
// Get order with all relations (admin detail view)
const order = await prisma.order.findUnique({
  where: { id: orderId },
  include: {
    buyer: { select: { id: true, email: true, companyName: true, phone: true } },
    seller: { select: { id: true, businessName: true } },
    items: {
      include: {
        product: { select: { name: true, unit: true, sku: true } }
      }
    },
    shipment: {
      include: {
        driver: { include: { user: { select: { companyName: true, phone: true } } } },
        route: true,
      }
    },
    invoice: true,
    paymentEvents: { orderBy: { processedAt: 'desc' } },
  }
})

// Consolidation report — what needs to go to each market today
const consolidation = await prisma.orderItem.groupBy({
  by: ['productId'],
  where: {
    order: {
      status: { in: ['CONFIRMED', 'PACKED', 'DISPATCHED'] },
      deliveryMarketId: marketId,
      createdAt: { gte: startOfDay, lte: endOfDay }
    }
  },
  _sum: { quantity: true },
  _count: { orderId: true }
})

// Idempotency check on order creation
const existing = await prisma.order.findFirst({
  where: { idempotencyKey, buyerId: req.user.id }
})
if (existing) return res.json({ orderId: existing.id, ...existing })
```

---

*Next: Read `03-INFRA-SETUP.md` →*
