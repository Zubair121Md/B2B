import { z } from "zod";

export const createSellerSchema = z.object({
  email: z.string().email().toLowerCase().trim(),
  password: z.string().min(8).max(200),
  companyName: z.string().min(2).max(200).trim(),
  phone: z.string().regex(/^\+?[0-9]{10,15}$/).optional(),
  businessName: z.string().min(2).max(200).trim(),
  gstNumber: z.string().max(30).optional(),
});

export const updateSellerSchema = z.object({
  businessName: z.string().min(2).max(200).trim().optional(),
  gstNumber: z.string().max(30).optional(),
  isVerified: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export const createProductSchema = z.object({
  sellerId: z.string().uuid(),
  name: z.string().min(2).max(200),
  description: z.string().max(2000).optional(),
  priceInPaise: z.number().int().min(1),
  unit: z.string().min(1).max(30),
  sku: z.string().min(1).max(100),
  stock: z.number().int().min(0),
  imageUrl: z.string().url().optional(),
});

export const updateProductSchema = z.object({
  name: z.string().min(2).max(200).optional(),
  description: z.string().max(2000).optional(),
  priceInPaise: z.number().int().min(1).optional(),
  unit: z.string().min(1).max(30).optional(),
  stock: z.number().int().min(0).optional(),
  imageUrl: z.string().url().optional(),
  isActive: z.boolean().optional(),
});

export const createMarketSchema = z.object({
  name: z.string().min(2).max(200),
  address: z.string().min(2).max(500),
  city: z.string().min(2).max(120),
  lat: z.number().optional(),
  lng: z.number().optional(),
  managerId: z.string().uuid().optional(),
});

export const updateMarketSchema = createMarketSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const createDriverSchema = z.object({
  userId: z.string().uuid(),
  licenseNumber: z.string().max(100).optional(),
  vehicleNumber: z.string().max(50).optional(),
  currentRouteId: z.string().uuid().optional(),
});

export const updateDriverSchema = z.object({
  licenseNumber: z.string().max(100).optional(),
  vehicleNumber: z.string().max(50).optional(),
  currentRouteId: z.string().uuid().optional(),
  isAvailable: z.boolean().optional(),
});

export const createRouteSchema = z.object({
  name: z.string().min(2).max(200),
});

export const updateRouteSchema = z.object({
  name: z.string().min(2).max(200).optional(),
  isActive: z.boolean().optional(),
});

export const addRouteMarketSchema = z.object({
  marketId: z.string().uuid(),
  sequence: z.number().int().min(1),
});
