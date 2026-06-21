import { prisma } from "../prisma/client";

export async function listActiveMarkets() {
  return prisma.market.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, address: true, city: true },
  });
}
