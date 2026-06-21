import type { Request, Response } from "express";
import { createOrderSchema, listOrdersQuerySchema } from "../validators/order.validator";
import { createOrderForBuyer, getBuyerOrderById, getBuyerOrderStatus, getRazorpayPublicKey, listBuyerOrders } from "../services/order.service";

export async function createOrder(req: Request, res: Response): Promise<Response> {
  const payload = createOrderSchema.parse(req.body);
  const buyerId = req.user?.sub as string;
  const result = await createOrderForBuyer({ ...payload, buyerId });

  if (result.isDuplicate) {
    return res.status(200).json({
      orderId: result.order.id,
      amountInPaise: result.order.totalInPaise,
      status: result.order.status,
      duplicate: true,
    });
  }

  return res.status(201).json({
    orderId: result.order.id,
    amountInPaise: result.order.totalInPaise,
    currency: "INR",
    razorpayOrderId: result.order.razorpayOrderId,
    razorpayKeyId: getRazorpayPublicKey(),
  });
}

export async function getOrders(req: Request, res: Response): Promise<Response> {
  const buyerId = req.user?.sub as string;
  const query = listOrdersQuerySchema.parse(req.query);
  const result = await listBuyerOrders({ buyerId, ...query, cursor: req.query.cursor as string | undefined });
  return res.status(200).json(result);
}

export async function getOrderById(req: Request, res: Response): Promise<Response> {
  const buyerId = req.user?.sub as string;
  const orderId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const result = await getBuyerOrderById(buyerId, orderId);
  return res.status(200).json(result);
}

export async function getOrderStatus(req: Request, res: Response): Promise<Response> {
  const buyerId = req.user?.sub as string;
  const orderId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const result = await getBuyerOrderStatus(buyerId, orderId);
  return res.status(200).json(result);
}
