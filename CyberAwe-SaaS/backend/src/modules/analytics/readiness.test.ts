import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  calculateEngagementScore,
  calculatePhishingClickRate,
  calculateReadinessScore,
  calculateReportResponseRate
} from "./readiness.js";

describe("calculateReadinessScore", () => {
  it("is null when nothing behavioural has been measured, even if people exist", () => {
    assert.equal(
      calculateReadinessScore({ completionRate: null, averageRisk: null, reportResponseRate: null, engagementScore: 0 }),
      null
    );
  });

  it("uses the documented weights when everything is measured", () => {
    // 60*.35 + (100-40)*.35 + 50*.15 + 20*.15 = 21 + 21 + 7.5 + 3 = 52.5 -> 53
    assert.equal(
      calculateReadinessScore({ completionRate: 60, averageRisk: 40, reportResponseRate: 50, engagementScore: 20 }),
      53
    );
  });

  it("leaves unmeasured parts out instead of counting them as zero or perfect", () => {
    // Only completion (80) and risk (100-20=80) are measured, so the result is 80, not dragged down by missing simulations.
    assert.equal(
      calculateReadinessScore({ completionRate: 80, averageRisk: 20, reportResponseRate: null, engagementScore: null }),
      80
    );
  });

  it("treats an empty organisation with no signals as unknown, not as 35%", () => {
    assert.equal(
      calculateReadinessScore({ completionRate: null, averageRisk: null, reportResponseRate: null, engagementScore: null }),
      null
    );
  });

  it("stays within 0-100", () => {
    assert.equal(calculateReadinessScore({ completionRate: 100, averageRisk: 0, reportResponseRate: 100, engagementScore: 100 }), 100);
    assert.equal(calculateReadinessScore({ completionRate: 0, averageRisk: 100, reportResponseRate: 0, engagementScore: 0 }), 0);
  });
});

describe("simulation rates", () => {
  const events = [
    { action: "REPORTED" },
    { action: "CLICKED_LINK" },
    { action: "SUBMITTED_CREDENTIALS" },
    { action: "IGNORED" }
  ];

  it("reports null with no simulations", () => {
    assert.equal(calculateReportResponseRate([]), null);
    assert.equal(calculatePhishingClickRate([]), null);
  });

  it("counts an ignored email as neither a click nor a report", () => {
    assert.equal(calculateReportResponseRate(events), 25);
    assert.equal(calculatePhishingClickRate(events), 50);
  });
});

describe("calculateEngagementScore", () => {
  it("is null with no people and capped at 100", () => {
    assert.equal(calculateEngagementScore({ people: 0, quizAttempts: 5, gameSessions: 5, assessments: 5 }), null);
    assert.equal(calculateEngagementScore({ people: 1, quizAttempts: 10, gameSessions: 10, assessments: 10 }), 100);
  });
});
