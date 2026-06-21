import type { Prisma } from "@prisma/client";

function buildInvoiceNumber(nextNumber: number): string {
  const year = new Date().getUTCFullYear();
  return `PPF-${year}-${String(nextNumber).padStart(5, "0")}`;
}

export async function ensureInvoiceForOrder(
  tx: Prisma.TransactionClient,
  orderId: string,
  options?: { paidAt?: Date | null },
) {
  // Use a transaction-scoped advisory lock to serialize invoice number allocation.
  // This avoids duplicate invoice numbers under concurrent webhook/delivery updates.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(20240617)`;

  const existing = await tx.invoice.findUnique({ where: { orderId } });
  if (existing) {
    if (options?.paidAt && !existing.paidAt) {
      return tx.invoice.update({
        where: { id: existing.id },
        data: { paidAt: options.paidAt },
      });
    }
    return existing;
  }

  const latest = await tx.invoice.findFirst({
    orderBy: { createdAt: "desc" },
    select: { invoiceNumber: true },
  });
  const latestSeq = latest?.invoiceNumber.match(/PPF-\d{4}-(\d{5})$/)?.[1];
  const nextSeq = latestSeq ? Number.parseInt(latestSeq, 10) + 1 : 1;
  const invoiceNumber = buildInvoiceNumber(nextSeq);

  return tx.invoice.create({
    data: {
      orderId,
      invoiceNumber,
      paidAt: options?.paidAt ?? null,
    },
  });
}
