import bcrypt from "bcrypt";
import { Prisma, UserRole } from "@prisma/client";
import { prisma } from "../prisma/client";
import { AppError } from "../utils/errors";

type AdminActor = { userId: string; ipAddress?: string; userAgent?: string };

async function writeAuditLog(tx: Prisma.TransactionClient, actor: AdminActor, params: { action: string; entityType: string; entityId: string; metadata?: object }) {
  await tx.auditLog.create({
    data: {
      userId: actor.userId,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      metadata: params.metadata ?? undefined,
      ipAddress: actor.ipAddress,
      userAgent: actor.userAgent,
    },
  });
}

export async function listSellers() {
  return prisma.seller.findMany({
    orderBy: { createdAt: "desc" },
    include: { user: { select: { email: true, companyName: true, phone: true, isActive: true } } },
  });
}

export async function createSeller(input: {
  email: string;
  password: string;
  companyName: string;
  phone?: string;
  businessName: string;
  gstNumber?: string;
}, actor: AdminActor) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({ where: { email: input.email } });
    if (existing) throw new AppError("Email already registered", 409);

    const passwordHash = await bcrypt.hash(input.password, 12);
    const created = await tx.user.create({
      data: {
        email: input.email,
        passwordHash,
        role: UserRole.SELLER,
        companyName: input.companyName,
        phone: input.phone,
        isActive: true,
        sellerProfile: {
          create: {
            businessName: input.businessName,
            gstNumber: input.gstNumber,
            isActive: true,
            isVerified: false,
          },
        },
      },
      include: { sellerProfile: true },
    });

    await writeAuditLog(tx, actor, {
      action: "SELLER_CREATED",
      entityType: "Seller",
      entityId: created.sellerProfile?.id ?? created.id,
      metadata: { email: input.email },
    });

    return created;
  });
}

export async function updateSeller(sellerId: string, data: { businessName?: string; gstNumber?: string; isVerified?: boolean; isActive?: boolean }, actor: AdminActor) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.seller.findUnique({ where: { id: sellerId } });
    if (!current) throw new AppError("Seller not found", 404);

    const updated = await tx.seller.update({ where: { id: sellerId }, data });
    await writeAuditLog(tx, actor, {
      action: "SELLER_UPDATED",
      entityType: "Seller",
      entityId: sellerId,
      metadata: { before: current, after: updated },
    });
    return updated;
  });
}

export async function listProductsAdmin() {
  return prisma.product.findMany({
    orderBy: { createdAt: "desc" },
    include: { seller: { select: { id: true, businessName: true } } },
  });
}

export async function createProductAdmin(data: {
  sellerId: string; name: string; description?: string; priceInPaise: number; unit: string; sku: string; stock: number; imageUrl?: string;
}, actor: AdminActor) {
  return prisma.$transaction(async (tx) => {
    const created = await tx.product.create({ data });
    await writeAuditLog(tx, actor, { action: "PRODUCT_CREATED", entityType: "Product", entityId: created.id, metadata: data });
    return created;
  });
}

export async function updateProductAdmin(productId: string, data: { name?: string; description?: string; priceInPaise?: number; unit?: string; stock?: number; imageUrl?: string; isActive?: boolean }, actor: AdminActor) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.product.findUnique({ where: { id: productId } });
    if (!current) throw new AppError("Product not found", 404);
    const updated = await tx.product.update({ where: { id: productId }, data });
    await writeAuditLog(tx, actor, {
      action: "PRODUCT_UPDATED",
      entityType: "Product",
      entityId: productId,
      metadata: { before: current, after: updated },
    });
    return updated;
  });
}

export async function listMarketsAdmin() {
  return prisma.market.findMany({ orderBy: { createdAt: "desc" } });
}

export async function createMarketAdmin(data: { name: string; address: string; city: string; lat?: number; lng?: number; managerId?: string }, actor: AdminActor) {
  return prisma.$transaction(async (tx) => {
    const created = await tx.market.create({ data });
    await writeAuditLog(tx, actor, { action: "MARKET_CREATED", entityType: "Market", entityId: created.id });
    return created;
  });
}

