import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  GAME_LEARNING_CONTRACT_VERSION,
  buildGameLearningFeedback,
  buildGameLearningSummary,
  getGameTelemetryEventImpact,
  gameTelemetryEventsSchema
} from "./gameLearningContract.js";

describe("game learning contract", () => {
  it("validates capped behavior telemetry and produces explainable risk signals", () => {
    const telemetryEvents = gameTelemetryEventsSchema.parse([
      {
        type: "WARNING_IGNORED",
        topic: "Phishing Awareness",
        severity: "HIGH",
        timestampOffsetMs: 9000,
        details: { scenarioId: "mfa-reset" }
      },
      {
        type: "SECURE_CHOICE_SELECTED",
        topic: "Phishing Awareness",
        severity: "LOW",
        timestampOffsetMs: 12000,
        details: { scenarioId: "campus-update" }
      },
      {
        type: "TILE_MATCHED",
        topic: "Phishing Awareness",
        severity: "LOW",
        timestampOffsetMs: 13000,
        details: { matchedTiles: 4 }
      },
      {
        type: "HINT_USED",
        topic: "Phishing Awareness",
        severity: "LOW",
        timestampOffsetMs: 14000
      }
    ]);

    const summary = buildGameLearningSummary({
      stageTopic: "Phishing Awareness",
      outcome: "FAILED",
      stars: 0,
      mistakes: 3,
      telemetryEvents
    });

    assert.equal(summary.schemaVersion, GAME_LEARNING_CONTRACT_VERSION);
    assert.equal(summary.events[0]?.behavior, "phishing_detection");
    assert.ok(summary.riskSignals.some((signal) => signal.reason === "Ignored a gameplay warning signal"));
    assert.ok(summary.riskSignals.every((signal) => signal.delta <= 12));
    assert.ok(summary.behaviorSummary.some((item) => item.behavior === "phishing_detection"));
    assert.equal(getGameTelemetryEventImpact(summary.events[2]!).delta, 0);

    const feedback = buildGameLearningFeedback({
      stageTitle: "Inbox Triage",
      stageTopic: "Phishing Awareness",
      outcome: "FAILED",
      stars: 0,
      score: 320,
      mistakes: 3,
      summary
    });

    assert.equal(feedback.behaviorArea.key, "phishing_detection");
    assert.ok(feedback.mistakes.some((item) => item.includes("Ignored a gameplay warning signal")));
    assert.equal(feedback.recommendedTraining.topic, "Phishing Awareness");
  });
});
