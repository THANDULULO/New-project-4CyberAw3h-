import { z } from "zod";

export const GAME_LEARNING_CONTRACT_VERSION = "game-learning-contract-v1";

export const gameBehaviorAreas = [
  "credential_hygiene",
  "phishing_detection",
  "malware_handling",
  "data_protection",
  "incident_reporting",
  "access_control",
  "social_engineering"
] as const;

export const gameTelemetryEventTypes = [
  "TILE_MATCHED",
  "RISK_TILE_CLICKED",
  "LEVEL_RETRIED",
  "SECURE_CHOICE_SELECTED",
  "RISKY_CHOICE_SELECTED",
  "SECURE_ACTION_SELECTED",
  "RISKY_ACTION_SELECTED",
  "WARNING_IGNORED",
  "HINT_USED",
  "BOOSTER_USED",
  "OBJECTIVE_COMPLETED",
  "OBJECTIVE_FAILED",
  "MISTAKE_MADE",
  "MISSION_ABANDONED"
] as const;

export const gameTelemetryEventSchema = z.object({
  type: z.enum(gameTelemetryEventTypes),
  behavior: z.enum(gameBehaviorAreas).optional(),
  topic: z.string().trim().min(1).max(120).optional(),
  severity: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).default("LOW"),
  timestampOffsetMs: z.number().int().min(0).max(60 * 60 * 1000).default(0),
  details: z.record(z.unknown()).default({})
});

export const gameTelemetryEventsSchema = z.array(gameTelemetryEventSchema).max(150).default([]);

export type GameTelemetryEvent = z.infer<typeof gameTelemetryEventSchema>;

export type GameRiskSignal = {
  topic: string;
  delta: number;
  reason: string;
  behavior: (typeof gameBehaviorAreas)[number];
  eventType?: (typeof gameTelemetryEventTypes)[number];
};

export type GameLearningSummary = {
  schemaVersion: typeof GAME_LEARNING_CONTRACT_VERSION;
  behaviorSummary: Array<{
    behavior: (typeof gameBehaviorAreas)[number];
    events: number;
    riskDelta: number;
  }>;
  events: GameTelemetryEvent[];
  riskSignals: GameRiskSignal[];
};

export type GameLearningFeedback = {
  outcome: "PASSED" | "FAILED" | "ABANDONED";
  headline: string;
  summary: string;
  strengths: string[];
  mistakes: string[];
  behaviorArea: {
    key: (typeof gameBehaviorAreas)[number];
    label: string;
    riskDelta: number;
  };
  recommendedTraining: {
    title: string;
    topic: string;
    reason: string;
  };
};

export function getGameTelemetryEventImpact(event: GameTelemetryEvent) {
  return {
    delta: Math.round(telemetryDelta(event)),
    reason: reasonForEvent(event)
  };
}

export function buildGameLearningFeedback({
  stageTitle,
  stageTopic,
  outcome,
  stars,
  score,
  mistakes,
  summary
}: {
  stageTitle: string;
  stageTopic: string;
  outcome: "PASSED" | "FAILED" | "ABANDONED";
  stars: number;
  score: number;
  mistakes: number;
  summary: GameLearningSummary;
}): GameLearningFeedback {
  const primaryBehavior =
    [...summary.behaviorSummary].sort(
      (left, right) => Math.abs(right.riskDelta) + right.events - (Math.abs(left.riskDelta) + left.events)
    )[0] ?? {
      behavior: inferBehaviorArea(stageTopic),
      events: 0,
      riskDelta: 0
    };
  const strongestRisk = [...summary.riskSignals].sort((left, right) => right.delta - left.delta)[0];
  const strongestSecure = [...summary.riskSignals].sort((left, right) => left.delta - right.delta)[0];
  const behaviorLabel = labelBehaviorArea(primaryBehavior.behavior);
  const strengths = buildStrengths(outcome, stars, score, strongestSecure?.reason);
  const mistakeNotes = buildMistakeNotes(outcome, mistakes, strongestRisk?.reason);

  return {
    outcome,
    headline:
      outcome === "PASSED"
        ? stars >= 3
          ? "Excellent mission discipline"
          : "Mission cleared with useful learning signals"
        : outcome === "FAILED"
          ? "Mission failed, but the signal is useful"
          : "Mission abandoned before completion",
    summary:
      outcome === "PASSED"
        ? `You cleared ${stageTitle} with ${stars} star(s) and ${score} points. CyberAw3h lowered confidence risk where your choices showed secure behavior.`
        : outcome === "FAILED"
          ? `You did not clear ${stageTitle}. CyberAw3h captured the weak spots so the next practice can focus on ${stageTopic}.`
          : `You exited ${stageTitle}. Finish the mission next time so CyberAw3h can separate uncertainty from risky behavior.`,
    strengths,
    mistakes: mistakeNotes,
    behaviorArea: {
      key: primaryBehavior.behavior,
      label: behaviorLabel,
      riskDelta: primaryBehavior.riskDelta
    },
    recommendedTraining: {
      title: recommendedTrainingTitle(primaryBehavior.behavior, stageTopic),
      topic: stageTopic,
      reason:
        primaryBehavior.riskDelta > 0
          ? `Gameplay increased risk evidence for ${behaviorLabel}; replay this topic before moving deeper into the campaign.`
          : `Gameplay showed positive evidence for ${behaviorLabel}; reinforce it with a short module or simulation.`
    }
  };
}