export async function updateMarketAdmin(marketId: string, data: { name?: string; address?: string; city?: string; lat?: number; lng?: number; managerId?: string; isActive?: boolean }, actor: AdminActor) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.market.findUnique({ where: { id: marketId } });
    if (!current) throw new AppError("Market not found", 404);
    const updated = await tx.market.update({ where: { id: marketId }, data });
    await writeAuditLog(tx, actor, {
      action: "MARKET_UPDATED",
      entityType: "Market",
      entityId: marketId,
      metadata: { before: current, after: updated },
    });
    return updated;
  });
}

export async function listDriversAdmin() {
  return prisma.driver.findMany({
    orderBy: { createdAt: "desc" },
    include: { user: { select: { email: true, companyName: true, phone: true } }, currentRoute: true },
  });
}

export async function createDriverAdmin(data: { userId: string; licenseNumber?: string; vehicleNumber?: string; currentRouteId?: string }, actor: AdminActor) {
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: data.userId } });
    if (!user) throw new AppError("User not found", 404);
    if (user.role !== UserRole.DRIVER) throw new AppError("User role must be DRIVER", 400);

    const created = await tx.driver.create({ data });
    await writeAuditLog(tx, actor, { action: "DRIVER_CREATED", entityType: "Driver", entityId: created.id, metadata: data });
    return created;
  });
}

export async function updateDriverAdmin(driverId: string, data: { licenseNumber?: string; vehicleNumber?: string; currentRouteId?: string; isAvailable?: boolean }, actor: AdminActor) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.driver.findUnique({ where: { id: driverId } });
    if (!current) throw new AppError("Driver not found", 404);
    const updated = await tx.driver.update({ where: { id: driverId }, data });
    await writeAuditLog(tx, actor, {
      action: "DRIVER_UPDATED",
      entityType: "Driver",
      entityId: driverId,
      metadata: { before: current, after: updated },
    });
    return updated;
  });
}

export async function listRoutesAdmin() {
  return prisma.route.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      routeMarkets: { orderBy: { sequence: "asc" }, include: { market: true } },
    },
  });
}

export async function createRouteAdmin(data: { name: string }, actor: AdminActor) {
  return prisma.$transaction(async (tx) => {
    const created = await tx.route.create({ data });
    await writeAuditLog(tx, actor, { action: "ROUTE_CREATED", entityType: "Route", entityId: created.id });
    return created;
  });
}

export async function updateRouteAdmin(routeId: string, data: { name?: string; isActive?: boolean }, actor: AdminActor) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.route.findUnique({ where: { id: routeId } });
    if (!current) throw new AppError("Route not found", 404);
    const updated = await tx.route.update({ where: { id: routeId }, data });
    await writeAuditLog(tx, actor, {
      action: "ROUTE_UPDATED",
      entityType: "Route",
      entityId: routeId,
      metadata: { before: current, after: updated },
    });
    return updated;
  });
}

export async function addRouteMarketAdmin(routeId: string, data: { marketId: string; sequence: number }, actor: AdminActor) {
  return prisma.$transaction(async (tx) => {
    const created = await tx.routeMarket.create({ data: { routeId, marketId: data.marketId, sequence: data.sequence } });
    await writeAuditLog(tx, actor, {
      action: "ROUTE_MARKET_ADDED",
      entityType: "RouteMarket",
      entityId: created.id,
      metadata: { routeId, ...data },
    });
    return created;
  });
}

export async function removeRouteMarketAdmin(routeId: string, marketId: string, actor: AdminActor) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.routeMarket.findFirst({ where: { routeId, marketId } });
    if (!current) throw new AppError("Route market mapping not found", 404);
    await tx.routeMarket.delete({ where: { id: current.id } });
    await writeAuditLog(tx, actor, {
      action: "ROUTE_MARKET_REMOVED",
      entityType: "RouteMarket",
      entityId: current.id,
      metadata: { routeId, marketId },
    });
    return { removed: true };
  });
}
