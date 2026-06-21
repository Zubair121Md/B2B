import { Router } from "express";
import { UserRole } from "@prisma/client";
import { createOrder, getOrderById, getOrders, getOrderStatus } from "../controllers/order.controller";
import { authMiddleware, requireRole } from "../middleware/auth";

export const orderRouter = Router();

orderRouter.use(authMiddleware, requireRole([UserRole.B2B_BUYER]));
orderRouter.post("/create-order", createOrder);
orderRouter.get("/", getOrders);
orderRouter.get("/:id", getOrderById);
orderRouter.get("/:id/status", getOrderStatus);
