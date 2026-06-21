import { Router } from "express";
import { UserRole } from "@prisma/client";
import { getMarkets } from "../controllers/market.controller";
import { authMiddleware, requireRole } from "../middleware/auth";

export const marketRouter = Router();

marketRouter.get(
  "/",
  authMiddleware,
  requireRole([UserRole.B2B_BUYER, UserRole.ADMIN, UserRole.SUPER_ADMIN]),
  getMarkets,
);
