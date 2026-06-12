import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildAdaptiveLearningPlan,
  buildAudioBriefing,
  buildBehavioralRiskForecast,
  buildThreatFeed
} from "./analytics.routes.js";

describe("buildThreatFeed", () => {
  it("prioritizes the user's highest-risk topic", () => {
    const feed = buildThreatFeed("Phishing Awareness");

    assert.equal(feed[0].topic, "Phishing Awareness");
    assert.equal(feed.length, 20);
    assert.ok(feed.every((item) => typeof item.id === "string" && item.id.length > 0));
  });

  it("keeps a stable feed when there is no primary topic", () => {
    const feed = buildThreatFeed();

    assert.equal(feed.length, 20);
    assert.equal(feed[0].id, "credential-theft-2026");
    assert.equal(feed[0].severity, "HIGH");
    assert.equal(feed[1].id, "invoice-phishing-2026");
    assert.equal(feed[2].id, "ransomware-edu-spike");
  });
});

describe("buildBehavioralRiskForecast", () => {
  it("classifies a rising risk forecast with concrete drivers", () => {
    const forecast = buildBehavioralRiskForecast({
      averageRisk: 62,
      projectedRiskIn30Days: 71,
      completionRate: 42,
      highRiskUsers: 6,
      reportResponseRate: 35,
      engagementScore: 28,
      riskSignalCount: 32,
      topRisk: "Credential Theft"
    });

    assert.equal(forecast.trend, "RISING");
    assert.equal(forecast.confidence, "high");
    assert.equal(forecast.riskDelta, 9);
    assert.equal(forecast.drivers.length, 4);
    assert.match(forecast.intervention, /Escalate targeted campaigns/);
  });

  it("returns an insufficient-data forecast when no model baseline exists", () => {
    const forecast = buildBehavioralRiskForecast({
      averageRisk: 0,
      projectedRiskIn30Days: null,
      completionRate: 0,
      highRiskUsers: 0,
      reportResponseRate: 0,
      engagementScore: 0,
      riskSignalCount: 0,
      topRisk: null
    });

    assert.equal(forecast.trend, "INSUFFICIENT_DATA");
    assert.equal(forecast.confidence, "none");
    assert.equal(forecast.riskDelta, null);
    assert.match(forecast.intervention, /baseline assessments/);
  });
});

describe("buildAdaptiveLearningPlan", () => {
  it("builds an explainable sequence from risk, modules, assignments, and failed game evidence", () => {
    const dueDate = new Date("2026-05-25T00:00:00.000Z");
    const plan = buildAdaptiveLearningPlan({
      highestRisk: { topic: "Phishing Awareness", score: 78 },
      riskTopics: [{ topic: "Credential Hygiene", score: 52 }],
      recommendedModules: [
        {
          id: "module-1",
          title: "Spot Suspicious Email",
          topic: "Phishing Awareness",
          estimatedMinutes: 9
        }
      ],
      openAssignments: [
        {
          id: "assignment-1",
          campaign: {
            name: "May Phishing Drill",
            dueDate
          }
        }
      ],
      latestFailedGame: { topic: "Password Fortress" }
    });

    assert.equal(plan.model, "adaptive-learning-recommender-v1");
    assert.equal(plan.focusTopic, "Phishing Awareness");
    assert.equal(plan.riskScore, 78);
    assert.deepEqual(
      plan.steps.map((step) => step.mode),
      ["audio", "microlearning", "quiz", "game"]
    );
    assert.equal(plan.steps[1].priority, "high");
    assert.match(plan.steps[2].reason, /due/);
    assert.equal(plan.steps[3].title, "Replay Password Fortress");
  });

  it("falls back to baseline assessment and simulation practice without enough evidence", () => {
    const plan = buildAdaptiveLearningPlan({
      highestRisk: null,
      riskTopics: [],
      recommendedModules: [],
      openAssignments: [],
      latestFailedGame: undefined
    });

    assert.equal(plan.focusTopic, "Baseline Awareness");
    assert.equal(plan.riskScore, null);
    assert.equal(plan.steps[1].mode, "assessment");
    assert.equal(plan.steps[2].mode, "simulation");
    assert.equal(plan.steps[3].priority, "low");
  });
});

describe("buildAudioBriefing", () => {
  it("creates a browser-readable transcript from the adaptive learning plan", () => {
    const briefing = buildAudioBriefing({
      displayName: "Amina Nkosi",
      highestRisk: { topic: "Data Protection", score: 64 },
      overallRisk: 51,
      simulationDifficulty: "adaptive",
      learningPlan: {
        focusTopic: "Data Protection",
        steps: [
          { title: "Listen to the Data Protection briefing" },
          { title: "Complete Data Handling Essentials" },
          { title: "Run a Data Protection simulation check" },
          { title: "Practice Data Protection in the game" }
        ]
      }
    });

    assert.equal(briefing.title, "Data Protection audio briefing");
    assert.equal(briefing.voice, "browser-speech-synthesis");
    assert.equal(briefing.checkpoints.length, 3);
    assert.match(briefing.transcript, /Hi Amina Nkosi/);
    assert.match(briefing.transcript, /Data Protection/);
    assert.match(briefing.transcript, /adaptive/);
  });
});

