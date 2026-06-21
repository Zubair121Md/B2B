import { z } from "zod";

export const listProductsQuerySchema = z.object({
  search: z.string().trim().min(1).optional(),
  sellerId: z.uuid().optional(),
  unit: z.string().trim().min(1).optional(),
  minPrice: z.coerce.number().int().min(0).optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});
