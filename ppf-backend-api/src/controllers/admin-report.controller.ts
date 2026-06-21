import type { Request, Response } from "express";
import { consolidationReport, customerReport, driverPerformanceReport, marketSalesReport, orderVsSaleReport, productSalesReport } from "../services/admin-report.service";
import { reportQuerySchema } from "../validators/admin-report.validator";

export async function getConsolidationReport(req: Request, res: Response): Promise<Response> {
  const filters = reportQuerySchema.parse(req.query);
  const report = await consolidationReport(filters);
  return res.status(200).json(report);
}

export async function getProductSalesReport(req: Request, res: Response): Promise<Response> {
  const filters = reportQuerySchema.parse(req.query);
  const report = await productSalesReport(filters);
  return res.status(200).json(report);
}

export async function getCustomerReport(req: Request, res: Response): Promise<Response> {
  const filters = reportQuerySchema.parse(req.query);
  const report = await customerReport(filters);
  return res.status(200).json(report);
}

export async function getMarketSalesReport(req: Request, res: Response): Promise<Response> {
  const filters = reportQuerySchema.parse(req.query);
  const report = await marketSalesReport(filters);
  return res.status(200).json(report);
}

export async function getDriverPerformanceReport(req: Request, res: Response): Promise<Response> {
  const filters = reportQuerySchema.parse(req.query);
  const report = await driverPerformanceReport(filters);
  return res.status(200).json(report);
}

export async function getOrderVsSaleReport(req: Request, res: Response): Promise<Response> {
  const filters = reportQuerySchema.parse(req.query);
  const report = await orderVsSaleReport(filters);
  return res.status(200).json(report);
}
