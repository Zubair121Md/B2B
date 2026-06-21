import { Router } from "express";
import { UserRole } from "@prisma/client";
import { getProducts } from "../controllers/product.controller";
import { authMiddleware, requireRole } from "../middleware/auth";

export const productRouter = Router();

productRouter.get("/", authMiddleware, requireRole([UserRole.B2B_BUYER, UserRole.ADMIN, UserRole.SUPER_ADMIN]), getProducts);
