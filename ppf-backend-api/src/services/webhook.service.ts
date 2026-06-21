import crypto from "crypto";
import { OrderStatus } from "@prisma/client";
import { prisma } from "../prisma/client";
import { env } from "../config/env";
import { logger } from "../config/logger";
import { ensureInvoiceForOrder } from "./invoice.service";

type RazorpayWebhookPayload = {
  id: string;
  event: string;
  payload?: {
    payment?: { entity?: { id?: string; order_id?: string } };
    payment_link?: { entity?: { id?: string } };
  };
};

function verifySignature(rawBody: Buffer, signature: string): boolean {
  if (!env.RAZORPAY_WEBHOOK_SECRET) {
    return false;
  }

  const expected = crypto.createHmac("sha256", env.RAZORPAY_WEBHOOK_SECRET).update(rawBody).digest("hex");
  const sigBuffer = Buffer.from(signature, "hex");
  const expectedBuffer = Buffer.from(expected, "hex");

  return sigBuffer.length === expectedBuffer.length && crypto.timingSafeEqual(sigBuffer, expectedBuffer);
}

export async function processRazorpayWebhook(rawBody: Buffer, signature: string) {
  if (!verifySignature(rawBody, signature)) {
    return { statusCode: 400, body: { error: "Invalid signature" } };
  }

  let payload: RazorpayWebhookPayload;
  try {
    payload = JSON.parse(rawBody.toString("utf-8")) as RazorpayWebhookPayload;
  } catch {
    return { statusCode: 400, body: { error: "Invalid JSON payload" } };
  }

  if (!payload.id || !payload.event) {
    return { statusCode: 400, body: { error: "Malformed payload" } };
  }

  const existing = await prisma.paymentEvent.findUnique({
    where: { razorpayEventId: payload.id },
  });
  if (existing) {
    return { statusCode: 200, body: { status: "already_processed" } };
  }

  let orderId: string | null = null;
  let updateStatus: OrderStatus | null = null;

  if (payload.event === "payment.captured") {
    const razorpayOrderId = payload.payload?.payment?.entity?.order_id;
    if (razorpayOrderId) {
      const order = await prisma.order.findFirst({ where: { razorpayOrderId } });
      if (order) {
        orderId = order.id;
        updateStatus = OrderStatus.PAID;
      }
    }
  } else if (payload.event === "payment.failed") {
    const razorpayOrderId = payload.payload?.payment?.entity?.order_id;
    if (razorpayOrderId) {
      const order = await prisma.order.findFirst({ where: { razorpayOrderId } });
      if (order) {
        orderId = order.id;
        updateStatus = OrderStatus.FAILED;
      }
    }
  } else if (payload.event === "payment_link.paid") {
    const paymentLinkId = payload.payload?.payment_link?.entity?.id;
    if (paymentLinkId) {
      const order = await prisma.order.findFirst({ where: { paymentLinkId } });
      if (order) {
        orderId = order.id;
        updateStatus = OrderStatus.PAID;
      }
    }
  }

  if (!orderId) {
    logger.warn({ eventId: payload.id, eventType: payload.event }, "Webhook received but no matching order found");
    return { statusCode: 200, body: { status: "ok" } };
  }

  await prisma.$transaction(async (tx) => {
    const currentOrder = await tx.order.findUnique({ where: { id: orderId } });
    if (!currentOrder) {
      return;
    }

    if (updateStatus) {
      const allowedPaidFrom = new Set<OrderStatus>([OrderStatus.PENDING, OrderStatus.INVOICED, OrderStatus.FAILED]);
      const allowedFailFrom = new Set<OrderStatus>([OrderStatus.PENDING, OrderStatus.INVOICED]);
      if (updateStatus === OrderStatus.PAID && !allowedPaidFrom.has(currentOrder.status)) {
        logger.warn({ orderId, status: currentOrder.status }, "Skipping webhook paid transition due to invalid current status");
      } else if (updateStatus === OrderStatus.FAILED && !allowedFailFrom.has(currentOrder.status)) {
        logger.warn({ orderId, status: currentOrder.status }, "Skipping webhook failed transition due to invalid current status");
      } else {
        await tx.order.update({
          where: { id: orderId },
          data: { status: updateStatus },
        });

        if (updateStatus === OrderStatus.PAID) {
          await ensureInvoiceForOrder(tx, orderId, { paidAt: new Date() });
        }
      }
    }

    await tx.paymentEvent.create({
      data: {
        orderId,
        razorpayEventId: payload.id,
        eventType: payload.event,
        razorpayPaymentId: payload.payload?.payment?.entity?.id ?? null,
        rawPayload: payload as unknown as object,
      },
    });
  });

  return { statusCode: 200, body: { status: "ok" } };
}
