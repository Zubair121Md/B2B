import type { Request, Response } from "express";
import { adminListOrdersQuerySchema, adminUpdateOrderStatusSchema, assignDriverSchema } from "../validators/admin-order.validator";
import { adminAssignDriver, adminGeneratePaymentLink, adminGetOrderById, adminListOrders, adminListShipments, adminUpdateOrderStatus, adminUpdateShipmentStatus } from "../services/admin-order.service";
import { adminListShipmentsQuerySchema, updateShipmentStatusSchema } from "../validators/admin-shipment.validator";

function actorFromReq(req: Request) {
  return {
    userId: req.user?.sub as string,
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"],
  };
}

export async function getAdminOrders(req: Request, res: Response): Promise<Response> {
  const query = adminListOrdersQuerySchema.parse(req.query);
  const orders = await adminListOrders(query);
  return res.status(200).json({ orders });
}

export async function getAdminOrderById(req: Request, res: Response): Promise<Response> {
  const orderId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const order = await adminGetOrderById(orderId);
  return res.status(200).json(order);
}

export async function patchAdminOrderStatus(req: Request, res: Response): Promise<Response> {
  const body = adminUpdateOrderStatusSchema.parse(req.body);
  const orderId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const updated = await adminUpdateOrderStatus(orderId, body.status, body.reason, actorFromReq(req));
  return res.status(200).json(updated);
}

export async function postAssignDriver(req: Request, res: Response): Promise<Response> {
  const body = assignDriverSchema.parse(req.body);
  const orderId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const shipment = await adminAssignDriver(orderId, body.driverId, body.routeId, actorFromReq(req));
  return res.status(200).json(shipment);
}

export async function postGeneratePaymentLink(req: Request, res: Response): Promise<Response> {
  const orderId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const result = await adminGeneratePaymentLink(orderId, actorFromReq(req));
  return res.status(200).json(result);
}

export async function getAdminShipments(req: Request, res: Response): Promise<Response> {
  const query = adminListShipmentsQuerySchema.parse(req.query);
  const shipments = await adminListShipments(query);
  return res.status(200).json({ shipments });
}

export async function patchShipmentStatus(req: Request, res: Response): Promise<Response> {
  const shipmentId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const payload = updateShipmentStatusSchema.parse(req.body);
  const updated = await adminUpdateShipmentStatus(shipmentId, payload, actorFromReq(req));
  return res.status(200).json(updated);
}
