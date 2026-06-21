import type { Request, Response } from "express";
import { processRazorpayWebhook } from "../services/webhook.service";
import { AppError } from "../utils/errors";

export async function handleRazorpayWebhook(req: Request, res: Response): Promise<Response> {
  const signature = req.headers["x-razorpay-signature"];
  if (!signature || Array.isArray(signature)) {
    throw new AppError("Missing signature", 400);
  }

  const rawBody = req.body as Buffer;
  const result = await processRazorpayWebhook(rawBody, signature);
  return res.status(result.statusCode).json(result.body);
}