export function buildGameLearningSummary({
  stageTopic,
  outcome,
  stars,
  mistakes,
  telemetryEvents
}: {
  stageTopic: string;
  outcome: "PASSED" | "FAILED" | "ABANDONED";
  stars: number;
  mistakes: number;
  telemetryEvents: GameTelemetryEvent[];
}): GameLearningSummary {
  const normalizedEvents = telemetryEvents.map((event) => ({
    ...event,
    topic: event.topic ?? stageTopic,
    behavior: event.behavior ?? inferBehaviorArea(event.topic ?? stageTopic)
  }));
  const riskSignals: GameRiskSignal[] = [
    ...outcomeSignals(stageTopic, outcome, stars, mistakes),
    ...telemetrySignals(normalizedEvents)
  ];
  const behaviorSummary = summarizeBehavior(normalizedEvents, riskSignals);

  return {
    schemaVersion: GAME_LEARNING_CONTRACT_VERSION,
    behaviorSummary,
    events: normalizedEvents,
    riskSignals
  };
}

export function inferBehaviorArea(topic: string): (typeof gameBehaviorAreas)[number] {
  const normalized = topic.toLowerCase();

  if (normalized.includes("phish") || normalized.includes("email") || normalized.includes("inbox")) {
    return "phishing_detection";
  }
  if (normalized.includes("credential") || normalized.includes("password") || normalized.includes("mfa")) {
    return "credential_hygiene";
  }
  if (normalized.includes("malware") || normalized.includes("device")) return "malware_handling";
  if (normalized.includes("data") || normalized.includes("privacy")) return "data_protection";
  if (normalized.includes("incident") || normalized.includes("report")) return "incident_reporting";
  if (normalized.includes("access") || normalized.includes("zero trust")) return "access_control";
  if (normalized.includes("social") || normalized.includes("urgency")) return "social_engineering";

  return "credential_hygiene";
}

function outcomeSignals(
  topic: string,
  outcome: "PASSED" | "FAILED" | "ABANDONED",
  stars: number,
  mistakes: number
): GameRiskSignal[] {
  const behavior = inferBehaviorArea(topic);
  const signals: GameRiskSignal[] = [];

  if (outcome === "FAILED") {
    signals.push({ topic, delta: 5, reason: "Failed gameplay mission", behavior });
  }

  if (outcome === "ABANDONED") {
    signals.push({ topic, delta: 2, reason: "Abandoned gameplay mission", behavior, eventType: "MISSION_ABANDONED" });
  }

  if (outcome === "PASSED") {
    signals.push({
      topic,
      delta: stars === 3 ? -6 : stars === 2 ? -3 : -1,
      reason: "Completed gameplay mission",
      behavior,
      eventType: "OBJECTIVE_COMPLETED"
    });
  }

  if (mistakes >= 3) {
    signals.push({ topic, delta: 3, reason: "Repeated gameplay mistakes", behavior, eventType: "MISTAKE_MADE" });
  }

  return signals;
}

function telemetrySignals(events: GameTelemetryEvent[]): GameRiskSignal[] {
  const aggregate = new Map<string, GameRiskSignal>();

  for (const event of events) {
    const { delta, reason } = getGameTelemetryEventImpact(event);
    if (delta === 0) continue;

    const topic = event.topic ?? "General Awareness";
    const behavior = event.behavior ?? inferBehaviorArea(topic);
    const key = `${topic}:${behavior}`;
    const current = aggregate.get(key) ?? {
      topic,
      delta: 0,
      reason: "Gameplay behavior telemetry",
      behavior,
      eventType: event.type
    };

    current.delta += delta;
    current.reason = strongestReason(current.reason, event) ?? reason;
    current.eventType = event.type;
    aggregate.set(key, current);
  }

  return Array.from(aggregate.values()).map((signal) => ({
    ...signal,
    delta: Math.max(-8, Math.min(12, signal.delta))
  }));
}

function telemetryDelta(event: GameTelemetryEvent) {
  const multiplier = severityMultiplier(event.severity);

  switch (event.type) {
    case "TILE_MATCHED":
      return 0;
    case "LEVEL_RETRIED":
      return 1;
    case "SECURE_ACTION_SELECTED":
    case "SECURE_CHOICE_SELECTED":
      return -2;
    case "OBJECTIVE_COMPLETED":
      return -3;
    case "BOOSTER_USED":
    case "HINT_USED":
      return 1;
    case "RISK_TILE_CLICKED":
      return 2 * multiplier;
    case "RISKY_ACTION_SELECTED":
    case "RISKY_CHOICE_SELECTED":
      return 4 * multiplier;
    case "WARNING_IGNORED":
      return 6 * multiplier;
    case "OBJECTIVE_FAILED":
      return 4 * multiplier;
    case "MISTAKE_MADE":
      return 3 * multiplier;
    case "MISSION_ABANDONED":
      return 2;
    default:
      return 0;
  }
}

