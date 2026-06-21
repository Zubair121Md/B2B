import { OrderStatus, Prisma, ShipmentStatus } from "@prisma/client";
import { prisma } from "../prisma/client";
import { AppError } from "../utils/errors";
import { razorpayClient } from "../config/razorpay";
import { ensureInvoiceForOrder } from "./invoice.service";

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

const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ["PAID", "FAILED", "CANCELLED", "INVOICED"],
  PAID: ["CONFIRMED", "REFUNDED", "CANCELLED", "DELIVERED"],
  CONFIRMED: ["PACKED", "CANCELLED"],
  PACKED: ["DISPATCHED", "CANCELLED"],
  DISPATCHED: ["DELIVERED", "FAILED"],
  DELIVERED: ["REFUNDED"],
  FAILED: [],
  REFUNDED: [],
  CANCELLED: [],
  INVOICED: ["PAID", "CANCELLED"],
};

const SHIPMENT_TRANSITIONS: Record<ShipmentStatus, ShipmentStatus[]> = {
  ASSIGNED: ["PICKED_UP", "FAILED_DELIVERY"],
  PICKED_UP: ["IN_TRANSIT", "FAILED_DELIVERY"],
  IN_TRANSIT: ["DELIVERED", "FAILED_DELIVERY"],
  DELIVERED: [],
  FAILED_DELIVERY: [],
};

function assertOrderTransition(current: OrderStatus, next: OrderStatus): void {
  if (current === next) return;
  if (!ORDER_TRANSITIONS[current].includes(next)) {
    throw new AppError(`Invalid order status transition: ${current} -> ${next}`, 409);
  }
}

function assertShipmentTransition(current: ShipmentStatus, next: ShipmentStatus): void {
  if (current === next) return;
  if (!SHIPMENT_TRANSITIONS[current].includes(next)) {
    throw new AppError(`Invalid shipment status transition: ${current} -> ${next}`, 409);
  }
}

export async function adminListOrders(input: {
  status?: OrderStatus;
  buyerId?: string;
  sellerId?: string;
  marketId?: string;
  limit?: number;
}) {
  const limit = input.limit ?? 30;
  return prisma.order.findMany({
    where: {
      ...(input.status ? { status: input.status } : {}),
      ...(input.buyerId ? { buyerId: input.buyerId } : {}),
      ...(input.sellerId ? { sellerId: input.sellerId } : {}),
      ...(input.marketId ? { deliveryMarketId: input.marketId } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      buyer: { select: { id: true, email: true, companyName: true } },
      seller: { select: { id: true, businessName: true } },
      deliveryMarket: true,
      items: { include: { product: { select: { name: true, unit: true } } } },
      shipment: true,
    },
  });
}

export async function adminGetOrderById(orderId: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      buyer: { select: { id: true, email: true, companyName: true, phone: true } },
      seller: { select: { id: true, businessName: true } },
      deliveryMarket: true,
      items: { include: { product: { select: { name: true, unit: true, sku: true } } } },
      shipment: { include: { driver: { include: { user: { select: { companyName: true, phone: true } } } }, route: true } },
      invoice: true,
      paymentEvents: { orderBy: { processedAt: "desc" } },
    },
  });
  if (!order) {
    throw new AppError("Order not found", 404);
  }
  return order;
}

export async function adminUpdateOrderStatus(orderId: string, status: OrderStatus, reason: string | undefined, actor: AdminActor) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.order.findUnique({ where: { id: orderId } });
    if (!current) {
      throw new AppError("Order not found", 404);
    }
    assertOrderTransition(current.status, status);

    const updated = await tx.order.update({ where: { id: orderId }, data: { status, notes: reason ?? current.notes } });

    await writeAuditLog(tx, actor, {
      action: "ORDER_STATUS_CHANGED",
      entityType: "Order",
      entityId: orderId,
      metadata: { before: { status: current.status }, after: { status }, reason },
    });

    return updated;
  });
}

