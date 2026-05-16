import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  API_PORT: z.coerce.number().default(4000),
  FRONTEND_URL: z.string().url().default("http://localhost:5173"),
  DATABASE_URL: z.string().min(1).optional(),
  REDIS_URL: z.string().url().default("redis://localhost:6379"),
  AUTH_THROTTLE_STORE: z.enum(["memory", "redis"]).default("memory"),
  JWT_SECRET: z.string().min(16).default("development-secret-change-before-production"),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(300).max(3600).default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30)
});

const parsed = envSchema.parse(process.env);
const defaultJwtSecret = "development-secret-change-before-production";

if (parsed.NODE_ENV === "production" && parsed.JWT_SECRET === defaultJwtSecret) {
  throw new Error("JWT_SECRET must be set to a strong non-default value in production.");
}

export const env = {
  nodeEnv: parsed.NODE_ENV,
  apiPort: parsed.API_PORT,
  frontendUrl: parsed.FRONTEND_URL,
  databaseUrl: parsed.DATABASE_URL,
  redisUrl: parsed.REDIS_URL,
  authThrottleStore: parsed.AUTH_THROTTLE_STORE,
  jwtSecret: parsed.JWT_SECRET,
  accessTokenTtlSeconds: parsed.ACCESS_TOKEN_TTL_SECONDS,
  refreshTokenTtlDays: parsed.REFRESH_TOKEN_TTL_DAYS,
  isProduction: parsed.NODE_ENV === "production"
};