function severityMultiplier(severity: GameTelemetryEvent["severity"]) {
  if (severity === "CRITICAL") return 2;
  if (severity === "HIGH") return 1.5;
  if (severity === "MEDIUM") return 1.2;
  return 1;
}

function strongestReason(current: string, event: GameTelemetryEvent) {
  if (current === "Ignored a gameplay warning signal") return current;
  if (current === "Selected a risky gameplay choice" && event.type !== "WARNING_IGNORED") return current;
  if (
    current === "Failed a behavior objective" &&
    !["WARNING_IGNORED", "RISKY_ACTION_SELECTED", "RISKY_CHOICE_SELECTED"].includes(event.type)
  ) {
    return current;
  }

  if (event.type === "WARNING_IGNORED") return "Ignored a gameplay warning signal";
  if (event.type === "RISKY_ACTION_SELECTED" || event.type === "RISKY_CHOICE_SELECTED") return "Selected a risky gameplay choice";
  if (event.type === "RISK_TILE_CLICKED") return "Interacted with a risk-marked gameplay object";
  if (event.type === "OBJECTIVE_FAILED") return "Failed a behavior objective";
  if (event.type === "OBJECTIVE_COMPLETED") return "Completed a behavior objective";
  if (event.type === "SECURE_ACTION_SELECTED" || event.type === "SECURE_CHOICE_SELECTED") {
    return "Selected a secure gameplay choice";
  }
  if (event.type === "LEVEL_RETRIED") return "Repeated a gameplay level";
  return current;
}

function reasonForEvent(event: GameTelemetryEvent) {
  if (event.type === "TILE_MATCHED") return "Matched gameplay tiles";
  if (event.type === "HINT_USED") return "Used gameplay hint";
  if (event.type === "BOOSTER_USED") return "Used gameplay booster";
  if (event.type === "MISSION_ABANDONED") return "Abandoned gameplay mission";
  if (event.type === "MISTAKE_MADE") return "Made repeated gameplay mistake";
  return strongestReason("Gameplay behavior telemetry", event);
}

function summarizeBehavior(events: GameTelemetryEvent[], signals: GameRiskSignal[]) {
  return gameBehaviorAreas
    .map((behavior) => ({
      behavior,
      events: events.filter((event) => event.behavior === behavior).length,
      riskDelta: signals
        .filter((signal) => signal.behavior === behavior)
        .reduce((total, signal) => total + signal.delta, 0)
    }))
    .filter((summary) => summary.events > 0 || summary.riskDelta !== 0);
}

function buildStrengths(
  outcome: "PASSED" | "FAILED" | "ABANDONED",
  stars: number,
  score: number,
  strongestReason?: string
) {
  const strengths: string[] = [];

  if (outcome === "PASSED") {
    strengths.push(stars >= 3 ? "Cleared the mission with high accuracy." : "Completed the mission objective.");
  }

  if (score >= 1200) {
    strengths.push("Built enough score momentum for meaningful progress.");
  }

  if (strongestReason && strongestReason.includes("secure")) {
    strengths.push(strongestReason);
  }

  return strengths.length ? strengths.slice(0, 3) : ["Created a usable learning signal for your next recommendation."];
}

function buildMistakeNotes(outcome: "PASSED" | "FAILED" | "ABANDONED", mistakes: number, strongestReason?: string) {
  const notes: string[] = [];

  if (outcome === "ABANDONED") {
    notes.push("The mission ended before CyberAw3h could fully measure the behavior.");
  }

  if (mistakes > 0) {
    notes.push(`${mistakes} mistake${mistakes === 1 ? "" : "s"} created extra risk evidence.`);
  }

  if (strongestReason && !strongestReason.includes("Completed")) {
    notes.push(strongestReason);
  }

  return notes.length ? notes.slice(0, 3) : ["No major mistakes were detected in this mission."];
}

export function labelBehaviorArea(behavior: (typeof gameBehaviorAreas)[number]) {
  return behavior
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function recommendedTrainingTitle(behavior: (typeof gameBehaviorAreas)[number], topic: string) {
  const titles: Record<(typeof gameBehaviorAreas)[number], string> = {
    credential_hygiene: "Credential hygiene micro-module",
    phishing_detection: "Phishing decision practice",
    malware_handling: "Malware handling refresher",
    data_protection: "Data protection checkpoint",
    incident_reporting: "Incident reporting drill",
    access_control: "Access control practice",
    social_engineering: "Social engineering pressure drill"
  };

  return titles[behavior] ?? `${topic} refresher`;
}
