import { Router } from "express";
import { prisma } from "../prisma/client";

export const healthRouter = Router();

healthRouter.get("/", (_req, res) => {
  res.status(200).json({ status: "ok", timestamp: new Date().toISOString() });
});

healthRouter.get("/db", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return res.status(200).json({ status: "ok", dbPing: true });
  } catch {
    return res.status(503).json({ status: "degraded", dbPing: false });
  }
});
