import { ShipmentStatus } from "@prisma/client";
import { z } from "zod";

export const adminListShipmentsQuerySchema = z.object({
  status: z.nativeEnum(ShipmentStatus).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const updateShipmentStatusSchema = z.object({
  status: z.nativeEnum(ShipmentStatus),
  proofImageUrl: z.string().url().optional(),
  notes: z.string().max(500).optional(),
});
