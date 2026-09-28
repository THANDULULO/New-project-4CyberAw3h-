import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  completeGameSessionSchema,
  computeWorldGatedUnlocks,
  orderStagesByWorldRank,
  rankWorldsByRisk,
  validateGameCompletionIntegrity
} from "./game.service.js";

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

describe("computeWorldGatedUnlocks", () => {
  it("always unlocks the very first stage regardless of stars", () => {
    const [first] = computeWorldGatedUnlocks([
      { id: "s1", world: "World A", stars: 0, isRoleDrill: false }
    ]);
    assert.equal(first.unlocked, true);
  });

  it("unlocks the next stage in the same world once the previous one is cleared", () => {
    const [, second] = computeWorldGatedUnlocks([
      { id: "s1", world: "World A", stars: 1, isRoleDrill: false },
      { id: "s2", world: "World A", stars: 0, isRoleDrill: false }
    ]);
    assert.equal(second.unlocked, true);
    assert.equal(second.worldGatePending, null);
  });

  it("keeps the next stage locked in the same world if the previous one was never cleared", () => {
    const [, second] = computeWorldGatedUnlocks([
      { id: "s1", world: "World A", stars: 0, isRoleDrill: false },
      { id: "s2", world: "World A", stars: 0, isRoleDrill: false }
    ]);
    assert.equal(second.unlocked, false);
  });

  it("blocks entry into the next world until half that world's stars are earned", () => {
    // World A: 3 stages x 3 stars = 9 possible, needs ceil(9*0.5) = 5 to advance.
    const stages = computeWorldGatedUnlocks([
      { id: "a1", world: "World A", stars: 1, isRoleDrill: false },
      { id: "a2", world: "World A", stars: 1, isRoleDrill: false },
      { id: "a3", world: "World A", stars: 1, isRoleDrill: false },
      { id: "b1", world: "World B", stars: 0, isRoleDrill: false }
    ]);
    const worldBEntry = stages[3];
    assert.equal(worldBEntry.unlocked, false);
    assert.ok(worldBEntry.worldGatePending);
    assert.equal(worldBEntry.worldGatePending?.earnedStars, 3);
    assert.equal(worldBEntry.worldGatePending?.minStarsToAdvance, 5);
  });

  it("opens the next world once the star threshold is met, even without 3 stars on every stage", () => {
    const stages = computeWorldGatedUnlocks([
      { id: "a1", world: "World A", stars: 3, isRoleDrill: false },
      { id: "a2", world: "World A", stars: 2, isRoleDrill: false },
      { id: "a3", world: "World A", stars: 1, isRoleDrill: false },
      { id: "b1", world: "World B", stars: 0, isRoleDrill: false }
    ]);
    const worldBEntry = stages[3];
    assert.equal(worldBEntry.unlocked, true);
    assert.equal(worldBEntry.worldGatePending, null);
  });

  it("marks a world gold once 80% of its stars are earned", () => {
    const stages = computeWorldGatedUnlocks([
      { id: "a1", world: "World A", stars: 3, isRoleDrill: false },
      { id: "a2", world: "World A", stars: 3, isRoleDrill: false },
      { id: "a3", world: "World A", stars: 3, isRoleDrill: false }
    ]);
    assert.equal(stages[0].worldProgress.isGold, true);
    assert.equal(stages[0].worldProgress.goldThreshold, Math.ceil(9 * 0.8));
  });

  it("lets role-specific drills stay unlocked regardless of world gating", () => {
    const stages = computeWorldGatedUnlocks([
      { id: "a1", world: "World A", stars: 0, isRoleDrill: false },
      { id: "b1", world: "World B", stars: 0, isRoleDrill: true }
    ]);
    assert.equal(stages[1].unlocked, true);
  });
});

describe("rankWorldsByRisk", () => {
  const stages = [
    { world: "Signal Basics", topic: "Phishing Awareness" },
    { world: "Threat Vectors", topic: "Phishing Awareness" },
    { world: "Threat Vectors", topic: "Data Protection" },
    { world: "Department Elite", topic: "Finance Fraud Detection" }
  ];

  it("puts the user's highest-risk world first", () => {
    const { worldRank, recommendedWorld } = rankWorldsByRisk(stages, [
      { topic: "Data Protection", score: 82 },
      { topic: "Phishing Awareness", score: 40 }
    ]);
    assert.equal(worldRank.get("Threat Vectors"), 0);
    assert.equal(recommendedWorld, "Threat Vectors");
  });

  it("matches a world by any of its topics, not just one", () => {
    // "Threat Vectors" only clears the recommended threshold via its
    // Data Protection stages, not its Phishing Awareness ones.
    const { recommendedWorld } = rankWorldsByRisk(stages, [{ topic: "Data Protection", score: 90 }]);
    assert.equal(recommendedWorld, "Threat Vectors");
  });

  it("falls back to the default (seed) order when there's no risk evidence yet", () => {
    const { worldRank, recommendedWorld } = rankWorldsByRisk(stages, []);
    assert.equal(worldRank.get("Signal Basics"), 0);
    assert.equal(worldRank.get("Threat Vectors"), 1);
    assert.equal(worldRank.get("Department Elite"), 2);
    assert.equal(recommendedWorld, null, "no risk evidence means nothing crosses the recommended threshold");
  });

  it("never recommends a world below the shared recommended-risk threshold", () => {
    const { recommendedWorld } = rankWorldsByRisk(stages, [{ topic: "Phishing Awareness", score: 10 }]);
    assert.equal(recommendedWorld, null);
  });
});

describe("orderStagesByWorldRank", () => {
  it("groups stages by world rank first, then by level number inside each world", () => {
    const stages = [
      { world: "World A", levelNumber: 2 },
      { world: "World B", levelNumber: 1 },
      { world: "World A", levelNumber: 1 },
      { world: "World B", levelNumber: 2 }
    ];
    const ordered = orderStagesByWorldRank(
      stages,
      new Map([
        ["World B", 0],
        ["World A", 1]
      ])
    );
    assert.deepEqual(
      ordered.map((stage) => `${stage.world}-${stage.levelNumber}`),
      ["World B-1", "World B-2", "World A-1", "World A-2"]
    );
  });
});
