import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BillingInterval, SubscriptionStatus } from "@prisma/client";
import {
  computeGracePeriodEndsAt,
  estimateRenewalMs,
  getAnnualAmountCents,
  mapStripeSubscriptionStatus
} from "./billing.service.js";

describe("mapStripeSubscriptionStatus", () => {
  it("maps the statuses our own enum actually distinguishes", () => {
    assert.equal(mapStripeSubscriptionStatus("active"), SubscriptionStatus.ACTIVE);
    assert.equal(mapStripeSubscriptionStatus("trialing"), SubscriptionStatus.TRIAL);
    assert.equal(mapStripeSubscriptionStatus("past_due"), SubscriptionStatus.PAST_DUE);
    assert.equal(mapStripeSubscriptionStatus("canceled"), SubscriptionStatus.CANCELLED);
  });

  it("never misreports a trialing Stripe subscription as EXPIRED", () => {
    // The bug this replaced: any non-"active" status, including a normal
    // Stripe trial, collapsed straight to EXPIRED.
    assert.notEqual(mapStripeSubscriptionStatus("trialing"), SubscriptionStatus.EXPIRED);
  });

  it("treats a subscription Stripe has given up retrying as EXPIRED, not stuck in PAST_DUE forever", () => {
    assert.equal(mapStripeSubscriptionStatus("unpaid"), SubscriptionStatus.EXPIRED);
    assert.equal(mapStripeSubscriptionStatus("incomplete_expired"), SubscriptionStatus.EXPIRED);
  });
});

describe("computeGracePeriodEndsAt", () => {
  const now = new Date("2026-06-01T00:00:00.000Z");

  it("starts a fresh 7-day grace period the first time a tenant enters PAST_DUE", () => {
    const result = computeGracePeriodEndsAt(SubscriptionStatus.ACTIVE, SubscriptionStatus.PAST_DUE, null, now);
    assert.equal(result?.toISOString(), "2026-06-08T00:00:00.000Z");
  });

  it("does NOT restart the clock on a repeat past_due webhook for a tenant already PAST_DUE", () => {
    // This is the exact bug a naive implementation would have: Stripe
    // re-fires this event on every failed retry, and if each one reset the
    // grace period, a tenant could stay PAST_DUE indefinitely without ever
    // actually freezing.
    const alreadySet = new Date("2026-06-03T00:00:00.000Z");
    const result = computeGracePeriodEndsAt(SubscriptionStatus.PAST_DUE, SubscriptionStatus.PAST_DUE, alreadySet, now);
    assert.equal(result, alreadySet);
  });

  it("clears the grace period once the subscription is active again", () => {
    const stillSet = new Date("2026-06-03T00:00:00.000Z");
    const result = computeGracePeriodEndsAt(SubscriptionStatus.PAST_DUE, SubscriptionStatus.ACTIVE, stillSet, now);
    assert.equal(result, null);
  });

  it("stays null for a status that was never PAST_DUE", () => {
    const result = computeGracePeriodEndsAt(SubscriptionStatus.ACTIVE, SubscriptionStatus.ACTIVE, null, now);
    assert.equal(result, null);
  });
});

describe("getAnnualAmountCents", () => {
  it("charges 10 months' worth for a year (2 months free)", () => {
    assert.equal(getAnnualAmountCents(120000), 1200000);
    assert.equal(getAnnualAmountCents(450000), 4500000);
  });
});

describe("estimateRenewalMs", () => {
  it("estimates 30 days for a monthly subscription", () => {
    assert.equal(estimateRenewalMs(BillingInterval.MONTHLY), 30 * 24 * 60 * 60 * 1000);
  });

  it("estimates 365 days for an annual subscription", () => {
    assert.equal(estimateRenewalMs(BillingInterval.ANNUAL), 365 * 24 * 60 * 60 * 1000);
  });
});
