import { z } from "zod";

export const reportQuerySchema = z.object({
  dateFrom: z.string().datetime().optional(),
  dateTo: z.string().datetime().optional(),
  marketId: z.uuid().optional(),
  sellerId: z.uuid().optional(),
});
