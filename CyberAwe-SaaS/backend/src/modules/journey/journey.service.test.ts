import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildJourney,
  buildTopicCoverage,
  GAME_DONE_PASSED_LEVELS,
  pickNextAssignmentId,
  pickWeakestRiskTopic,
  type JourneyInput
} from "./journey.service.js";

function input(overrides: Partial<JourneyInput> = {}): JourneyInput {
  return {
    baselineCompleted: false,
    riskScores: [],
    elearning: { viewedTopicKeys: [] },
    quiz: { assigned: 0, completed: 0, attempted: 0, nextAssignmentId: null, weakTopics: [] },
    game: { completedSessions: 0, passedSessions: 0, weakTopics: [] },
    simulation: { topicsAvailable: 5, topicsPracticed: 0, weakTopics: [] },
    ...overrides
  };
}

const stage = (journey: ReturnType<typeof buildJourney>, id: string) => journey.stages.find((item) => item.id === id)!;

describe("buildJourney", () => {
  it("sends a brand-new user to the baseline first", () => {
    const journey = buildJourney(input());
    assert.equal(journey.nextStage, "baseline");
    assert.equal(stage(journey, "baseline").status, "not_started");
    assert.equal(journey.recommendedTopicKey, null);
    assert.equal(journey.completed, false);
  });

  it("skips the quiz when no quiz has been assigned and moves on to the game", () => {
    // With no risk scores, eLearning also has nothing specific to recommend
    // and reports unavailable too - but it comes first in stage order, so it
    // alone is what gets skipped on the way to "game".
    const journey = buildJourney(input({ baselineCompleted: true }));
    assert.equal(stage(journey, "quiz").status, "unavailable");
    assert.equal(stage(journey, "quiz").detail, "No quiz assigned yet");
    assert.equal(journey.nextStage, "game");
    assert.deepEqual(journey.skippedStages, ["elearning"]);
  });

  it("points at the open quiz assignment when one exists", () => {
    // The game comes before the quiz in stage order now, so with no game
    // data given here "game" is correctly the overall next stage - this
    // test is specifically about the quiz stage's own status/path, not
    // about which stage is globally next.
    const journey = buildJourney(
      input({
        baselineCompleted: true,
        quiz: { assigned: 2, completed: 1, attempted: 1, nextAssignmentId: "a-2", weakTopics: [] }
      })
    );
    assert.equal(stage(journey, "quiz").status, "in_progress");
    assert.equal(stage(journey, "quiz").path, "/app/training/a-2/quiz");
  });

  it("marks the game done only after enough levels are passed", () => {
    const almost = buildJourney(
      input({ baselineCompleted: true, game: { completedSessions: 5, passedSessions: GAME_DONE_PASSED_LEVELS - 1, weakTopics: [] } })
    );
    assert.equal(stage(almost, "game").status, "in_progress");
    const done = buildJourney(
      input({ baselineCompleted: true, game: { completedSessions: 5, passedSessions: GAME_DONE_PASSED_LEVELS, weakTopics: [] } })
    );
    assert.equal(stage(done, "game").status, "done");
    assert.equal(done.nextStage, "simulation");
  });

  it("moves to the simulation once the game is done, and finishes the journey after it", () => {
    const base = {
      baselineCompleted: true,
      game: { completedSessions: 4, passedSessions: GAME_DONE_PASSED_LEVELS, weakTopics: [] }
    };
    const pending = buildJourney(input({ ...base, simulation: { topicsAvailable: 5, topicsPracticed: 2, weakTopics: [] } }));
    assert.equal(pending.nextStage, "simulation");
    const finished = buildJourney(input({ ...base, simulation: { topicsAvailable: 5, topicsPracticed: 5, weakTopics: [] } }));
    assert.equal(finished.nextStage, null);
    assert.equal(finished.completed, true);
  });

  it("ranks topics by baseline risk and recommends the weakest one above the threshold", () => {
    const journey = buildJourney(
      input({
        baselineCompleted: true,
        riskScores: [
          { topic: "Phishing Awareness", score: 30 },
          { topic: "Password Security", score: 80 },
          { topic: "Device Security", score: 55 }
        ]
      })
    );
    assert.equal(journey.recommendedTopicKey, "passwords");
    assert.deepEqual(
      journey.topics.slice(0, 2).map((topic) => topic.key),
      ["passwords", "devices"]
    );
    assert.equal(journey.topics.find((topic) => topic.key === "phishing")?.needsWork, false);
    assert.equal(journey.topics[0].learnPath, "/app/learn/passwords");
    assert.deepEqual(stage(journey, "baseline").reviewTopicKeys, ["passwords", "devices"]);
  });

  it("reports eLearning unavailable when there's no specific topic to recommend", () => {
    const journey = buildJourney(input({ baselineCompleted: true, riskScores: [] }));
    assert.equal(journey.recommendedTopicKey, null);
    assert.equal(stage(journey, "elearning").status, "unavailable");
  });

  it("sends the learner to eLearning before the quiz once a topic is recommended", () => {
    const journey = buildJourney(
      input({
        baselineCompleted: true,
        riskScores: [{ topic: "Password Security", score: 80 }]
      })
    );
    assert.equal(journey.recommendedTopicKey, "passwords");
    assert.equal(stage(journey, "elearning").status, "not_started");
    assert.equal(stage(journey, "elearning").path, "/app/learn/passwords");
    assert.equal(journey.nextStage, "elearning");
  });

  it("marks eLearning done once the recommended topic's content has been opened", () => {
    const journey = buildJourney(
      input({
        baselineCompleted: true,
        riskScores: [{ topic: "Password Security", score: 80 }],
        elearning: { viewedTopicKeys: ["passwords"] }
      })
    );
    assert.equal(stage(journey, "elearning").status, "done");
    // Done and out of the way - the game (next in stage order) becomes next.
    assert.equal(journey.nextStage, "game");
  });

  it("doesn't count having viewed a DIFFERENT topic as having done eLearning", () => {
    const journey = buildJourney(
      input({
        baselineCompleted: true,
        riskScores: [{ topic: "Password Security", score: 80 }],
        elearning: { viewedTopicKeys: ["devices"] }
      })
    );
    assert.equal(stage(journey, "elearning").status, "not_started");
  });

  it("recommends the topic just failed at a later stage even with a good baseline", () => {
    const journey = buildJourney(
      input({
        baselineCompleted: true,
        riskScores: [{ topic: "Phishing Awareness", score: 10 }],
        quiz: { assigned: 1, completed: 0, attempted: 1, nextAssignmentId: "a-1", weakTopics: ["SMS Phishing"] },
        simulation: { topicsAvailable: 5, topicsPracticed: 0, weakTopics: ["Password Spray and Credential Attack"] }
      })
    );
    assert.deepEqual(stage(journey, "quiz").reviewTopicKeys, ["phishing"]);
    assert.deepEqual(stage(journey, "simulation").reviewTopicKeys, ["passwords"]);
    assert.equal(journey.recommendedTopicKey !== null, true);
    assert.deepEqual(journey.topics.find((topic) => topic.key === "phishing")?.weakInStages, ["quiz"]);
  });
});

