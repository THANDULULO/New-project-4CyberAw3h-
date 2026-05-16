import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getSessionStatus } from "./sessions.service.js";

describe("sessions service helpers", () => {
  it("classifies active, expired, and revoked sessions", () => {
    const now = new Date("2026-05-16T12:00:00.000Z");

    assert.equal(
      getSessionStatus({ expiresAt: new Date("2026-05-16T13:00:00.000Z"), revokedAt: null }, now),
      "ACTIVE"
    );
    assert.equal(
      getSessionStatus({ expiresAt: new Date("2026-05-16T11:59:59.000Z"), revokedAt: null }, now),
      "EXPIRED"
    );
    assert.equal(
      getSessionStatus(
        { expiresAt: new Date("2026-05-16T13:00:00.000Z"), revokedAt: new Date("2026-05-16T11:00:00.000Z") },
        now
      ),
      "REVOKED"
    );
  });
});
