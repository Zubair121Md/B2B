import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import pinoHttp from "pino-http";
import { env } from "./config/env";
import { logger } from "./config/logger";
import { errorHandler } from "./middleware/errorHandler";
import { authRouter } from "./routes/auth.routes";
import { adminRouter } from "./routes/admin.routes";
import { healthRouter } from "./routes/health.routes";
import { marketRouter } from "./routes/market.routes";
import { orderRouter } from "./routes/order.routes";
import { productRouter } from "./routes/product.routes";
import { webhookRouter } from "./routes/webhook.routes";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.use(helmet());
  app.use(
    cors({
      origin: [env.FRONTEND_CUSTOMER_URL, env.FRONTEND_ADMIN_URL],
      credentials: true,
    }),
  );
  app.use(pinoHttp({ logger }));
  app.use(cookieParser());
  app.use("/webhooks/razorpay", express.raw({ type: "application/json", limit: "1mb" }));
  app.use(express.json({ limit: "1mb" }));

  app.use("/health", healthRouter);
  app.use("/auth", authRouter);
  app.use("/products", productRouter);
  app.use("/markets", marketRouter);
  app.use("/orders", orderRouter);
  app.use("/admin", adminRouter);
  app.use("/webhooks", webhookRouter);

  app.use(errorHandler);
  return app;
}