describe("buildTopicCoverage", () => {
  it("reports covered, ready and missing per core topic", () => {
    const coverage = buildTopicCoverage({
      modules: [{ topic: "Phishing Basics" }, { topic: "SMS Phishing" }, { topic: "Strong Passwords" }],
      campaigns: [{ topic: "Phishing Basics", assignmentCount: 12 }]
    });
    const byKey = Object.fromEntries(coverage.map((topic) => [topic.key, topic]));

    assert.equal(coverage.length, 5);
    assert.equal(byKey.phishing.status, "covered");
    assert.equal(byKey.phishing.publishedModules, 2);
    assert.equal(byKey.phishing.assignedLearners, 12);
    assert.equal(byKey.passwords.status, "ready");
    assert.equal(byKey.data.status, "missing");
    assert.equal(byKey.devices.status, "missing");
  });
});

describe("buildJourney simulation step", () => {
  const afterGame = {
    baselineCompleted: true,
    game: { completedSessions: 4, passedSessions: GAME_DONE_PASSED_LEVELS, weakTopics: [] }
  };

  it("counts topics practised out of the topics that have a scenario", () => {
    const journey = buildJourney(
      input({ ...afterGame, simulation: { topicsAvailable: 5, topicsPracticed: 2, weakTopics: [] } })
    );
    assert.equal(stage(journey, "simulation").status, "in_progress");
    assert.equal(stage(journey, "simulation").detail, "2 of 5 topics practised");
    assert.equal(journey.nextStage, "simulation");
  });

  it("is done only once every available topic has been practised", () => {
    const journey = buildJourney(
      input({ ...afterGame, simulation: { topicsAvailable: 5, topicsPracticed: 5, weakTopics: [] } })
    );
    assert.equal(stage(journey, "simulation").status, "done");
    assert.equal(journey.completed, true);
  });

  it("is skipped when no scenario exists yet", () => {
    const journey = buildJourney(
      input({ ...afterGame, simulation: { topicsAvailable: 0, topicsPracticed: 0, weakTopics: [] } })
    );
    assert.equal(stage(journey, "simulation").status, "unavailable");
    assert.equal(stage(journey, "simulation").detail, "No simulations available yet");
  });
});

