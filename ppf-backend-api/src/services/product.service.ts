import { prisma } from "../prisma/client";

type ListProductsInput = {
  search?: string;
  sellerId?: string;
  unit?: string;
  minPrice?: number;
  maxPrice?: number;
  cursor?: string;
  limit?: number;
};

type ProductCursor = { id: string; createdAt: string };

function encodeCursor(id: string, createdAt: Date): string {
  return Buffer.from(JSON.stringify({ id, createdAt: createdAt.toISOString() })).toString("base64url");
}

function decodeCursor(cursor: string): ProductCursor {
  return JSON.parse(Buffer.from(cursor, "base64url").toString("utf-8")) as ProductCursor;
}

export async function listProducts(input: ListProductsInput) {
  const safeLimit = input.limit ?? 20;
  let cursorFilter = {};

  if (input.cursor) {
    const parsedCursor = decodeCursor(input.cursor);
    cursorFilter = {
      OR: [{ createdAt: { lt: new Date(parsedCursor.createdAt) } }, { createdAt: new Date(parsedCursor.createdAt), id: { lt: parsedCursor.id } }],
    };
  }

  const products = await prisma.product.findMany({
    where: {
      isActive: true,
      ...(input.search ? { name: { contains: input.search, mode: "insensitive" } } : {}),
      ...(input.sellerId ? { sellerId: input.sellerId } : {}),
      ...(input.unit ? { unit: input.unit } : {}),
      ...(typeof input.minPrice === "number" ? { priceInPaise: { gte: input.minPrice } } : {}),
      ...(typeof input.maxPrice === "number"
        ? {
            priceInPaise: {
              ...(typeof input.minPrice === "number" ? { gte: input.minPrice } : {}),
              lte: input.maxPrice,
            },
          }
        : {}),
      ...cursorFilter,
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: safeLimit + 1,
    include: { seller: { select: { businessName: true } } },
  });

  const hasMore = products.length > safeLimit;
  const page = hasMore ? products.slice(0, safeLimit) : products;
  const last = page.at(-1);

  return {
    products: page,
    hasMore,
    nextCursor: hasMore && last ? encodeCursor(last.id, last.createdAt) : null,
  };
}
