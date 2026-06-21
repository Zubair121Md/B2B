import { Router } from "express";
import { UserRole } from "@prisma/client";
import { authMiddleware, requireRole } from "../middleware/auth";
import { getAdminOrderById, getAdminOrders, getAdminShipments, patchAdminOrderStatus, patchShipmentStatus, postAssignDriver, postGeneratePaymentLink } from "../controllers/admin-order.controller";
import { getConsolidationReport, getCustomerReport, getDriverPerformanceReport, getMarketSalesReport, getOrderVsSaleReport, getProductSalesReport } from "../controllers/admin-report.controller";
import { approveCustomer, getPendingCustomers, rejectCustomer } from "../controllers/admin-customer.controller";
import {
  deleteAdminRouteMarket,
  getAdminDrivers,
  getAdminMarkets,
  getAdminProducts,
  getAdminRoutes,
  getAdminSellers,
  patchAdminDriver,
  patchAdminMarket,
  patchAdminProduct,
  patchAdminRoute,
  patchAdminSeller,
  patchAdminSellerVerify,
  postAdminDrivers,
  postAdminMarkets,
  postAdminProducts,
  postAdminRouteMarket,
  postAdminRoutes,
  postAdminSellers,
} from "../controllers/admin-ops.controller";

export const adminRouter = Router();

adminRouter.use(authMiddleware, requireRole([UserRole.ADMIN, UserRole.SUPER_ADMIN]));

adminRouter.get("/orders", getAdminOrders);
adminRouter.get("/orders/:id", getAdminOrderById);
adminRouter.patch("/orders/:id/status", patchAdminOrderStatus);
adminRouter.post("/orders/:id/assign-driver", postAssignDriver);
adminRouter.post("/orders/:id/generate-payment-link", postGeneratePaymentLink);

adminRouter.get("/shipments", getAdminShipments);
adminRouter.patch("/shipments/:id/status", patchShipmentStatus);

adminRouter.get("/reports/consolidation", getConsolidationReport);
adminRouter.get("/reports/product-sales", getProductSalesReport);
adminRouter.get("/reports/customer", getCustomerReport);
adminRouter.get("/reports/market-sales", getMarketSalesReport);
adminRouter.get("/reports/driver-performance", getDriverPerformanceReport);
adminRouter.get("/reports/order-vs-sale", getOrderVsSaleReport);

adminRouter.get("/pending-customers", getPendingCustomers);
adminRouter.patch("/pending-customers/:id/approve", approveCustomer);
adminRouter.patch("/pending-customers/:id/reject", rejectCustomer);

adminRouter.get("/sellers", getAdminSellers);
adminRouter.post("/sellers", postAdminSellers);
adminRouter.patch("/sellers/:id", patchAdminSeller);
adminRouter.patch("/sellers/:id/verify", patchAdminSellerVerify);

adminRouter.get("/products", getAdminProducts);
adminRouter.post("/products", postAdminProducts);
adminRouter.patch("/products/:id", patchAdminProduct);

adminRouter.get("/markets", getAdminMarkets);
adminRouter.post("/markets", postAdminMarkets);
adminRouter.patch("/markets/:id", patchAdminMarket);

adminRouter.get("/drivers", getAdminDrivers);
adminRouter.post("/drivers", postAdminDrivers);
adminRouter.patch("/drivers/:id", patchAdminDriver);

adminRouter.get("/routes", getAdminRoutes);
adminRouter.post("/routes", postAdminRoutes);
adminRouter.patch("/routes/:id", patchAdminRoute);
adminRouter.post("/routes/:id/markets", postAdminRouteMarket);
adminRouter.delete("/routes/:id/markets/:marketId", deleteAdminRouteMarket);
