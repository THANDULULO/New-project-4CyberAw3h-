/**
 * The single definition of "readiness" used by the dashboard and the reports page.
 *
 * Readiness answers: how prepared is this organisation's workforce, judged only by what people have
 * actually done. Each component is null when it has not been measured, and unmeasured components are
 * left out (their weight is shared among the measured ones) instead of being counted as 0 or as a
 * perfect score. With no behavioural evidence at all the result is null, never a made-up number.
 */

export type ReadinessInputs = {
  /** Share of assigned training completed, 0-100. Null when nothing has been assigned. */
  completionRate: number | null;
  /** Average human-risk score, 0-100 (higher is worse). Null when no risk signals exist yet. */
  averageRisk: number | null;
  /** Share of phishing simulations that were reported, 0-100. Null when none have run. */
  reportResponseRate: number | null;
  /** Quiz, game and baseline activity per person, 0-100. Null when there are no people. */
  engagementScore: number | null;
};

const WEIGHTS = { completion: 0.35, risk: 0.35, reporting: 0.15, engagement: 0.15 } as const;

export function calculateReadinessScore(inputs: ReadinessInputs): number | null {
  const behavioural = [inputs.completionRate, inputs.averageRisk, inputs.reportResponseRate];
  // Having people who did nothing is not evidence of readiness, so engagement alone never counts.
  if (behavioural.every((value) => value === null)) return null;

  const parts: Array<[number | null, number]> = [
    [inputs.completionRate, WEIGHTS.completion],
    [inputs.averageRisk === null ? null : 100 - inputs.averageRisk, WEIGHTS.risk],
    [inputs.reportResponseRate, WEIGHTS.reporting],
    [inputs.engagementScore, WEIGHTS.engagement]
  ];
  const measured = parts.filter((part): part is [number, number] => part[0] !== null);
  const totalWeight = measured.reduce((sum, [, weight]) => sum + weight, 0);
  const weighted = measured.reduce((sum, [value, weight]) => sum + value * weight, 0);

  return Math.max(0, Math.min(100, Math.round(weighted / totalWeight)));
}

type SimulationSignal = { action: string };

export function calculateReportResponseRate(events: SimulationSignal[]): number | null {
  if (events.length === 0) return null;
  return Math.round((events.filter((event) => event.action === "REPORTED").length / events.length) * 100);
}

/** Real click rate: people who clicked or entered credentials, out of everyone tested. Ignoring an email is not a click. */
export function calculatePhishingClickRate(events: SimulationSignal[]): number | null {
  if (events.length === 0) return null;
  const clicked = events.filter((event) => event.action === "CLICKED_LINK" || event.action === "SUBMITTED_CREDENTIALS").length;
  return Math.round((clicked / events.length) * 100);
}

export function calculateEngagementScore(input: { people: number; quizAttempts: number; gameSessions: number; assessments: number }): number | null {
  if (input.people === 0) return null;
  return Math.min(100, Math.round(((input.quizAttempts + input.gameSessions + input.assessments) / input.people) * 18));
}
