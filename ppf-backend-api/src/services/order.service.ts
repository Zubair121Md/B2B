import { OrderStatus, PaymentMethod, Prisma } from "@prisma/client";
import { prisma } from "../prisma/client";
import { AppError } from "../utils/errors";
import { razorpayClient } from "../config/razorpay";
import { env } from "../config/env";
import { logger } from "../config/logger";

type OrderItemInput = { productId: string; quantity: number };

function encodeCursor(id: string, createdAt: Date): string {
  return Buffer.from(JSON.stringify({ id, createdAt: createdAt.toISOString() })).toString("base64url");
}

function decodeCursor(cursor: string): { id: string; createdAt: string } {
  return JSON.parse(Buffer.from(cursor, "base64url").toString("utf-8")) as { id: string; createdAt: string };
}

async function decrementStockAtomically(tx: Prisma.TransactionClient, productId: string, quantity: number): Promise<boolean> {
  const result = await tx.$executeRaw`
    UPDATE "Product"
    SET stock = stock - ${quantity},
        "updatedAt" = NOW()
    WHERE id = ${productId}::uuid
      AND stock >= ${quantity}
      AND "isActive" = true
  `;
  return result === 1;
}

export async function createOrderForBuyer(input: {
  buyerId: string;
  items: OrderItemInput[];
  idempotencyKey: string;
  deliveryMarketId?: string;
  notes?: string;
}) {
  const existing = await prisma.order.findFirst({
    where: { idempotencyKey: input.idempotencyKey, buyerId: input.buyerId },
  });
  if (existing) {
    return { isDuplicate: true, order: existing };
  }

  const productIds = [...new Set(input.items.map((i) => i.productId))];
  const products = await prisma.product.findMany({
    where: { id: { in: productIds }, isActive: true },
    select: { id: true, name: true, priceInPaise: true, stock: true, unit: true, sellerId: true },
  });
  const productMap = new Map(products.map((p) => [p.id, p]));

  let totalInPaise = 0;
  let sellerId: string | null = null;
  const validatedItems: Array<{ productId: string; quantity: number; priceInPaiseAtPurchase: number; unitAtPurchase: string }> = [];

  for (const item of input.items) {
    const product = productMap.get(item.productId);
    if (!product) {
      throw new AppError(`Product not found/inactive: ${item.productId}`, 400);
    }
    if (product.stock < item.quantity) {
      throw new AppError(`Insufficient stock for ${product.name}`, 409);
    }

    if (sellerId === null) {
      sellerId = product.sellerId;
    } else if (sellerId !== product.sellerId) {
      throw new AppError("All items in one order must belong to same seller for MVP", 400);
    }

    totalInPaise += product.priceInPaise * item.quantity;
    validatedItems.push({
      productId: product.id,
      quantity: item.quantity,
      priceInPaiseAtPurchase: product.priceInPaise,
      unitAtPurchase: product.unit,
    });
  }

  try {
    let razorpayOrderId: string | null = null;
    if (razorpayClient) {
      const paymentOrder = await razorpayClient.orders.create({
        amount: totalInPaise,
        currency: "INR",
        receipt: input.idempotencyKey,
      });
      razorpayOrderId = paymentOrder.id;
    } else {
      logger.warn("Razorpay keys missing. Order created without gateway order id.");
    }

    const createdOrder = await prisma.$transaction(async (tx) => {
      for (const item of validatedItems) {
        const ok = await decrementStockAtomically(tx, item.productId, item.quantity);
        if (!ok) {
          throw new AppError("Insufficient stock during checkout. Please retry.", 409);
        }
      }

      return tx.order.create({
        data: {
          buyerId: input.buyerId,
          sellerId: sellerId ?? undefined,
          status: OrderStatus.PENDING,
          totalInPaise,
          razorpayOrderId: razorpayOrderId ?? undefined,
          idempotencyKey: input.idempotencyKey,
          deliveryMarketId: input.deliveryMarketId,
          notes: input.notes,
          paymentMethod: PaymentMethod.RAZORPAY_CHECKOUT,
          items: {
            createMany: {
              data: validatedItems,
            },
          },
        },
      });
    });

    return { isDuplicate: false, order: createdOrder };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const duplicate = await prisma.order.findFirst({
        where: { idempotencyKey: input.idempotencyKey, buyerId: input.buyerId },
      });
      if (duplicate) {
        return { isDuplicate: true, order: duplicate };
      }
    }
    throw error;
  }
}

export async function listBuyerOrders(input: {
  buyerId: string;
  status?: string;
  limit?: number;
  cursor?: string;
}) {
  const safeLimit = input.limit ?? 20;
  let cursorFilter = {};
  if (input.cursor) {
    const parsedCursor = decodeCursor(input.cursor);
    cursorFilter = {
      OR: [{ createdAt: { lt: new Date(parsedCursor.createdAt) } }, { createdAt: new Date(parsedCursor.createdAt), id: { lt: parsedCursor.id } }],
    };
  }

  const orders = await prisma.order.findMany({
    where: {
      buyerId: input.buyerId,
      ...(input.status && Object.values(OrderStatus).includes(input.status as OrderStatus)
        ? { status: input.status as OrderStatus }
        : {}),
      ...cursorFilter,
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: safeLimit + 1,
    include: {
      items: { select: { quantity: true, priceInPaiseAtPurchase: true, product: { select: { name: true, unit: true } } } },
    },
  });

  const hasMore = orders.length > safeLimit;
  const page = hasMore ? orders.slice(0, safeLimit) : orders;
  const last = page.at(-1);
  return {
    orders: page,
    hasMore,
    nextCursor: hasMore && last ? encodeCursor(last.id, last.createdAt) : null,
  };
}

export async function getBuyerOrderById(buyerId: string, orderId: string) {
  const order = await prisma.order.findFirst({
    where: { id: orderId, buyerId },
    include: {
      items: { include: { product: { select: { name: true, unit: true, sku: true } } } },
      shipment: true,
      invoice: true,
      paymentEvents: { orderBy: { processedAt: "desc" } },
    },
  });

  if (!order) {
    throw new AppError("Order not found", 404);
  }
  return order;
}

export async function getBuyerOrderStatus(buyerId: string, orderId: string) {
  const order = await prisma.order.findFirst({
    where: { id: orderId, buyerId },
    select: { id: true, status: true, totalInPaise: true },
  });
  if (!order) {
    throw new AppError("Order not found", 404);
  }
  return {
    orderId: order.id,
    status: order.status,
    totalInPaise: order.totalInPaise,
  };
}

export function getRazorpayPublicKey(): string | null {
  return env.RAZORPAY_KEY_ID ?? null;
}
