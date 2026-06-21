import type { Request, Response } from "express";
import { listProductsQuerySchema } from "../validators/product.validator";
import { listProducts } from "../services/product.service";

export async function getProducts(req: Request, res: Response): Promise<Response> {
  const query = listProductsQuerySchema.parse(req.query);
  const result = await listProducts(query);
  return res.status(200).json(result);
}
