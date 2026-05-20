import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createEnv } from "./env.js";

const validProductionEnv = {
  NODE_ENV: "production",
  API_PORT: "4000",
  DATABASE_URL: "postgresql://cyberawe:cyberawe@localhost:5432/cyberawe",
  FRONTEND_URL: "https://app.cyberaw3h.example",
  JWT_SECRET: "production-secret-with-at-least-32-characters",
  AUTH_THROTTLE_STORE: "redis",
  REDIS_URL: "redis://localhost:6379"
};

describe("createEnv", () => {
  it("keeps local development defaults available", () => {
    const env = createEnv({});

    assert.equal(env.nodeEnv, "development");
    assert.equal(env.authThrottleStore, "memory");
    assert.equal(env.frontendUrl, "http://localhost:5173");
  });

  it("accepts a production-safe configuration", () => {
    const env = createEnv(validProductionEnv);

    assert.equal(env.isProduction, true);
    assert.equal(env.authThrottleStore, "redis");
    assert.equal(env.aiProvider, "local-rules");
  });

  it("requires DATABASE_URL in production", () => {
    assert.throws(
      () => createEnv({ ...validProductionEnv, DATABASE_URL: "" }),
      /DATABASE_URL is required/
    );
  });

  it("requires HTTPS frontend origin in production", () => {
    assert.throws(
      () => createEnv({ ...validProductionEnv, FRONTEND_URL: "http://localhost:5173" }),
      /FRONTEND_URL must use HTTPS/
    );
  });

  it("requires a strong non-example JWT secret in production", () => {
    assert.throws(
      () => createEnv({ ...validProductionEnv, JWT_SECRET: "replace-with-a-long-random-secret" }),
      /JWT_SECRET must not use/
    );

    assert.throws(() => createEnv({ ...validProductionEnv, JWT_SECRET: "short-production-secret" }), /32 characters/);
  });

  it("requires Redis-backed auth throttling in production", () => {
    assert.throws(
      () => createEnv({ ...validProductionEnv, AUTH_THROTTLE_STORE: "memory" }),
      /AUTH_THROTTLE_STORE must be set to redis/
    );

    assert.throws(() => createEnv({ ...validProductionEnv, REDIS_URL: "" }), /REDIS_URL is required/);
  });

  it("requires a server-side API key when an external AI provider is enabled", () => {
    assert.throws(
      () => createEnv({ ...validProductionEnv, AI_PROVIDER: "external" }),
      /AI_PROVIDER_API_KEY is required/
    );

    assert.throws(
      () =>
        createEnv({
          ...validProductionEnv,
          AI_PROVIDER: "external",
          AI_PROVIDER_API_KEY: "replace-with-provider-api-key"
        }),
      /must not use the example value/
    );

    const env = createEnv({
      ...validProductionEnv,
      AI_PROVIDER: "external",
      AI_PROVIDER_API_KEY: "external-provider-secret-with-32-plus-characters"
    });

    assert.equal(env.aiProvider, "external");
    assert.equal(env.hasAiProviderApiKey, true);
  });
});
