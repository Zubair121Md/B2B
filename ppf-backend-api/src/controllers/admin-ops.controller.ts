import type { Request, Response } from "express";
import {
  addRouteMarketSchema,
  createDriverSchema,
  createMarketSchema,
  createProductSchema,
  createRouteSchema,
  createSellerSchema,
  updateDriverSchema,
  updateMarketSchema,
  updateProductSchema,
  updateRouteSchema,
  updateSellerSchema,
} from "../validators/admin-ops.validator";
import {
  addRouteMarketAdmin,
  createDriverAdmin,
  createMarketAdmin,
  createProductAdmin,
  createRouteAdmin,
  createSeller,
  listDriversAdmin,
  listMarketsAdmin,
  listProductsAdmin,
  listRoutesAdmin,
  listSellers,
  removeRouteMarketAdmin,
  updateDriverAdmin,
  updateMarketAdmin,
  updateProductAdmin,
  updateRouteAdmin,
  updateSeller,
} from "../services/admin-ops.service";

function actorFromReq(req: Request) {
  return {
    userId: req.user?.sub as string,
    ipAddress: req.ip,
    userAgent: req.headers["user-agent"],
  };
}

export async function getAdminSellers(_req: Request, res: Response): Promise<Response> {
  return res.status(200).json(await listSellers());
}

export async function postAdminSellers(req: Request, res: Response): Promise<Response> {
  const payload = createSellerSchema.parse(req.body);
  return res.status(201).json(await createSeller(payload, actorFromReq(req)));
}

export async function patchAdminSeller(req: Request, res: Response): Promise<Response> {
  const sellerId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const payload = updateSellerSchema.parse(req.body);
  return res.status(200).json(await updateSeller(sellerId, payload, actorFromReq(req)));
}

export async function patchAdminSellerVerify(req: Request, res: Response): Promise<Response> {
  const sellerId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  return res.status(200).json(await updateSeller(sellerId, { isVerified: true }, actorFromReq(req)));
}

export async function getAdminProducts(_req: Request, res: Response): Promise<Response> {
  return res.status(200).json(await listProductsAdmin());
}

export async function postAdminProducts(req: Request, res: Response): Promise<Response> {
  const payload = createProductSchema.parse(req.body);
  return res.status(201).json(await createProductAdmin(payload, actorFromReq(req)));
}

export async function patchAdminProduct(req: Request, res: Response): Promise<Response> {
  const productId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const payload = updateProductSchema.parse(req.body);
  return res.status(200).json(await updateProductAdmin(productId, payload, actorFromReq(req)));
}

export async function getAdminMarkets(_req: Request, res: Response): Promise<Response> {
  return res.status(200).json(await listMarketsAdmin());
}

export async function postAdminMarkets(req: Request, res: Response): Promise<Response> {
  const payload = createMarketSchema.parse(req.body);
  return res.status(201).json(await createMarketAdmin(payload, actorFromReq(req)));
}

export async function patchAdminMarket(req: Request, res: Response): Promise<Response> {
  const marketId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const payload = updateMarketSchema.parse(req.body);
  return res.status(200).json(await updateMarketAdmin(marketId, payload, actorFromReq(req)));
}

export async function getAdminDrivers(_req: Request, res: Response): Promise<Response> {
  return res.status(200).json(await listDriversAdmin());
}

export async function postAdminDrivers(req: Request, res: Response): Promise<Response> {
  const payload = createDriverSchema.parse(req.body);
  return res.status(201).json(await createDriverAdmin(payload, actorFromReq(req)));
}

export async function patchAdminDriver(req: Request, res: Response): Promise<Response> {
  const driverId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const payload = updateDriverSchema.parse(req.body);
  return res.status(200).json(await updateDriverAdmin(driverId, payload, actorFromReq(req)));
}

export async function getAdminRoutes(_req: Request, res: Response): Promise<Response> {
  return res.status(200).json(await listRoutesAdmin());
}

export async function postAdminRoutes(req: Request, res: Response): Promise<Response> {
  const payload = createRouteSchema.parse(req.body);
  return res.status(201).json(await createRouteAdmin(payload, actorFromReq(req)));
}

export async function patchAdminRoute(req: Request, res: Response): Promise<Response> {
  const routeId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const payload = updateRouteSchema.parse(req.body);
  return res.status(200).json(await updateRouteAdmin(routeId, payload, actorFromReq(req)));
}

export async function postAdminRouteMarket(req: Request, res: Response): Promise<Response> {
  const routeId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const payload = addRouteMarketSchema.parse(req.body);
  return res.status(201).json(await addRouteMarketAdmin(routeId, payload, actorFromReq(req)));
}

export async function deleteAdminRouteMarket(req: Request, res: Response): Promise<Response> {
  const routeId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const marketId = Array.isArray(req.params.marketId) ? req.params.marketId[0] : req.params.marketId;
  return res.status(200).json(await removeRouteMarketAdmin(routeId, marketId, actorFromReq(req)));
}
