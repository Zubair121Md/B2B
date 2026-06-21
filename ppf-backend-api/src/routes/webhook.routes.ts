import { Router } from "express";
import { handleRazorpayWebhook } from "../controllers/webhook.controller";
import { webhookLimiter } from "../middleware/rateLimit";

export const webhookRouter = Router();

webhookRouter.post("/razorpay", webhookLimiter, handleRazorpayWebhook);
