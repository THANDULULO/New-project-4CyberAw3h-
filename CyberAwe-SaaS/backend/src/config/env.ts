import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const defaultJwtSecret = "development-secret-change-before-production";
const exampleJwtSecret = "replace-with-a-long-random-secret";

function emptyStringToUndefined(value: unknown) {
  return typeof value === "string" && value.trim().length === 0 ? undefined : value;
}

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  API_PORT: z.coerce.number().default(4000),
  FRONTEND_URL: z.string().url().default("http://localhost:5173"),
  DATABASE_URL: z.preprocess(emptyStringToUndefined, z.string().optional()),
  REDIS_URL: z
    .preprocess(emptyStringToUndefined, z.string().url().optional())
    .transform((value) => value ?? "redis://localhost:6379"),
  AUTH_THROTTLE_STORE: z.enum(["memory", "redis"]).default("memory"),
  JWT_SECRET: z.string().min(16).default(defaultJwtSecret),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(300).max(3600).default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30)
});

type ParsedEnv = z.infer<typeof envSchema>;

function hasExplicitValue(raw: NodeJS.ProcessEnv, key: keyof ParsedEnv) {
  return typeof raw[key] === "string" && raw[key]?.trim().length > 0;
}

function validateProductionConfig(parsed: ParsedEnv, raw: NodeJS.ProcessEnv) {
  if (parsed.NODE_ENV !== "production") {
    return;
  }

  const issues: string[] = [];

  if (!hasExplicitValue(raw, "DATABASE_URL")) {
    issues.push("DATABASE_URL is required in production.");
  }

  if (!hasExplicitValue(raw, "FRONTEND_URL")) {
    issues.push("FRONTEND_URL is required in production.");
  } else if (!parsed.FRONTEND_URL.startsWith("https://")) {
    issues.push("FRONTEND_URL must use HTTPS in production.");
  }

  if (!hasExplicitValue(raw, "JWT_SECRET")) {
    issues.push("JWT_SECRET is required in production.");
  } else if ([defaultJwtSecret, exampleJwtSecret].includes(parsed.JWT_SECRET)) {
    issues.push("JWT_SECRET must not use the development or example value in production.");
  } else if (parsed.JWT_SECRET.length < 32) {
    issues.push("JWT_SECRET must be at least 32 characters in production.");
  }

  if (parsed.AUTH_THROTTLE_STORE !== "redis") {
    issues.push("AUTH_THROTTLE_STORE must be set to redis in production.");
  }

  if (!hasExplicitValue(raw, "REDIS_URL")) {
    issues.push("REDIS_URL is required when production auth throttling uses Redis.");
  }

  if (issues.length > 0) {
    throw new Error(`Production configuration invalid:\n- ${issues.join("\n- ")}`);
  }
}

export function createEnv(raw: NodeJS.ProcessEnv = process.env) {
  const parsed = envSchema.parse(raw);
  validateProductionConfig(parsed, raw);

  return {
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
}

export const env = createEnv();
