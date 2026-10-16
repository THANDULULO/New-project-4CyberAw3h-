import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isTenantFrozen } from "./auth.js";

describe("isTenantFrozen", () => {
  it("is never frozen while ACTIVE or TRIAL", () => {
    assert.equal(isTenantFrozen({ subscriptionStatus: "ACTIVE", gracePeriodEndsAt: null }), false);
    assert.equal(isTenantFrozen({ subscriptionStatus: "TRIAL", gracePeriodEndsAt: null }), false);
  });

  it("is always frozen once EXPIRED or CANCELLED, regardless of any grace period field", () => {
    assert.equal(isTenantFrozen({ subscriptionStatus: "EXPIRED", gracePeriodEndsAt: null }), true);
    assert.equal(isTenantFrozen({ subscriptionStatus: "CANCELLED", gracePeriodEndsAt: null }), true);
  });

  it("PAST_DUE with no grace period set yet is not frozen — a payment failure alone never locks anyone out", () => {
    assert.equal(isTenantFrozen({ subscriptionStatus: "PAST_DUE", gracePeriodEndsAt: null }), false);
  });

  it("PAST_DUE stays unfrozen until the grace period actually passes", () => {
    const now = new Date("2026-06-01T00:00:00.000Z");
    const gracePeriodEndsAt = new Date("2026-06-08T00:00:00.000Z"); // 7 days out
    assert.equal(isTenantFrozen({ subscriptionStatus: "PAST_DUE", gracePeriodEndsAt }, now), false);
  });

  it("PAST_DUE freezes the instant the grace period passes", () => {
    const gracePeriodEndsAt = new Date("2026-06-08T00:00:00.000Z");
    const justBefore = new Date("2026-06-07T23:59:59.999Z");
    const justAfter = new Date("2026-06-08T00:00:00.001Z");
    assert.equal(isTenantFrozen({ subscriptionStatus: "PAST_DUE", gracePeriodEndsAt }, justBefore), false);
    assert.equal(isTenantFrozen({ subscriptionStatus: "PAST_DUE", gracePeriodEndsAt }, justAfter), true);
  });
});