describe("buildBehavioralRiskForecast", () => {
  it("classifies a rising risk forecast with concrete drivers", () => {
    const forecast = buildBehavioralRiskForecast({
      averageRisk: 62,
      projectedRiskIn30Days: 71,
      completionRate: 42,
      highRiskUsers: 6,
      reportResponseRate: 35,
      engagementScore: 28,
      riskSignalCount: 32,
      topRisk: "Credential Theft"
    });

    assert.equal(forecast.trend, "RISING");
    assert.equal(forecast.confidence, "high");
    assert.equal(forecast.riskDelta, 9);
    assert.equal(forecast.drivers.length, 4);
    assert.match(forecast.intervention, /Escalate targeted campaigns/);
  });

  it("returns an insufficient-data forecast when no model baseline exists", () => {
    const forecast = buildBehavioralRiskForecast({
      averageRisk: 0,
      projectedRiskIn30Days: null,
      completionRate: 0,
      highRiskUsers: 0,
      reportResponseRate: 0,
      engagementScore: 0,
      riskSignalCount: 0,
      topRisk: null
    });

    assert.equal(forecast.trend, "INSUFFICIENT_DATA");
    assert.equal(forecast.confidence, "none");
    assert.equal(forecast.riskDelta, null);
    assert.match(forecast.intervention, /baseline assessments/);
  });
});

describe("buildAdaptiveLearningPlan", () => {
  it("builds an explainable sequence from risk, modules, assignments, and failed game evidence", () => {
    const dueDate = new Date("2026-05-25T00:00:00.000Z");
    const plan = buildAdaptiveLearningPlan({
      highestRisk: { topic: "Phishing Awareness", score: 78 },
      riskTopics: [{ topic: "Credential Hygiene", score: 52 }],
      recommendedModules: [
        {
          id: "module-1",
          title: "Spot Suspicious Email",
          topic: "Phishing Awareness",
          estimatedMinutes: 9
        }
      ],
      openAssignments: [
        {
          id: "assignment-1",
          campaign: {
            name: "May Phishing Drill",
            dueDate
          }
        }
      ],
      latestFailedGame: { topic: "Fake Results Portal" }
    });

    assert.equal(plan.model, "adaptive-learning-recommender-v1");
    assert.equal(plan.focusTopic, "Phishing Awareness");
    assert.equal(plan.riskScore, 78);
    assert.deepEqual(
      plan.steps.map((step) => step.mode),
      ["audio", "microlearning", "quiz", "game"]
    );
    assert.equal(plan.steps[1].priority, "high");
    assert.match(plan.steps[2].reason, /due/);
    assert.equal(plan.steps[3].title, "Replay Fake Results Portal");
  });

  it("falls back to baseline assessment and simulation practice without enough evidence", () => {
    const plan = buildAdaptiveLearningPlan({
      highestRisk: null,
      riskTopics: [],
      recommendedModules: [],
      openAssignments: [],
      latestFailedGame: undefined
    });

    assert.equal(plan.focusTopic, "Baseline Awareness");
    assert.equal(plan.riskScore, null);
    assert.equal(plan.steps[1].mode, "assessment");
    assert.equal(plan.steps[2].mode, "simulation");
    assert.equal(plan.steps[3].priority, "low");
  });
});

describe("buildAudioBriefing", () => {
  it("creates a browser-readable transcript from the adaptive learning plan", () => {
    const briefing = buildAudioBriefing({
      displayName: "Amina Nkosi",
      highestRisk: { topic: "Data Protection", score: 64 },
      overallRisk: 51,
      simulationDifficulty: "adaptive",
      learningPlan: {
        focusTopic: "Data Protection",
        steps: [
          { title: "Listen to the Data Protection briefing" },
          { title: "Complete Data Handling Essentials" },
          { title: "Run a Data Protection simulation check" },
          { title: "Practice Data Protection in the game" }
        ]
      }
    });

    assert.equal(briefing.title, "Data Protection audio briefing");
    assert.equal(briefing.voice, "browser-speech-synthesis");
    assert.equal(briefing.checkpoints.length, 3);
    assert.match(briefing.transcript, /Hi Amina Nkosi/);
    assert.match(briefing.transcript, /Data Protection/);
    assert.match(briefing.transcript, /adaptive/);
  });
});
