import { prisma } from "../prisma/client";
import { redisGet, redisSet } from "../config/redis";

type ReportFilters = {
  dateFrom?: string;
  dateTo?: string;
  marketId?: string;
  sellerId?: string;
};

function parseDates(filters: ReportFilters) {
  const start = filters.dateFrom ? new Date(filters.dateFrom) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const end = filters.dateTo ? new Date(filters.dateTo) : new Date();
  return { start, end };
}

function reportCacheKey(name: string, filters: ReportFilters): string {
  return `ppf:report:${name}:${JSON.stringify(filters)}`;
}

export async function consolidationReport(filters: ReportFilters) {
  const key = reportCacheKey("consolidation", filters);
  const cached = await redisGet(key);
  if (cached) return JSON.parse(cached);

  const { start, end } = parseDates(filters);
  const rows = await prisma.orderItem.groupBy({
    by: ["productId"],
    where: {
      order: {
        status: { in: ["CONFIRMED", "PACKED", "DISPATCHED", "DELIVERED", "PAID"] },
        createdAt: { gte: start, lte: end },
        ...(filters.marketId ? { deliveryMarketId: filters.marketId } : {}),
      },
      product: {
        ...(filters.sellerId ? { sellerId: filters.sellerId } : {}),
      },
    },
    _sum: { quantity: true, priceInPaiseAtPurchase: true },
    _count: { orderId: true },
  });

  const productIds = rows.map((r) => r.productId);
  const products = await prisma.product.findMany({
    where: { id: { in: productIds } },
    select: { id: true, name: true, unit: true, seller: { select: { businessName: true } } },
  });
  const productMap = new Map(products.map((p) => [p.id, p]));

  const report = rows.map((row) => {
    const product = productMap.get(row.productId);
    return {
      productId: row.productId,
      productName: product?.name ?? "Unknown",
      unit: product?.unit ?? "unit",
      sellerName: product?.seller.businessName ?? "Unknown",
      totalQuantity: row._sum.quantity ?? 0,
      totalValueInPaise: (row._sum.quantity ?? 0) * (row._sum.priceInPaiseAtPurchase ?? 0),
      orderCount: row._count.orderId,
    };
  });

  await redisSet(key, JSON.stringify(report), 900);
  return report;
}

export async function productSalesReport(filters: ReportFilters) {
  const key = reportCacheKey("product-sales", filters);
  const cached = await redisGet(key);
  if (cached) return JSON.parse(cached);

  const { start, end } = parseDates(filters);
  const rows = await prisma.orderItem.groupBy({
    by: ["productId"],
    where: {
      order: {
        status: { in: ["PAID", "DELIVERED"] },
        createdAt: { gte: start, lte: end },
      },
      product: {
        ...(filters.sellerId ? { sellerId: filters.sellerId } : {}),
      },
    },
    _sum: { quantity: true, priceInPaiseAtPurchase: true },
    _count: { orderId: true },
  });

  const productIds = rows.map((r) => r.productId);
  const products = await prisma.product.findMany({
    where: { id: { in: productIds } },
    select: { id: true, name: true, unit: true, seller: { select: { businessName: true } } },
  });
  const productMap = new Map(products.map((p) => [p.id, p]));

  const report = rows.map((row) => {
    const product = productMap.get(row.productId);
    return {
      productId: row.productId,
      productName: product?.name ?? "Unknown",
      unit: product?.unit ?? "unit",
      sellerName: product?.seller.businessName ?? "Unknown",
      totalQuantitySold: row._sum.quantity ?? 0,
      totalRevenueInPaise: (row._sum.quantity ?? 0) * (row._sum.priceInPaiseAtPurchase ?? 0),
      orderCount: row._count.orderId,
    };
  });

  await redisSet(key, JSON.stringify(report), 900);
  return report;
}

export async function customerReport(filters: ReportFilters) {
  const key = reportCacheKey("customer", filters);
  const cached = await redisGet(key);
  if (cached) return JSON.parse(cached);

  const { start, end } = parseDates(filters);
  const rows = await prisma.order.groupBy({
    by: ["buyerId"],
    where: {
      status: { in: ["PAID", "DELIVERED", "CONFIRMED", "DISPATCHED", "PACKED"] },
      createdAt: { gte: start, lte: end },
      ...(filters.marketId ? { deliveryMarketId: filters.marketId } : {}),
    },
    _sum: { totalInPaise: true },
    _count: { id: true },
    _max: { createdAt: true },
  });

  const buyerIds = rows.map((r) => r.buyerId);
  const buyers = await prisma.user.findMany({
    where: { id: { in: buyerIds } },
    select: { id: true, companyName: true, email: true },
  });
  const buyerMap = new Map(buyers.map((b) => [b.id, b]));

  const report = rows.map((row) => {
    const buyer = buyerMap.get(row.buyerId);
    const total = row._sum.totalInPaise ?? 0;
    const count = row._count.id ?? 0;
    return {
      buyerId: row.buyerId,
      companyName: buyer?.companyName ?? "Unknown",
      email: buyer?.email ?? "",
      totalOrders: count,
      totalSpendInPaise: total,
      avgOrderValueInPaise: count > 0 ? Math.floor(total / count) : 0,
      lastOrderAt: row._max.createdAt,
    };
  });

  await redisSet(key, JSON.stringify(report), 900);
  return report;
}

