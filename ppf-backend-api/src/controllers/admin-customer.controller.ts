import type { Request, Response } from "express";
import { z } from "zod";
import { approvePendingCustomer, listPendingCustomers, rejectPendingCustomer } from "../services/admin-customer.service";

const rejectSchema = z.object({ reason: z.string().min(2).max(500).optional() });

function actorFromReq(req: Request) {
  return {
    userId: req.user?.sub as string,
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"],
  };
}

export async function getPendingCustomers(_req: Request, res: Response): Promise<Response> {
  const users = await listPendingCustomers();
  return res.status(200).json(users);
}

export async function approveCustomer(req: Request, res: Response): Promise<Response> {
  const customerId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const user = await approvePendingCustomer(customerId, actorFromReq(req));
  return res.status(200).json(user);
}

export async function rejectCustomer(req: Request, res: Response): Promise<Response> {
  const customerId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const payload = rejectSchema.parse(req.body);
  const user = await rejectPendingCustomer(customerId, payload.reason, actorFromReq(req));
  return res.status(200).json(user);
}
