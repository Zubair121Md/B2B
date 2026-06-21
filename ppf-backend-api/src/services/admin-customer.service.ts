import { Prisma } from "@prisma/client";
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

export async function listPendingCustomers() {
  return prisma.user.findMany({
    where: { role: "B2B_BUYER", isActive: false },
    orderBy: { createdAt: "desc" },
    select: { id: true, email: true, companyName: true, phone: true, createdAt: true, isActive: true },
  });
}

export async function approvePendingCustomer(customerId: string, actor: AdminActor) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.user.findUnique({ where: { id: customerId } });
    if (!current || current.role !== "B2B_BUYER") {
      throw new AppError("Pending customer not found", 404);
    }

    const updated = await tx.user.update({ where: { id: customerId }, data: { isActive: true } });
    await writeAuditLog(tx, actor, {
      action: "PENDING_CUSTOMER_APPROVED",
      entityType: "User",
      entityId: customerId,
      metadata: { before: { isActive: current.isActive }, after: { isActive: true } },
    });
    return updated;
  });
}

export async function rejectPendingCustomer(customerId: string, reason: string | undefined, actor: AdminActor) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.user.findUnique({ where: { id: customerId } });
    if (!current || current.role !== "B2B_BUYER") {
      throw new AppError("Pending customer not found", 404);
    }

    const updated = await tx.user.update({ where: { id: customerId }, data: { isActive: false } });
    await writeAuditLog(tx, actor, {
      action: "PENDING_CUSTOMER_REJECTED",
      entityType: "User",
      entityId: customerId,
      metadata: { reason },
    });
    return updated;
  });
}
