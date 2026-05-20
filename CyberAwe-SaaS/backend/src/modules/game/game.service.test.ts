import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { completeGameSessionSchema, validateGameCompletionIntegrity } from "./game.service.js";

describe("game service validation", () => {
  it("rejects impossible passed sessions", () => {
    const input = completeGameSessionSchema.parse({
      sessionId: "session-1",
      outcome: "PASSED",
      clientScore: 5000,
      movesUsed: 0,
      timeTaken: 0,
      boostersUsed: [],
      mistakes: [],
      telemetryEvents: []
    });

    const issues = validateGameCompletionIntegrity(
      input,
      new Date("2026-05-20T10:00:00.000Z"),
      new Date("2026-05-20T10:00:02.000Z")
    );

    assert.ok(issues.some((issue) => issue.field === "timeTaken"));
    assert.ok(issues.some((issue) => issue.field === "movesUsed"));
  });

  it("limits telemetry volume against submitted gameplay facts", () => {
    const telemetryEvents = Array.from({ length: 25 }, (_, index) => ({
      type: "SECURE_ACTION_SELECTED",
      topic: "Credential Hygiene",
      severity: "LOW",
      timestampOffsetMs: index * 1000
    }));
    const input = completeGameSessionSchema.parse({
      sessionId: "session-1",
      outcome: "FAILED",
      clientScore: 100,
      movesUsed: 1,
      timeTaken: 20,
      boostersUsed: [],
      mistakes: [],
      telemetryEvents
    });

    const issues = validateGameCompletionIntegrity(
      input,
      new Date("2026-05-20T10:00:00.000Z"),
      new Date("2026-05-20T10:00:25.000Z")
    );

    assert.ok(issues.some((issue) => issue.field === "telemetryEvents"));
  });
});
