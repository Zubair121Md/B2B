import { z } from "zod";

export const createOrderSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.uuid("Invalid product ID"),
        quantity: z.number().int().positive().max(10000),
      }),
    )
    .min(1)
    .max(100),
  idempotencyKey: z.uuid("Idempotency key must be UUID"),
  deliveryMarketId: z.uuid().optional(),
  notes: z.string().max(500).optional(),
});

export const listOrdersQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).optional(),
  status: z.string().optional(),
});
