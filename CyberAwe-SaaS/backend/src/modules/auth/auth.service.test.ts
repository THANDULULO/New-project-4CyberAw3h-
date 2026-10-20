import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Role } from "@prisma/client";
import {
  getDefaultRoute,
  hashRefreshToken,
  loginSchema,
  needsPrivacyAcceptance,
  PRIVACY_POLICY_VERSION
} from "./auth.service.js";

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

describe("needsPrivacyAcceptance", () => {
  it("asks users who have never accepted the notice", () => {
    assert.equal(needsPrivacyAcceptance(null), true);
    assert.equal(needsPrivacyAcceptance(undefined), true);
  });

  it("asks again when the accepted version is outdated", () => {
    assert.equal(needsPrivacyAcceptance("2000-01-01"), true);
  });

  it("does not ask users who accepted the current version", () => {
    assert.equal(needsPrivacyAcceptance(PRIVACY_POLICY_VERSION), false);
  });
});
