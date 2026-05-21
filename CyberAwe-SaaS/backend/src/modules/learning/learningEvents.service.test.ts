import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LearningEventType } from "@prisma/client";
import {
  buildBehaviorEvidenceAnalytics,
  buildPersonalizedLearningInsights,
  getGameCompletionRiskSignal,
  getQuizSubmissionRiskSignal,
  getSimulationActionRiskSignal
} from "./learningEvents.service.js";

describe("learning event evidence helpers", () => {
  it("summarizes behavior evidence by event type, learner, department, and rushed attempts", () => {
    const events = buildBehaviorEvidenceAnalytics([
      {
        id: "event-1",
        userId: "user-1",
        eventType: LearningEventType.QUIZ_SUBMITTED,
        targetType: "QuizAttempt",
        targetId: "quiz-1",
        topic: "Phishing Awareness",
        durationSeconds: 22,
        riskSignal: "rushed_quiz_attempt",
        createdAt: new Date("2026-05-22T08:00:00.000Z"),
        user: {
          id: "user-1",
          displayName: "Amina Nkosi",
          email: "amina@example.com",
          departmentId: "department-1",
          department: { id: "department-1", name: "Finance" }
        }
      },
      {
        id: "event-2",
        userId: "user-2",
        eventType: LearningEventType.GAME_COMPLETED,
        targetType: "GameSession",
        targetId: "game-1",
        topic: "Password Security",
        durationSeconds: 180,
        riskSignal: "clean_game_completion",
        createdAt: new Date("2026-05-22T08:10:00.000Z"),
        user: {
          id: "user-2",
          displayName: "Kabelo Mokoena",
          email: "kabelo@example.com",
          departmentId: "department-1",
          department: { id: "department-1", name: "Finance" }
        }
      }
    ]);

    assert.equal(events.summary.totalEvents, 2);
    assert.equal(events.summary.activeLearners, 2);
    assert.equal(events.summary.quizSubmitted, 1);
    assert.equal(events.summary.gameCompleted, 1);
    assert.equal(events.summary.rushedAttempts, 1);
    assert.equal(events.departmentActivity[0].department, "Finance");
    assert.equal(events.departmentActivity[0].users, 2);
    assert.equal(events.recentEvents[0].label, "Game Completed");
  });

  it("builds learner insight cards from rushed, quiz, simulation, and assignment evidence", () => {
    const insights = buildPersonalizedLearningInsights({
      learningEvents: [
        {
          id: "event-1",
          userId: "user-1",
          eventType: LearningEventType.QUIZ_SUBMITTED,
          targetType: "QuizAttempt",
          targetId: "quiz-1",
          topic: "Phishing Awareness",
          durationSeconds: 25,
          riskSignal: "rushed_quiz_attempt",
          createdAt: new Date("2026-05-22T08:00:00.000Z")
        }
      ],
      quizAttempts: [
        {
          score: 40,
          passed: false,
          weakTopics: ["Sender Verification"],
          createdAt: new Date("2026-05-22T08:02:00.000Z")
        }
      ],
      gameSessions: [],
      simulationEvents: [
        {
          action: "CLICKED_LINK",
          topic: "Phishing Awareness",
          riskScore: 68,
          createdAt: new Date("2026-05-22T08:05:00.000Z")
        }
      ],
      openAssignments: [
        {
          id: "assignment-1",
          campaign: {
            name: "May Awareness Campaign",
            dueDate: new Date("2026-05-30T00:00:00.000Z")
          }
        }
      ],
      highestRisk: { topic: "Phishing Awareness", score: 72 }
    });

    assert.equal(insights[0].id, "slow-down-signal");
    assert.ok(insights.some((insight) => insight.id === "quiz-remediation"));
    assert.ok(insights.some((insight) => insight.id === "simulation-behavior"));
    assert.equal(insights.length, 4);
  });

  it("classifies activity risk signals consistently", () => {
    assert.equal(getQuizSubmissionRiskSignal({ durationSeconds: 20, passed: true }), "rushed_quiz_attempt");
    assert.equal(getQuizSubmissionRiskSignal({ durationSeconds: 120, passed: false }), "quiz_remediation_needed");
    assert.equal(getSimulationActionRiskSignal("SUBMITTED_CREDENTIALS"), "credential_submission");
    assert.equal(
      getGameCompletionRiskSignal({ outcome: "PASSED", mistakes: 0, durationSeconds: 120 }),
      "clean_game_completion"
    );
  });
});
