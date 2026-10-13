export const ADAPTIVE_RISK_MODEL_VERSION = "adaptive-risk-engine-v1";

export type RiskEvidenceSource = "assessment" | "quiz" | "game" | "simulation" | "stored_score";

export type StoredRiskScoreEvidence = {
  id?: string;
  topic: string;
  score: number;
  reason?: string | null;
  updatedAt?: Date | string | null;
};

export type AssessmentResultEvidence = {
  id?: string;
  score: number;
  topicBreakdown: unknown;
  createdAt?: Date | string | null;
};

export type QuizAttemptEvidence = {
  id?: string;
  score: number;
  passed: boolean;
  weakTopics: string[];
  topicBreakdown: unknown;
  createdAt?: Date | string | null;
};

export type GameSessionEvidence = {
  id?: string;
  topic: string;
  outcome: string;
  score: number;
  stars: number;
  mistakes?: unknown;
  riskSignals?: unknown;
  telemetryEvents?: unknown;
  completedAt?: Date | string | null;
};

export type SimulationEventEvidence = {
  id?: string;
  topic: string;
  action: string;
  riskDelta?: number | null;
  riskScore?: number | null;
  recommendation?: string | null;
  createdAt?: Date | string | null;
};

export type AdaptiveRiskInput = {
  riskScores?: StoredRiskScoreEvidence[];
  assessmentResults?: AssessmentResultEvidence[];
  quizAttempts?: QuizAttemptEvidence[];
  gameSessions?: GameSessionEvidence[];
  simulationEvents?: SimulationEventEvidence[];
  now?: Date;
};

export type AdaptiveRiskSignal = {
  source: RiskEvidenceSource;
  topic: string;
  score: number;
  weight: number;
  reason: string;
  occurredAt: Date | null;
};

export type TopicRisk = {
  id: string;
  topic: string;
  score: number;
  reason: string | null;
  sources: RiskEvidenceSource[];
  signalCount: number;
};

export type AdaptiveRiskProfile = {
  modelVersion: string;
  overallRisk: number | null;
  highestRisk: TopicRisk | null;
  topics: TopicRisk[];
  evidenceCounts: Record<RiskEvidenceSource, number>;
  signalCount: number;
  confidence: "none" | "low" | "medium" | "high";
};

const topicMap: Record<string, string> = {
  phishing: "Phishing Awareness",
  passwords: "Password Security",
  password: "Password Security",
  credentials: "Credential Theft",
  credential: "Credential Theft",
  data: "Data Handling",
  reporting: "Incident Reporting",
  devices: "Device Security",
  device: "Device Security"
};

const sourceBaseWeights: Record<RiskEvidenceSource, number> = {
  assessment: 1.1,
  quiz: 1.2,
  game: 0.9,
  simulation: 1.3,
  stored_score: 0.65
};

export function buildAdaptiveRiskProfile(input: AdaptiveRiskInput): AdaptiveRiskProfile {
  const now = input.now ?? new Date();
  const simulationEvents = input.simulationEvents ?? [];
  const signals = [
    ...signalsFromAssessmentResults(input.assessmentResults ?? [], now),
    ...signalsFromQuizAttempts(input.quizAttempts ?? [], now),
    ...signalsFromGameSessions(input.gameSessions ?? [], now),
    ...signalsFromSimulationEvents(simulationEvents, now),
    ...signalsFromStoredRiskScores(input.riskScores ?? [], now, simulationEvents.length > 0)
  ];
  const evidenceCounts = countEvidence(signals);

  if (signals.length === 0) {
    return {
      modelVersion: ADAPTIVE_RISK_MODEL_VERSION,
      overallRisk: null,
      highestRisk: null,
      topics: [],
      evidenceCounts,
      signalCount: 0,
      confidence: "none"
    };
  }

  const grouped = new Map<string, AdaptiveRiskSignal[]>();

  for (const signal of signals) {
    const key = signal.topic.toLowerCase();
    grouped.set(key, [...(grouped.get(key) ?? []), signal]);
  }

  const topics = Array.from(grouped.values())
    .map((topicSignals) => {
      const displayTopic = topicSignals[0]?.topic ?? "General Awareness";
      const weightedTotal = topicSignals.reduce(
        (total, signal) => total + signal.score * signal.weight,
        0
      );
      const totalWeight = topicSignals.reduce((total, signal) => total + signal.weight, 0);
      const topSignal = [...topicSignals].sort((left, right) => right.score - left.score)[0];

      return {
        id: `risk-${slugify(displayTopic)}`,
        topic: displayTopic,
        score: clampScore(Math.round(weightedTotal / Math.max(totalWeight, 1))),
        reason: topSignal?.reason ?? null,
        sources: Array.from(new Set(topicSignals.map((signal) => signal.source))).sort(),
        signalCount: topicSignals.length
      } satisfies TopicRisk;
    })
    .sort((left, right) => right.score - left.score || right.signalCount - left.signalCount);

  const overallRisk = Math.round(
    topics.reduce((total, topic) => total + topic.score * Math.max(topic.signalCount, 1), 0) /
      topics.reduce((total, topic) => total + Math.max(topic.signalCount, 1), 0)
  );

  return {
    modelVersion: ADAPTIVE_RISK_MODEL_VERSION,
    overallRisk: clampScore(overallRisk),
    highestRisk: topics[0] ?? null,
    topics,
    evidenceCounts,
    signalCount: signals.length,
    confidence: scoreConfidence(signals)
  };
}

