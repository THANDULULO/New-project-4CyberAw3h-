import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildAdaptiveRiskProfile } from "./riskEngine.js";

const now = new Date("2026-05-16T12:00:00.000Z");

describe("buildAdaptiveRiskProfile", () => {
  it("combines assessment, quiz, game, and simulation evidence into ranked topic risk", () => {
    const profile = buildAdaptiveRiskProfile({
      now,
      assessmentResults: [
        {
          score: 56,
          topicBreakdown: { phishing: 25, passwords: 82 },
          createdAt: "2026-05-15T12:00:00.000Z"
        }
      ],
      quizAttempts: [
        {
          score: 40,
          passed: false,
          weakTopics: ["Phishing Awareness"],
          topicBreakdown: { topic: "Phishing Awareness" },
          createdAt: "2026-05-15T13:00:00.000Z"
        }
      ],
      gameSessions: [
        {
          topic: "Phishing Awareness",
          outcome: "FAILED",
          score: 320,
          stars: 0,
          mistakes: { items: [{ code: "bad-link" }, { code: "credential-form" }] },
          completedAt: "2026-05-15T14:00:00.000Z"
        }
      ],
      simulationEvents: [
        {
          topic: "Phishing Awareness",
          action: "SUBMITTED_CREDENTIALS",
          riskDelta: 24,
          riskScore: 88,
          recommendation: "Credential submission during simulation requires immediate remediation.",
          createdAt: "2026-05-15T15:00:00.000Z"
        }
      ],
      riskScores: [
        {
          topic: "Phishing Awareness",
          score: 88,
          reason: "Simulation action: SUBMITTED_CREDENTIALS",
          updatedAt: "2026-05-15T15:00:00.000Z"
        }
      ]
    });

    assert.equal(profile.modelVersion, "adaptive-risk-engine-v1");
    assert.equal(profile.highestRisk?.topic, "Phishing Awareness");
    assert.ok((profile.highestRisk?.score ?? 0) >= 75);
    assert.equal(profile.evidenceCounts.assessment, 2);
    assert.equal(profile.evidenceCounts.quiz, 2);
    assert.equal(profile.evidenceCounts.game, 1);
    assert.equal(profile.evidenceCounts.simulation, 1);
    assert.equal(profile.signalCount, 6);
    assert.equal(profile.confidence, "high");
  });

  it("lowers risk when recent behavior shows strong awareness", () => {
    const profile = buildAdaptiveRiskProfile({
      now,
      assessmentResults: [
        {
          score: 92,
          topicBreakdown: { passwords: 94 },
          createdAt: "2026-05-16T09:00:00.000Z"
        }
      ],
      quizAttempts: [
        {
          score: 96,
          passed: true,
          weakTopics: [],
          topicBreakdown: { topic: "Password Security" },
          createdAt: "2026-05-16T10:00:00.000Z"
        }
      ],
      gameSessions: [
        {
          topic: "Password Security",
          outcome: "PASSED",
          score: 1800,
          stars: 3,
          mistakes: { items: [] },
          completedAt: "2026-05-16T11:00:00.000Z"
        }
      ],
      simulationEvents: [
        {
          topic: "Password Security",
          action: "REPORTED",
          riskDelta: -10,
          riskScore: 8,
          recommendation: "Correctly reported a suspicious prompt.",
          createdAt: "2026-05-16T11:30:00.000Z"
        }
      ],
      riskScores: [
        {
          topic: "Password Security",
          score: 8,
          reason: "Simulation action: REPORTED",
          updatedAt: "2026-05-16T11:30:00.000Z"
        }
      ]
    });

    assert.equal(profile.highestRisk?.topic, "Password Security");
    assert.ok((profile.overallRisk ?? 100) <= 15);
  });

  it("uses failed quiz weak topics even when no prior risk score exists", () => {
    const profile = buildAdaptiveRiskProfile({
      now,
      quizAttempts: [
        {
          score: 60,
          passed: false,
          weakTopics: ["Credentials", "Incident Reporting"],
          topicBreakdown: { topic: "Account Protection" },
          createdAt: "2026-05-16T10:30:00.000Z"
        }
      ]
    });

    assert.deepEqual(
      profile.topics.map((topic) => topic.topic),
      ["Credential Theft", "Incident Reporting", "Account Protection"]
    );
    assert.equal(profile.evidenceCounts.quiz, 3);
    assert.equal(profile.confidence, "low");
  });

  it("uses game behavior risk signals when gameplay captures risky choices", () => {
    const riskyProfile = buildAdaptiveRiskProfile({
      now,
      gameSessions: [
        {
          topic: "Phishing Awareness",
          outcome: "PASSED",
          score: 1500,
          stars: 2,
          mistakes: { items: [] },
          riskSignals: {
            items: [
              {
                topic: "Phishing Awareness",
                delta: 12,
                reason: "Ignored a gameplay warning signal"
              }
            ]
          },
          completedAt: "2026-05-16T11:00:00.000Z"
        }
      ]
    });
    const cleanProfile = buildAdaptiveRiskProfile({
      now,
      gameSessions: [
        {
          topic: "Phishing Awareness",
          outcome: "PASSED",
          score: 1500,
          stars: 2,
          mistakes: { items: [] },
          riskSignals: {
            items: [
              {
                topic: "Phishing Awareness",
                delta: -6,
                reason: "Selected a secure gameplay action"
              }
            ]
          },
          completedAt: "2026-05-16T11:00:00.000Z"
        }
      ]
    });

    assert.equal(riskyProfile.highestRisk?.reason, "Ignored a gameplay warning signal");
    assert.ok((riskyProfile.overallRisk ?? 0) > (cleanProfile.overallRisk ?? 0));
  });
});
