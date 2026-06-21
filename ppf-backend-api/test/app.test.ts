import request from "supertest";
import { beforeAll, describe, expect, it } from "vitest";

let app: ReturnType<typeof import("../src/app")["createApp"]>;

beforeAll(async () => {
  process.env.NODE_ENV = "test";
  process.env.PORT = "4000";
  process.env.DATABASE_URL = "postgresql://postgres:postgres@localhost:5432/postgres";
  process.env.DIRECT_URL = "postgresql://postgres:postgres@localhost:5432/postgres";
  process.env.JWT_ACCESS_SECRET = "test_access_secret_value_long_enough_123456";
  process.env.JWT_REFRESH_SECRET = "test_refresh_secret_value_long_enough_123456";
  process.env.FRONTEND_CUSTOMER_URL = "http://localhost:3000";
  process.env.FRONTEND_ADMIN_URL = "http://localhost:3001";

  const module = await import("../src/app");
  app = module.createApp();
});

describe("API smoke tests", () => {
  it("returns healthy status", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(typeof res.body.timestamp).toBe("string");
  });

  it("protects buyer order routes", async () => {
    const res = await request(app).get("/orders");
    expect(res.status).toBe(401);
  });
});