export async function adminAssignDriver(orderId: string, driverId: string, routeId: string | undefined, actor: AdminActor) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) {
      throw new AppError("Order not found", 404);
    }
    const assignableStatuses = new Set<OrderStatus>([OrderStatus.PAID, OrderStatus.CONFIRMED, OrderStatus.PACKED]);
    if (!assignableStatuses.has(order.status)) {
      throw new AppError("Driver can only be assigned for paid/confirmed/packed orders", 409);
    }

    const driver = await tx.driver.findUnique({ where: { id: driverId } });
    if (!driver) {
      throw new AppError("Driver not found", 404);
    }

    const shipment = await tx.shipment.upsert({
      where: { orderId },
      update: {
        driverId,
        routeId,
        status: ShipmentStatus.ASSIGNED,
        assignedAt: new Date(),
      },
      create: {
        orderId,
        driverId,
        routeId,
        status: ShipmentStatus.ASSIGNED,
        assignedAt: new Date(),
      },
    });

    await tx.order.update({
      where: { id: orderId },
      data: { status: OrderStatus.DISPATCHED },
    });

    await writeAuditLog(tx, actor, {
      action: "DRIVER_ASSIGNED",
      entityType: "Shipment",
      entityId: shipment.id,
      metadata: { orderId, driverId, routeId },
    });

    return shipment;
  });
}

export async function adminGeneratePaymentLink(orderId: string, actor: AdminActor) {
  const rp = razorpayClient;
  if (!rp) {
    throw new AppError("Razorpay is not configured", 503);
  }

  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId } });
    if (!order) {
      throw new AppError("Order not found", 404);
    }
    const linkAllowedStatuses = new Set<OrderStatus>([OrderStatus.PENDING, OrderStatus.FAILED]);
    if (!linkAllowedStatuses.has(order.status)) {
      throw new AppError("Payment link can only be generated for pending/failed orders", 409);
    }

    if (order.paymentLinkId) {
      return { paymentLinkId: order.paymentLinkId, status: "already_exists" as const };
    }

    const paymentLink = (await (rp.paymentLink.create as unknown as (payload: object) => Promise<{ id: string; short_url: string }>)({
      amount: order.totalInPaise,
      currency: "INR",
      description: `Payment for order ${order.id}`,
      reference_id: order.id,
      notify: { sms: false, email: false },
      accept_partial: false,
    })) as { id: string; short_url: string };

    const updated = await tx.order.update({
      where: { id: order.id },
      data: {
        paymentLinkId: paymentLink.id,
        status: OrderStatus.INVOICED,
      },
    });

    await writeAuditLog(tx, actor, {
      action: "PAYMENT_LINK_GENERATED",
      entityType: "Order",
      entityId: order.id,
      metadata: { paymentLinkId: paymentLink.id, shortUrl: paymentLink.short_url },
    });

    return {
      paymentLinkId: updated.paymentLinkId,
      paymentLinkUrl: paymentLink.short_url,
      status: "created" as const,
    };
  });
}

export async function adminListShipments(input: { status?: ShipmentStatus; limit?: number }) {
  const limit = input.limit ?? 50;
  return prisma.shipment.findMany({
    where: input.status ? { status: input.status } : {},
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      order: {
        select: {
          id: true,
          status: true,
          totalInPaise: true,
          buyer: { select: { companyName: true, email: true } },
          deliveryMarket: { select: { name: true, city: true } },
        },
      },
      driver: { include: { user: { select: { companyName: true, phone: true } } } },
      route: { select: { id: true, name: true } },
    },
  });
}

export async function adminUpdateShipmentStatus(
  shipmentId: string,
  input: { status: ShipmentStatus; proofImageUrl?: string; notes?: string },
  actor: AdminActor,
) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.shipment.findUnique({ where: { id: shipmentId } });
    if (!current) {
      throw new AppError("Shipment not found", 404);
    }
    assertShipmentTransition(current.status, input.status);

    const now = new Date();
    const updated = await tx.shipment.update({
      where: { id: shipmentId },
      data: {
        status: input.status,
        notes: input.notes ?? current.notes ?? undefined,
        proofImageUrl: input.proofImageUrl ?? current.proofImageUrl ?? undefined,
        pickedUpAt: input.status === ShipmentStatus.PICKED_UP ? now : current.pickedUpAt,
        deliveredAt: input.status === ShipmentStatus.DELIVERED ? now : current.deliveredAt,
      },
    });

    if (input.status === ShipmentStatus.DELIVERED) {
      await tx.order.update({
        where: { id: current.orderId },
        data: { status: OrderStatus.DELIVERED },
      });
      await ensureInvoiceForOrder(tx, current.orderId, { paidAt: now });
    }

    await writeAuditLog(tx, actor, {
      action: "SHIPMENT_STATUS_CHANGED",
      entityType: "Shipment",
      entityId: shipmentId,
      metadata: { before: { status: current.status }, after: { status: input.status } },
    });

    return updated;
  });
}
