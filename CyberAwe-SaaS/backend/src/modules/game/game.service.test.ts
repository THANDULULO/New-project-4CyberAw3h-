import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canonicalBaselineTopics,
  completeGameSessionSchema,
  computeWorldGatedUnlocks,
  computeZoneLocalLevelNumbers,
  getGameAudienceSegmentsForUser,
  orderStagesByWorldRank,
  rankWorldsByRisk,
  validateGameCompletionIntegrity,
  type ZoneLocalLevelInput
} from "./game.service.js";

describe("getGameAudienceSegmentsForUser", () => {
  function userWith(institutionCategory: string) {
    return { institutionCategory, department: null, roleAssignments: [] };
  }

  it("maps every real institution category to a real segment, not just the default ALL", () => {
    // LECTURER previously fell through to the default case and got no
    // segment beyond ALL — this is what that gap looked like in practice.
    assert.ok(getGameAudienceSegmentsForUser(userWith("LECTURER")).has("FACULTY"));
    assert.ok(getGameAudienceSegmentsForUser(userWith("STUDENT")).has("STUDENTS"));
    assert.ok(getGameAudienceSegmentsForUser(userWith("IT_STAFF")).has("IT"));
    assert.ok(getGameAudienceSegmentsForUser(userWith("EXECUTIVE")).has("EXECUTIVES"));
    assert.ok(getGameAudienceSegmentsForUser(userWith("MANAGEMENT")).has("EXECUTIVES"));
  });

  it("every segment set always includes ALL", () => {
    for (const category of ["STUDENT", "LECTURER", "ADMIN_STAFF", "IT_STAFF", "MANAGEMENT", "EXECUTIVE", "EXTERNAL_AUDITOR"]) {
      assert.ok(getGameAudienceSegmentsForUser(userWith(category)).has("ALL"));
    }
  });
});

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

  it("doesn't let a single highly-starred level alone clear a short world's star bar", () => {
    // World A has just 2 levels (6 stars possible); clearing one at full
    // marks already reaches the old 50%-stars bar (3/6) by itself. The
    // minimum-levels floor (min(4, 2) = 2) now also requires the second
    // level before the next world opens — one lucky level clear can't
    // unlock the next zone on its own.
    const stages = computeWorldGatedUnlocks([
      { id: "a1", world: "World A", stars: 3, isRoleDrill: false },
      { id: "a2", world: "World A", stars: 0, isRoleDrill: false },
      { id: "b1", world: "World B", stars: 0, isRoleDrill: false }
    ]);
    assert.equal(stages[2].unlocked, false, "World B should stay locked until both of World A's levels are cleared");
  });

  it("opens once the minimum-levels floor is also met, not just the star bar", () => {
    const stages = computeWorldGatedUnlocks([
      { id: "a1", world: "World A", stars: 3, isRoleDrill: false },
      { id: "a2", world: "World A", stars: 1, isRoleDrill: false },
      { id: "b1", world: "World B", stars: 0, isRoleDrill: false }
    ]);
    assert.equal(stages[2].unlocked, true);
  });

  it("caps the minimum-levels floor to a world's own level count, so a short world is never impossible to clear", () => {
    // World A has only 1 level — the floor must be min(4, 1) = 1, not a
    // flat 4, or a single-level world could never open the next one.
    const stages = computeWorldGatedUnlocks([
      { id: "a1", world: "World A", stars: 3, isRoleDrill: false },
      { id: "b1", world: "World B", stars: 0, isRoleDrill: false }
    ]);
    assert.equal(stages[1].unlocked, true);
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

  describe("with more than two worlds — the fan-out tiers", () => {
    it("clearing the first (recommended) world unlocks the next TWO worlds at once, not one at a time", () => {
      // World A alone is tier 0 (1 world); worlds B and C are tier 1 (2 worlds).
      const stages = computeWorldGatedUnlocks([
        { id: "a1", world: "World A", stars: 3, isRoleDrill: false },
        { id: "a2", world: "World A", stars: 2, isRoleDrill: false }, // 5/6 possible = meets the 3-star min to advance
        { id: "b1", world: "World B", stars: 0, isRoleDrill: false },
        { id: "c1", world: "World C", stars: 0, isRoleDrill: false }
      ]);
      assert.equal(stages[2].unlocked, true, "World B should open");
      assert.equal(stages[3].unlocked, true, "World C should open at the same time as World B");
    });

    it("keeps both tier-1 worlds locked together until the recommended world's threshold is met", () => {
      const stages = computeWorldGatedUnlocks([
        { id: "a1", world: "World A", stars: 0, isRoleDrill: false },
        { id: "a2", world: "World A", stars: 0, isRoleDrill: false },
        { id: "b1", world: "World B", stars: 0, isRoleDrill: false },
        { id: "c1", world: "World C", stars: 0, isRoleDrill: false }
      ]);
      assert.equal(stages[2].unlocked, false);
      assert.equal(stages[3].unlocked, false);
      // Both locked worlds report the SAME combined pending gate, naming both tier-0 worlds (just World A here).
      assert.equal(stages[2].worldGatePending?.world, "World A");
      assert.deepEqual(stages[2].worldGatePending, stages[3].worldGatePending);
    });

    it("gates tier 2 on the COMBINED stars and levels of both tier-1 worlds, not either one alone", () => {
      // Tiers across 4 worlds: [A] -> [B, C] -> [D]. B and C have 4 levels
      // each (8 total in the tier), so the minimum-levels floor is
      // min(4, 8) = 4.
      const stages = computeWorldGatedUnlocks([
        { id: "a1", world: "World A", stars: 3, isRoleDrill: false },
        { id: "b1", world: "World B", stars: 3, isRoleDrill: false },
        { id: "b2", world: "World B", stars: 3, isRoleDrill: false },
        { id: "b3", world: "World B", stars: 3, isRoleDrill: false },
        { id: "b4", world: "World B", stars: 0, isRoleDrill: false },
        { id: "c1", world: "World C", stars: 3, isRoleDrill: false }, // C alone: 1/4 levels passed, 3/12 stars
        { id: "c2", world: "World C", stars: 0, isRoleDrill: false },
        { id: "c3", world: "World C", stars: 0, isRoleDrill: false },
        { id: "c4", world: "World C", stars: 0, isRoleDrill: false },
        { id: "d1", world: "World D", stars: 0, isRoleDrill: false }
      ]);
      // Combined tier-1 (B+C): earned 12 / possible 24 = exactly half, and
      // 4 of the 8 levels passed = exactly the minimum-levels floor -> both
      // bars clear only once B and C are counted together.
      assert.equal(
        stages[9].unlocked,
        true,
        "D should open once B+C combined clear both bars, even though C alone hasn't"
      );
    });

    it("leaves the last (possibly uneven) tier to absorb however many worlds remain", () => {
      // 8 worlds: tier sizes 1, 2, 3, then only 2 left for the final tier (not 4).
      const worlds = ["A", "B", "C", "D", "E", "F", "G", "H"];
      const stages = computeWorldGatedUnlocks(
        worlds.map((world) => ({ id: `${world}-1`, world: `World ${world}`, stars: 0, isRoleDrill: false }))
      );
      // Tier 0: A (always open). Tier 1: B, C. Tier 2: D, E, F. Tier 3: G, H.
      assert.equal(stages[0].unlocked, true, "A is always open");
      assert.equal(stages[1].unlocked, false, "B is locked until A clears");
      assert.equal(stages[2].unlocked, false, "C is locked until A clears");
      assert.equal(stages[6].worldGatePending?.world, "World D & World E & World F");
      assert.equal(stages[7].worldGatePending?.world, "World D & World E & World F");
    });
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

  // Checked against the real seed data before this classifier existed: only
  // 3 of the 8 real zones contain a topic that literally equals one of the
  // baseline's 5 names. These use the zones' actual real topic strings to
  // prove the other 5 can now be reached too.
  describe("with real zone topics that never literally match a baseline name", () => {
    const realStages = [
      { world: "Ghost Protocol", topic: "SMS Phishing" },
      { world: "Ghost Protocol", topic: "Password Spray and Credential Attack" },
      { world: "Ghost Protocol", topic: "Backup and Recovery Security" },
      { world: "Identity Wars", topic: "Ransomware Response" },
      { world: "Nexus Command", topic: "AI-Driven Attacks" },
      { world: "Social Pressure", topic: "Mobile Security" }
    ];

    it("recommends Ghost Protocol from a Phishing Awareness risk score, via its SMS Phishing topic", () => {
      const { recommendedWorld } = rankWorldsByRisk(realStages, [{ topic: "Phishing Awareness", score: 70 }]);
      assert.equal(recommendedWorld, "Ghost Protocol");
    });

    it("recommends Identity Wars from an Incident Reporting risk score, via its Ransomware Response topic", () => {
      const { recommendedWorld } = rankWorldsByRisk(realStages, [{ topic: "Incident Reporting", score: 75 }]);
      assert.equal(recommendedWorld, "Identity Wars");
    });

    it("recommends Social Pressure from a Device Security risk score, via its Mobile Security topic", () => {
      const { recommendedWorld } = rankWorldsByRisk(realStages, [{ topic: "Device Security", score: 80 }]);
      assert.equal(recommendedWorld, "Social Pressure");
    });

    it("still ranks Ghost Protocol first when it's the only world with any match at all", () => {
      const { worldRank } = rankWorldsByRisk(realStages, [
        { topic: "Phishing Awareness", score: 30 },
        { topic: "Password Security", score: 85 }
      ]);
      // Ghost Protocol averages its two matches ((30 + 85) / 2 = 57.5) — still
      // the only world with any positive score here, so it ranks first
      // regardless of whether worlds are scored by their best topic or their
      // average.
      assert.equal(worldRank.get("Ghost Protocol"), 0);
    });

    it("averages a world's matching topics instead of taking its single best score", () => {
      const worlds = [
        { world: "Broad Zone", topic: "Phishing Awareness" },
        { world: "Broad Zone", topic: "Device Security" },
        { world: "Narrow Zone", topic: "Device Security" }
      ];
      // The user's real weak spot is Device Security (80) — Phishing
      // Awareness is fine (15). Scoring by the single best topic used to tie
      // Broad Zone (max(15, 80) = 80) with Narrow Zone (80) even though half
      // of Broad Zone's content is about something the user doesn't need —
      // the tie then broke on seed order, not on which zone actually fits
      // better. Averaging breaks that tie correctly: Broad Zone's score gets
      // dragged down to 47.5 by the topic the user is fine on, so Narrow
      // Zone — built precisely around their actual weak spot — wins outright.
      const { worldRank } = rankWorldsByRisk(worlds, [
        { topic: "Phishing Awareness", score: 15 },
        { topic: "Device Security", score: 80 }
      ]);
      assert.equal(worldRank.get("Narrow Zone"), 0);
    });

    it("leaves a topic with no real connection to any baseline category unmatched, rather than forcing a guess", () => {
      assert.deepEqual(canonicalBaselineTopics("AI Security and Model Integrity"), []);
      assert.deepEqual(canonicalBaselineTopics("Nation-State Cyber Warfare"), []);
    });
  });
});

describe("canonicalBaselineTopics", () => {
  it("classifies real zone topics into the baseline category they're actually about", () => {
    assert.deepEqual(canonicalBaselineTopics("SMS Phishing"), ["Phishing Awareness"]);
    assert.deepEqual(canonicalBaselineTopics("Voice Phishing"), ["Phishing Awareness"]);
    assert.deepEqual(canonicalBaselineTopics("Password Spray and Credential Attack"), ["Password Security"]);
    assert.deepEqual(canonicalBaselineTopics("Backup and Recovery Security"), ["Data Handling"]);
    assert.deepEqual(canonicalBaselineTopics("Ransomware Response"), ["Incident Reporting"]);
    assert.deepEqual(canonicalBaselineTopics("IoT and Smart Device Security"), ["Device Security"]);
  });

  it("can classify a single topic into more than one category", () => {
    const matches = canonicalBaselineTopics("Student Identity Fraud");
    assert.ok(matches.includes("Phishing Awareness"));
    assert.ok(matches.includes("Password Security"));
  });

  it("returns an empty list for a topic with no real match, instead of a false positive", () => {
    assert.deepEqual(canonicalBaselineTopics("Cyber Mastery Certification"), []);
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

describe("computeZoneLocalLevelNumbers", () => {
  function stage(overrides: Partial<ZoneLocalLevelInput> & { id: string }): ZoneLocalLevelInput {
    return { tenantId: null, world: "World A", levelNumber: 1, difficulty: "EASY", ...overrides };
  }

  it("renumbers a zone that was numbered globally to start at 1", () => {
    // Mirrors the real bug: Threat Vectors was seeded as levels 9-20
    // because numbering ran across the whole game instead of per zone.
    const desired = computeZoneLocalLevelNumbers([
      stage({ id: "s9", world: "Threat Vectors", levelNumber: 9, difficulty: "EASY" }),
      stage({ id: "s10", world: "Threat Vectors", levelNumber: 10, difficulty: "MEDIUM" }),
      stage({ id: "s11", world: "Threat Vectors", levelNumber: 11, difficulty: "HARD" })
    ]);
    assert.equal(desired.get("s9"), 1);
    assert.equal(desired.get("s10"), 2);
    assert.equal(desired.get("s11"), 3);
  });

  it("keeps each world's own independent 1..N sequence", () => {
    const desired = computeZoneLocalLevelNumbers([
      stage({ id: "a1", world: "World A", levelNumber: 1 }),
      stage({ id: "a2", world: "World A", levelNumber: 2 }),
      stage({ id: "b1", world: "World B", levelNumber: 3 }),
      stage({ id: "b2", world: "World B", levelNumber: 4 })
    ]);
    assert.equal(desired.get("a1"), 1);
    assert.equal(desired.get("a2"), 2);
    assert.equal(desired.get("b1"), 1);
    assert.equal(desired.get("b2"), 2);
  });

  it("sorts by difficulty first, so a zone authored out of order still reads easiest-to-hardest", () => {
    // Mirrors the real Threat Vectors data: EASY, MEDIUM, HARD, HARD, HARD,
    // ADVANCED, CRITICAL, HARD, HARD, ADVANCED, MEDIUM, CRITICAL - not
    // authored in a clean difficulty progression.
    const desired = computeZoneLocalLevelNumbers([
      stage({ id: "critical-1", world: "Threat Vectors", levelNumber: 7, difficulty: "CRITICAL" }),
      stage({ id: "easy-1", world: "Threat Vectors", levelNumber: 1, difficulty: "EASY" }),
      stage({ id: "medium-1", world: "Threat Vectors", levelNumber: 2, difficulty: "MEDIUM" }),
      stage({ id: "hard-1", world: "Threat Vectors", levelNumber: 3, difficulty: "HARD" })
    ]);
    assert.equal(desired.get("easy-1"), 1);
    assert.equal(desired.get("medium-1"), 2);
    assert.equal(desired.get("hard-1"), 3);
    assert.equal(desired.get("critical-1"), 4);
  });

  it("breaks a difficulty tie using the original level order, so authored sub-order survives", () => {
    const desired = computeZoneLocalLevelNumbers([
      stage({ id: "hard-later", world: "World A", levelNumber: 20, difficulty: "HARD" }),
      stage({ id: "hard-earlier", world: "World A", levelNumber: 10, difficulty: "HARD" })
    ]);
    assert.equal(desired.get("hard-earlier"), 1);
    assert.equal(desired.get("hard-later"), 2);
  });

  it("keeps a tenant's own custom stages in a world separate from platform content of the same name", () => {
    const desired = computeZoneLocalLevelNumbers([
      stage({ id: "platform-1", tenantId: null, world: "Signal Basics", levelNumber: 1 }),
      stage({ id: "platform-2", tenantId: null, world: "Signal Basics", levelNumber: 2 }),
      stage({ id: "tenant-1", tenantId: "tenant-x", world: "Signal Basics", levelNumber: 50 })
    ]);
    assert.equal(desired.get("platform-1"), 1);
    assert.equal(desired.get("platform-2"), 2);
    assert.equal(desired.get("tenant-1"), 1, "the tenant's own custom stage starts its own sequence at 1");
  });

  it("treats an unrecognized difficulty as hardest rather than throwing", () => {
    const desired = computeZoneLocalLevelNumbers([
      stage({ id: "known", world: "World A", levelNumber: 1, difficulty: "EASY" }),
      stage({ id: "unknown", world: "World A", levelNumber: 2, difficulty: "SOMETHING_NEW" })
    ]);
    assert.equal(desired.get("known"), 1);
    assert.equal(desired.get("unknown"), 2);
  });
});
