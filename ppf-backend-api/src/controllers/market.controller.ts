import type { Request, Response } from "express";
import { listActiveMarkets } from "../services/market.service";

export async function getMarkets(_req: Request, res: Response): Promise<Response> {
  const markets = await listActiveMarkets();
  return res.status(200).json({ markets });
}