function signalsFromStoredRiskScores(
  risks: StoredRiskScoreEvidence[],
  now: Date,
  ignoreSimulationDerived = false
): AdaptiveRiskSignal[] {
  return risks
    .filter((risk) => risk.topic.trim().length > 0 && Number.isFinite(risk.score))
    .filter((risk) => !(ignoreSimulationDerived && risk.reason?.startsWith("Simulation action:")))
    .map((risk) => {
      const source: RiskEvidenceSource = risk.reason?.startsWith("Simulation action:")
        ? "simulation"
        : "stored_score";
      const occurredAt = coerceDate(risk.updatedAt);

      return {
        source,
        topic: normalizeRiskTopic(risk.topic),
        score: clampScore(risk.score),
        weight: sourceBaseWeights[source] * recencyMultiplier(occurredAt, now),
        reason: risk.reason ?? "Persisted topic risk score.",
        occurredAt
      };
    });
}

function signalsFromSimulationEvents(
  events: SimulationEventEvidence[],
  now: Date
): AdaptiveRiskSignal[] {
  return events
    .filter((event) => event.topic.trim().length > 0)
    .map((event) => {
      const occurredAt = coerceDate(event.createdAt);

      return {
        source: "simulation" as const,
        topic: normalizeRiskTopic(event.topic),
        score: clampScore(event.riskScore ?? scoreSimulationAction(event.action)),
        weight: sourceBaseWeights.simulation * recencyMultiplier(occurredAt, now),
        reason: event.recommendation ?? `Simulation action: ${event.action}`,
        occurredAt
      };
    });
}

function signalsFromAssessmentResults(
  results: AssessmentResultEvidence[],
  now: Date
): AdaptiveRiskSignal[] {
  return results.flatMap((result) => {
    const occurredAt = coerceDate(result.createdAt);
    const breakdown = asRecord(result.topicBreakdown);
    const entries = Object.entries(breakdown)
      .map(([topic, awarenessScore]) => [topic, asNumber(awarenessScore)] as const)
      .filter((entry): entry is readonly [string, number] => entry[1] !== null);

    if (entries.length === 0) {
      return [
        {
          source: "assessment",
          topic: "Baseline Awareness",
          score: clampScore(100 - result.score),
          weight: sourceBaseWeights.assessment * recencyMultiplier(occurredAt, now),
          reason: "Baseline assessment overall score.",
          occurredAt
        }
      ];
    }

    return entries.map(([topic, awarenessScore]) => ({
      source: "assessment" as const,
      topic: normalizeRiskTopic(topic),
      score: clampScore(100 - awarenessScore),
      weight: sourceBaseWeights.assessment * recencyMultiplier(occurredAt, now),
      reason: "Baseline assessment topic confidence.",
      occurredAt
    }));
  });
}

function signalsFromQuizAttempts(attempts: QuizAttemptEvidence[], now: Date): AdaptiveRiskSignal[] {
  return attempts.flatMap((attempt) => {
    const occurredAt = coerceDate(attempt.createdAt);
    const breakdown = asRecord(attempt.topicBreakdown);
    const primaryTopic = stringValue(breakdown.topic) ?? "Training Quiz";
    const baseRisk = clampScore(100 - attempt.score + (attempt.passed ? -5 : 10));
    const recency = recencyMultiplier(occurredAt, now);
    const signals: AdaptiveRiskSignal[] = [
      {
        source: "quiz",
        topic: normalizeRiskTopic(primaryTopic),
        score: baseRisk,
        weight: sourceBaseWeights.quiz * 0.75 * recency,
        reason: attempt.passed ? "Passed assigned quiz." : "Failed assigned quiz.",
        occurredAt
      }
    ];

    const weakTopics = attempt.weakTopics.length ? attempt.weakTopics : attempt.passed ? [] : [primaryTopic];

    for (const weakTopic of weakTopics) {
      signals.push({
        source: "quiz",
        topic: normalizeRiskTopic(weakTopic),
        score: clampScore(100 - attempt.score + 25),
        weight: sourceBaseWeights.quiz * recency,
        reason: "Quiz weak-topic signal.",
        occurredAt
      });
    }

    return signals;
  });
}

