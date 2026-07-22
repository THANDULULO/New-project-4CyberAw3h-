import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({ path: "../.env" });
dotenv.config();

const defaultJwtSecret = "development-secret-change-before-production";
const exampleJwtSecret = "replace-with-a-long-random-secret";
// Previously committed verbatim in .env.example -- rejected explicitly in case it was
// ever copied into a real .env. Rotate any production secret matching this value.
const leakedExampleJwtSecret =
  "77b98f3be8b9a61518d8fd719d93f647699a9290a831f91fa96477de5b2a94409e643cf4018aa2ccf97d739e7716ad4d56389e58585b9496e6c480d5055e1b54";
const exampleApiKey = "replace-with-provider-api-key";
const exampleSmtpPassword = "replace-with-gmail-app-password";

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
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  REQUEST_BODY_LIMIT: z.string().regex(/^\d+(b|kb|mb)$/i).default("100kb"),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
  AI_PROVIDER: z.enum(["local-rules", "external"]).default("local-rules"),
  AI_PROVIDER_API_KEY: z.preprocess(emptyStringToUndefined, z.string().optional()),
  ANTHROPIC_API_KEY: z.preprocess(emptyStringToUndefined, z.string().optional()),
  ALERT_WEBHOOK_URL: z.preprocess(emptyStringToUndefined, z.string().url().optional()),
  EMAIL_DELIVERY: z.enum(["disabled", "smtp"]).default("disabled"),
  SMTP_HOST: z.preprocess(emptyStringToUndefined, z.string().optional()),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_SECURE: z
    .preprocess(emptyStringToUndefined, z.enum(["true", "false"]).optional())
    .transform((value) => value === "true"),
  SMTP_USER: z.preprocess(emptyStringToUndefined, z.string().min(1).optional()),
  SMTP_PASSWORD: z.preprocess(emptyStringToUndefined, z.string().optional()),
  EMAIL_FROM: z.preprocess(emptyStringToUndefined, z.string().email().optional()),
  EMAIL_DEV_RECIPIENT_OVERRIDE: z.preprocess(emptyStringToUndefined, z.string().email().optional()),
  EMAIL_LOCAL_MAX_RECIPIENTS: z.coerce.number().int().min(0).max(25).default(3),
  MICROSOFT_REDIRECT_URI: z
    .preprocess(emptyStringToUndefined, z.string().url().optional())
    .transform((value) => value ?? "http://localhost:4000/api/auth/sso/microsoft/callback"),
  MICROSOFT_SSO_CLIENT_ID: z.preprocess(emptyStringToUndefined, z.string().optional()),
  MICROSOFT_SSO_CLIENT_SECRET: z.preprocess(emptyStringToUndefined, z.string().optional()),
  STRIPE_SECRET_KEY: z.preprocess(emptyStringToUndefined, z.string().optional()),
  STRIPE_PUBLISHABLE_KEY: z.preprocess(emptyStringToUndefined, z.string().optional()),
  STRIPE_WEBHOOK_SECRET: z.preprocess(emptyStringToUndefined, z.string().optional()),
  FIELD_ENCRYPTION_KEY: z
    .preprocess(emptyStringToUndefined, z.string().regex(/^[0-9a-f]{64}$/i).optional())
    .transform((val) => val ?? "0".repeat(64)),
  APPLICATIONINSIGHTS_CONNECTION_STRING: z.preprocess(emptyStringToUndefined, z.string().optional())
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
  } else if ([defaultJwtSecret, exampleJwtSecret, leakedExampleJwtSecret].includes(parsed.JWT_SECRET)) {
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

  if (parsed.AI_PROVIDER === "external") {
    if (!hasExplicitValue(raw, "AI_PROVIDER_API_KEY")) {
      issues.push("AI_PROVIDER_API_KEY is required when AI_PROVIDER=external.");
    } else if (parsed.AI_PROVIDER_API_KEY === exampleApiKey) {
      issues.push("AI_PROVIDER_API_KEY must not use the example value in production.");
    } else if ((parsed.AI_PROVIDER_API_KEY?.length ?? 0) < 32) {
      issues.push("AI_PROVIDER_API_KEY must be at least 32 characters in production.");
    }
  }

  if (parsed.EMAIL_DELIVERY === "smtp") {
    if (!hasExplicitValue(raw, "SMTP_HOST")) {
      issues.push("SMTP_HOST is required when EMAIL_DELIVERY=smtp.");
    }

    if (!hasExplicitValue(raw, "SMTP_USER")) {
      issues.push("SMTP_USER is required when EMAIL_DELIVERY=smtp.");
    }

    if (!hasExplicitValue(raw, "SMTP_PASSWORD")) {
      issues.push("SMTP_PASSWORD is required when EMAIL_DELIVERY=smtp.");
    } else if (parsed.SMTP_PASSWORD === exampleSmtpPassword) {
      issues.push("SMTP_PASSWORD must not use the example value when EMAIL_DELIVERY=smtp.");
    }

    if (!hasExplicitValue(raw, "EMAIL_FROM")) {
      issues.push("EMAIL_FROM is required when EMAIL_DELIVERY=smtp.");
    }
  }

  if (!hasExplicitValue(raw, "FIELD_ENCRYPTION_KEY")) {
    issues.push("FIELD_ENCRYPTION_KEY is required in production (64-char hex, 32 bytes).");
  }

  if (hasExplicitValue(raw, "MICROSOFT_REDIRECT_URI") && !parsed.MICROSOFT_REDIRECT_URI.startsWith("https://")) {
    issues.push("MICROSOFT_REDIRECT_URI must use HTTPS in production.");
  } else if (!hasExplicitValue(raw, "MICROSOFT_REDIRECT_URI")) {
    issues.push(
      "MICROSOFT_REDIRECT_URI is required in production so Microsoft Entra SSO does not redirect to localhost."
    );
  }

  if (hasExplicitValue(raw, "MICROSOFT_SSO_CLIENT_ID") !== hasExplicitValue(raw, "MICROSOFT_SSO_CLIENT_SECRET")) {
    issues.push("MICROSOFT_SSO_CLIENT_ID and MICROSOFT_SSO_CLIENT_SECRET must be set together, or not at all.");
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
    requestBodyLimit: parsed.REQUEST_BODY_LIMIT,
    trustProxyHops: parsed.TRUST_PROXY_HOPS,
    aiProvider: parsed.AI_PROVIDER,
    hasAiProviderApiKey: Boolean(parsed.AI_PROVIDER_API_KEY),
    anthropicApiKey: parsed.ANTHROPIC_API_KEY,
    alertWebhookUrl: parsed.ALERT_WEBHOOK_URL,
    emailDelivery: parsed.EMAIL_DELIVERY,
    smtpHost: parsed.SMTP_HOST,
    smtpPort: parsed.SMTP_PORT,
    smtpSecure: parsed.SMTP_SECURE,
    smtpUser: parsed.SMTP_USER,
    smtpPassword: parsed.SMTP_PASSWORD,
    emailFrom: parsed.EMAIL_FROM,
    emailDevRecipientOverride: parsed.EMAIL_DEV_RECIPIENT_OVERRIDE,
    emailLocalMaxRecipients: parsed.EMAIL_LOCAL_MAX_RECIPIENTS,
    microsoftSsoClientId: parsed.MICROSOFT_SSO_CLIENT_ID,
    microsoftSsoClientSecret: parsed.MICROSOFT_SSO_CLIENT_SECRET,
    hasMicrosoftSso: Boolean(parsed.MICROSOFT_SSO_CLIENT_ID && parsed.MICROSOFT_SSO_CLIENT_SECRET),
    stripeSecretKey: parsed.STRIPE_SECRET_KEY,
    stripePublishableKey: parsed.STRIPE_PUBLISHABLE_KEY,
    stripeWebhookSecret: parsed.STRIPE_WEBHOOK_SECRET,
    fieldEncryptionKey: parsed.FIELD_ENCRYPTION_KEY,
    appInsightsConnectionString: parsed.APPLICATIONINSIGHTS_CONNECTION_STRING,
    isProduction: parsed.NODE_ENV === "production"
  };
}

export const env = createEnv();