export async function marketSalesReport(filters: ReportFilters) {
  const key = reportCacheKey("market-sales", filters);
  const cached = await redisGet(key);
  if (cached) return JSON.parse(cached);

  const { start, end } = parseDates(filters);
  const rows = await prisma.order.groupBy({
    by: ["deliveryMarketId"],
    where: {
      status: { in: ["PAID", "DELIVERED"] },
      createdAt: { gte: start, lte: end },
      deliveryMarketId: { not: null },
      ...(filters.marketId ? { deliveryMarketId: filters.marketId } : {}),
    },
    _sum: { totalInPaise: true },
    _count: { id: true },
  });

  const marketIds = rows.map((r) => r.deliveryMarketId).filter((v): v is string => Boolean(v));
  const markets = await prisma.market.findMany({
    where: { id: { in: marketIds } },
    select: { id: true, name: true, city: true },
  });
  const marketMap = new Map(markets.map((m) => [m.id, m]));

  const report = rows.map((row) => {
    const market = row.deliveryMarketId ? marketMap.get(row.deliveryMarketId) : null;
    const total = row._sum.totalInPaise ?? 0;
    const count = row._count.id ?? 0;
    return {
      marketId: row.deliveryMarketId,
      marketName: market?.name ?? "Unknown",
      city: market?.city ?? "",
      totalOrders: count,
      totalRevenueInPaise: total,
      avgOrderValueInPaise: count > 0 ? Math.floor(total / count) : 0,
    };
  });

  await redisSet(key, JSON.stringify(report), 900);
  return report;
}

export async function driverPerformanceReport(filters: ReportFilters) {
  const key = reportCacheKey("driver-performance", filters);
  const cached = await redisGet(key);
  if (cached) return JSON.parse(cached);

  const { start, end } = parseDates(filters);
  const rows = await prisma.shipment.groupBy({
    by: ["driverId", "status"],
    where: {
      driverId: { not: null },
      createdAt: { gte: start, lte: end },
      ...(filters.marketId ? { order: { deliveryMarketId: filters.marketId } } : {}),
    },
    _count: { id: true },
  });

  const driverIds = rows.map((r) => r.driverId).filter((v): v is string => Boolean(v));
  const drivers = await prisma.driver.findMany({
    where: { id: { in: driverIds } },
    select: { id: true, vehicleNumber: true, user: { select: { companyName: true } } },
  });
  const driverMap = new Map(drivers.map((d) => [d.id, d]));

  const aggregate = new Map<
    string,
    { driverId: string; driverName: string; vehicleNumber: string | null; totalDeliveries: number; onTimeDeliveries: number; failedDeliveries: number }
  >();

  for (const row of rows) {
    if (!row.driverId) continue;
    const existing =
      aggregate.get(row.driverId) ??
      {
        driverId: row.driverId,
        driverName: driverMap.get(row.driverId)?.user.companyName ?? "Unknown",
        vehicleNumber: driverMap.get(row.driverId)?.vehicleNumber ?? null,
        totalDeliveries: 0,
        onTimeDeliveries: 0,
        failedDeliveries: 0,
      };
    existing.totalDeliveries += row._count.id;
    if (row.status === "DELIVERED") existing.onTimeDeliveries += row._count.id;
    if (row.status === "FAILED_DELIVERY") existing.failedDeliveries += row._count.id;
    aggregate.set(row.driverId, existing);
  }

  const report = [...aggregate.values()].map((row) => ({
    ...row,
    onTimeRate: row.totalDeliveries > 0 ? Number(((row.onTimeDeliveries / row.totalDeliveries) * 100).toFixed(2)) : 0,
  }));

  await redisSet(key, JSON.stringify(report), 900);
  return report;
}

export async function orderVsSaleReport(filters: ReportFilters) {
  const key = reportCacheKey("order-vs-sale", filters);
  const cached = await redisGet(key);
  if (cached) return JSON.parse(cached);

  const { start, end } = parseDates(filters);
  const orders = await prisma.order.findMany({
    where: {
      createdAt: { gte: start, lte: end },
      ...(filters.marketId ? { deliveryMarketId: filters.marketId } : {}),
      ...(filters.sellerId ? { sellerId: filters.sellerId } : {}),
    },
    orderBy: { createdAt: "desc" },
    include: {
      buyer: { select: { companyName: true } },
      items: { include: { product: { select: { name: true } } } },
      shipment: { select: { deliveredAt: true } },
    },
    take: 500,
  });

  const report = orders.map((order) => ({
    orderId: order.id,
    buyerCompany: order.buyer.companyName,
    createdAt: order.createdAt,
    orderedItems: order.items.map((item) => ({ name: item.product.name, quantity: item.quantity })),
    finalStatus: order.status,
    deliveredAt: order.shipment?.deliveredAt ?? null,
    variance: order.status !== "DELIVERED",
  }));

  await redisSet(key, JSON.stringify(report), 900);
  return report;
}