function signalsFromGameSessions(sessions: GameSessionEvidence[], now: Date): AdaptiveRiskSignal[] {
  return sessions
    .filter((session) => session.topic.trim().length > 0)
    .map((session) => {
      const occurredAt = coerceDate(session.completedAt);
      const mistakes = countMistakes(session.mistakes);
      const outcome = session.outcome.toUpperCase();
      const gameRiskSignals = extractGameRiskSignals(session.riskSignals);
      const signalDelta = gameRiskSignals.reduce((total, signal) => total + signal.delta, 0);
      const strongestSignal = [...gameRiskSignals].sort((left, right) => Math.abs(right.delta) - Math.abs(left.delta))[0];
      const baseRisk =
        outcome === "FAILED"
          ? 72
          : outcome === "ABANDONED"
            ? 58
            : Math.max(12, 38 - session.stars * 6);
      const scoreAdjustment = outcome === "PASSED" ? -Math.min(Math.floor(session.score / 500), 8) : 0;

      return {
        source: "game" as const,
        topic: normalizeRiskTopic(session.topic),
        score: clampScore(baseRisk + mistakes * 4 + scoreAdjustment + Math.max(-15, Math.min(15, signalDelta))),
        weight: sourceBaseWeights.game * recencyMultiplier(occurredAt, now),
        reason:
          strongestSignal?.reason ??
          (outcome === "PASSED"
              ? "Completed gameplay mission."
              : outcome === "FAILED"
                ? "Failed gameplay mission."
                : "Abandoned gameplay mission."),
        occurredAt
      };
    });
}

function countEvidence(signals: AdaptiveRiskSignal[]) {
  return signals.reduce<Record<RiskEvidenceSource, number>>(
    (counts, signal) => {
      counts[signal.source] += 1;
      return counts;
    },
    {
      assessment: 0,
      quiz: 0,
      game: 0,
      simulation: 0,
      stored_score: 0
    }
  );
}

function scoreConfidence(signals: AdaptiveRiskSignal[]) {
  const sourceCount = new Set(signals.map((signal) => signal.source)).size;

  if (signals.length === 0) return "none";
  if (sourceCount >= 3 && signals.length >= 6) return "high";
  if (sourceCount >= 2 && signals.length >= 3) return "medium";
  return "low";
}

function recencyMultiplier(date: Date | null, now: Date) {
  if (!date) return 0.8;

  const ageDays = Math.max(0, (now.getTime() - date.getTime()) / 86400000);

  if (ageDays <= 14) return 1;
  if (ageDays <= 45) return 0.85;
  if (ageDays <= 120) return 0.65;
  return 0.45;
}

function normalizeRiskTopic(topic: string) {
  const trimmed = topic.trim();
  const key = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

  return topicMap[key] ?? (trimmed || "General Awareness");
}

function countMistakes(value: unknown) {
  if (Array.isArray(value)) return value.length;

  const record = asRecord(value);
  const items = record.items;

  return Array.isArray(items) ? items.length : 0;
}

function extractGameRiskSignals(value: unknown) {
  const record = asRecord(value);
  const items = Array.isArray(record.items) ? record.items : Array.isArray(value) ? value : [];

  return items
    .map((item) => {
      const signal = asRecord(item);
      const delta = asNumber(signal.delta);
      const reason = stringValue(signal.reason);

      if (delta === null) return null;

      return {
        delta,
        reason
      };
    })
    .filter((signal): signal is { delta: number; reason: string | null } => Boolean(signal));
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function asNumber(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return value;
}

function stringValue(value: unknown) {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

function scoreSimulationAction(action: string) {
  const normalized = action.toUpperCase();

  if (normalized === "REPORTED" || normalized === "SAFE_CHOICE") return 12;
  if (normalized === "RISKY_CHOICE") return 68;
  if (normalized === "CLICKED_LINK") return 68;
  if (normalized === "SUBMITTED_CREDENTIALS") return 90;
  if (normalized === "IGNORED") return 54;

  return 45;
}

function coerceDate(value: Date | string | null | undefined) {
  if (value instanceof Date) return value;
  if (typeof value !== "string") return null;

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function clampScore(score: number) {
  return Math.max(0, Math.min(100, score));
}

function slugify(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
