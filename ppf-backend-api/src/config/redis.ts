import Redis from "ioredis";
import { env } from "./env";
import { logger } from "./logger";

export const redis = env.REDIS_URL
  ? new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: 3,
      enableReadyCheck: true,
      lazyConnect: true,
      retryStrategy(times) {
        if (times > 3) {
          logger.error("Redis retry limit reached");
          return null;
        }
        return Math.min(times * 200, 2000);
      },
    })
  : null;

if (redis) {
  redis.on("connect", () => logger.info("Redis connected"));
  redis.on("error", (err) => logger.error({ err: err.message }, "Redis error"));
}

export async function redisGet(key: string): Promise<string | null> {
  if (!redis) return null;
  try {
    return await redis.get(key);
  } catch {
    logger.warn({ key }, "Redis get failed, continuing without cache");
    return null;
  }
}

export async function redisSet(key: string, value: string, ttlSeconds?: number): Promise<void> {
  if (!redis) return;
  try {
    if (ttlSeconds) {
      await redis.setex(key, ttlSeconds, value);
      return;
    }
    await redis.set(key, value);
  } catch {
    logger.warn({ key }, "Redis set failed, continuing without cache");
  }
}
