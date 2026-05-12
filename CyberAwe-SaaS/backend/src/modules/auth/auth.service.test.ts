import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Role } from "@prisma/client";
import { getDefaultRoute, loginSchema } from "./auth.service.js";

describe("loginSchema", () => {
  it("accepts seeded credentials shape", () => {
    const parsed = loginSchema.parse({
      tenantSlug: "ump",
      email: "admin@ump.example.edu",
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
    assert.equal(getDefaultRoute([Role.PLATFORM_OWNER]), "/platform");
  });

  it("routes tenant operators to admin", () => {
    assert.equal(getDefaultRoute([Role.CONTENT_AUTHOR]), "/admin");
  });

  it("routes learners to the user app", () => {
    assert.equal(getDefaultRoute([Role.LEARNER]), "/app");
  });
});
