import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Role } from "@prisma/client";
import { getDefaultRoute, hashRefreshToken, loginSchema } from "./auth.service.js";

describe("loginSchema", () => {
  it("accepts seeded credentials shape", () => {
    const parsed = loginSchema.parse({
      tenantSlug: "ump",
      email: "admin@ump.ac.za",
      password: "CyberAw3hAdmin!2026"
    });

    assert.equal(parsed.tenantSlug, "ump");
  });

  it("rejects malformed login payloads", () => {
    assert.throws(() =>
      loginSchema.parse({
        tenantSlug: "u",
        email: "not-an-email",
        password: "short"
      })
    );
  });
});

describe("getDefaultRoute", () => {
  it("routes platform owners to the platform console", () => {
    assert.equal(getDefaultRoute([Role.PLATFORM_OWNER]), "/platform/analytics");
  });

  it("routes tenant operators to admin", () => {
    assert.equal(getDefaultRoute([Role.CONTENT_AUTHOR]), "/admin/analytics");
  });

  it("routes learners to the user app", () => {
    assert.equal(getDefaultRoute([Role.LEARNER]), "/app/dashboard");
  });

  it("routes learners without a completed baseline to the baseline check", () => {
    assert.equal(getDefaultRoute([Role.LEARNER], false), "/app/baseline");
  });
});

describe("hashRefreshToken", () => {
  it("stores a deterministic hash instead of the token value", () => {
    const token = "refresh-token-value";
    const hash = hashRefreshToken(token);

    assert.equal(hash.length, 64);
    assert.notEqual(hash, token);
    assert.equal(hashRefreshToken(token), hash);
  });
});
