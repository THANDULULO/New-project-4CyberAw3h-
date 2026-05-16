import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getNotificationStatus, getWeeklySimulationDedupePeriod } from "./notifications.service.js";

describe("notifications service helpers", () => {
  it("reports notification status in priority order", () => {
    const now = new Date("2026-05-16T10:00:00.000Z");

    assert.equal(getNotificationStatus({ readAt: null, dismissedAt: null }), "unread");
    assert.equal(getNotificationStatus({ readAt: now, dismissedAt: null }), "read");
    assert.equal(getNotificationStatus({ readAt: now, dismissedAt: now }), "dismissed");
  });

  it("builds stable weekly simulation reminder windows", () => {
    assert.equal(getWeeklySimulationDedupePeriod(new Date("2026-01-01T00:00:00.000Z")), "2026-W01");
    assert.equal(getWeeklySimulationDedupePeriod(new Date("2026-01-08T00:00:00.000Z")), "2026-W02");
  });
});