describe("pickWeakestRiskTopic", () => {
  it("returns the topic with the highest risk score", () => {
    assert.equal(
      pickWeakestRiskTopic([
        { topic: "Phishing Awareness", score: 40 },
        { topic: "Password Security", score: 85 },
        { topic: "Data Handling", score: 20 }
      ]),
      "Password Security"
    );
  });

  it("returns null with no risk evidence yet", () => {
    assert.equal(pickWeakestRiskTopic([]), null);
  });
});

describe("pickNextAssignmentId", () => {
  const assignments = [
    { id: "a-1", completedAt: null, moduleTopic: "Backup and Recovery Security" },
    { id: "a-2", completedAt: null, moduleTopic: "Password Spray and Credential Attack" },
    { id: "a-3", completedAt: null, moduleTopic: "SMS Phishing" }
  ];

  it("prefers the open assignment matching the learner's weakest topic, even when it's not the oldest", () => {
    // a-1 is assigned first, but the learner's real weak spot (Password
    // Security) is a-2's topic — autoAssignActiveCampaigns handed out
    // whatever was running by department/role match alone, with no idea yet
    // what the learner actually needs, so the oldest one isn't necessarily
    // the relevant one.
    assert.equal(pickNextAssignmentId(assignments, "passwords"), "a-2");
  });

  it("falls back to the oldest open assignment when there's no baseline evidence yet", () => {
    assert.equal(pickNextAssignmentId(assignments, null), "a-1");
  });

  it("falls back to the oldest open assignment when nothing matches the weakest topic", () => {
    assert.equal(pickNextAssignmentId(assignments, "devices"), "a-1");
  });

  it("skips completed assignments entirely, even when one matches the weakest topic", () => {
    const withCompleted = [
      { id: "a-1", completedAt: new Date("2026-01-01"), moduleTopic: "SMS Phishing" },
      { id: "a-2", completedAt: null, moduleTopic: "Backup and Recovery Security" }
    ];
    assert.equal(pickNextAssignmentId(withCompleted, "phishing"), "a-2");
  });

  it("returns null when there are no open assignments at all", () => {
    assert.equal(pickNextAssignmentId([], "phishing"), null);
  });
});
