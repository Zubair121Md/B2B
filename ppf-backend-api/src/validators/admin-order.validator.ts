import { z } from "zod";
import { OrderStatus } from "@prisma/client";

export const adminListOrdersQuerySchema = z.object({
  status: z.nativeEnum(OrderStatus).optional(),
  buyerId: z.uuid().optional(),
  sellerId: z.uuid().optional(),
  marketId: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const adminUpdateOrderStatusSchema = z.object({
  status: z.nativeEnum(OrderStatus),
  reason: z.string().max(500).optional(),
});

export const assignDriverSchema = z.object({
  driverId: z.uuid(),
  routeId: z.uuid().optional(),
});
