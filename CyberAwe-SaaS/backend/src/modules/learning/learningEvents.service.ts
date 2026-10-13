import { LearningEventType, Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma.js";

const rushedQuizThresholdSeconds = 45;
const rushedGameThresholdSeconds = 30;
const rushedContentThresholdSeconds = 20;

export type RecordLearningEventInput = {
  tenantId: string;
  userId: string;
  eventType: LearningEventType;
  targetType?: string | null;
  targetId?: string | null;
  topic?: string | null;
  durationSeconds?: number | null;
  riskSignal?: string | null;
  metadata?: unknown;
};

export type LearningEventAnalyticsInput = {
  id: string;
  userId: string;
  eventType: string;
  targetType: string | null;
  targetId: string | null;
  topic: string | null;
  durationSeconds: number | null;
  riskSignal: string | null;
  metadata?: unknown;
  createdAt: Date | string;
  user?: {
    id: string;
    displayName: string;
    email: string;
    departmentId: string | null;
    department: {
      id: string;
      name: string;
    } | null;
  } | null;
};

export type PersonalizedLearningInsight = {
  id: string;
  title: string;
  detail: string;
  signal: string;
  priority: "high" | "medium" | "low" | "positive";
  topic: string;
  actionLabel: string;
};

export async function recordLearningEvent(input: RecordLearningEventInput) {
  return prisma.learningEvent.create({
    data: {
      tenantId: input.tenantId,
      userId: input.userId,
      eventType: input.eventType,
      targetType: input.targetType ?? null,
      targetId: input.targetId ?? null,
      topic: input.topic ?? null,
      durationSeconds: input.durationSeconds ?? null,
      riskSignal: input.riskSignal ?? null,
      metadata: input.metadata === undefined ? undefined : (input.metadata as Prisma.InputJsonValue)
    }
  });
}

export function getQuizSubmissionRiskSignal({
  durationSeconds,
  passed
}: {
  durationSeconds?: number | null;
  passed: boolean;
}) {
  if (durationSeconds && durationSeconds > 0 && durationSeconds < rushedQuizThresholdSeconds) {
    return "rushed_quiz_attempt";
  }

  return passed ? "quiz_passed" : "quiz_remediation_needed";
}

export function getSimulationActionRiskSignal(action: string) {
  if (action === "REPORTED" || action === "SAFE_CHOICE") return "secure_reporting_behavior";
  if (action === "RISKY_CHOICE") return "risky_simulation_choice";
  if (action === "SUBMITTED_CREDENTIALS") return "credential_submission";
  if (action === "CLICKED_LINK") return "clicked_simulated_link";
  return "ignored_suspicious_message";
}

export function getGameCompletionRiskSignal({
  outcome,
  mistakes,
  durationSeconds
}: {
  outcome: string;
  mistakes: number;
  durationSeconds?: number | null;
}) {
  if (durationSeconds && durationSeconds > 0 && durationSeconds < rushedGameThresholdSeconds) {
    return "rushed_game_attempt";
  }

  if (outcome === "PASSED" && mistakes === 0) return "clean_game_completion";
  if (outcome === "PASSED") return "game_passed";
  if (outcome === "FAILED") return "game_remediation_needed";
  return "game_abandoned";
}

export function getContentCompletionRiskSignal(durationSeconds?: number | null) {
  if (durationSeconds && durationSeconds > 0 && durationSeconds < rushedContentThresholdSeconds) {
    return "rushed_content_review";
  }

  return "content_completed";
}

export function buildBehaviorEvidenceAnalytics(events: LearningEventAnalyticsInput[]) {
  const eventTypeCounts = new Map<string, number>();
  const riskSignalCounts = new Map<string, number>();
  const learnerIds = new Set<string>();
  const durations = events
    .map((event) => event.durationSeconds)
    .filter((value): value is number => typeof value === "number" && value > 0);
  const departments = new Map<
    string,
    {
      departmentId: string | null;
      department: string;
      users: Set<string>;
      events: number;
      rushedAttempts: number;
      quizSubmissions: number;
      simulationActions: number;
      gameCompletions: number;
    }
  >();

  for (const event of events) {
    learnerIds.add(event.userId);
    eventTypeCounts.set(event.eventType, (eventTypeCounts.get(event.eventType) ?? 0) + 1);

    if (event.riskSignal) {
      riskSignalCounts.set(event.riskSignal, (riskSignalCounts.get(event.riskSignal) ?? 0) + 1);
    }

    const departmentId = event.user?.department?.id ?? event.user?.departmentId ?? null;
    const departmentKey = departmentId ?? "unassigned";
    const current = departments.get(departmentKey) ?? {
      departmentId,
      department: event.user?.department?.name ?? "Unassigned",
      users: new Set<string>(),
      events: 0,
      rushedAttempts: 0,
      quizSubmissions: 0,
      simulationActions: 0,
      gameCompletions: 0
    };

    current.users.add(event.userId);
    current.events += 1;
    current.rushedAttempts += isRushedLearningEvent(event) ? 1 : 0;
    current.quizSubmissions += event.eventType === LearningEventType.QUIZ_SUBMITTED ? 1 : 0;
    current.simulationActions += event.eventType === LearningEventType.SIMULATION_ACTION ? 1 : 0;
    current.gameCompletions += event.eventType === LearningEventType.GAME_COMPLETED ? 1 : 0;
    departments.set(departmentKey, current);
  }

  const eventCount = (eventType: LearningEventType) => eventTypeCounts.get(eventType) ?? 0;
  const averageDurationSeconds =
    durations.length === 0
      ? null
      : Math.round(durations.reduce((total, value) => total + value, 0) / durations.length);

  return {
    summary: {
      totalEvents: events.length,
      activeLearners: learnerIds.size,
      contentStarted: eventCount(LearningEventType.CONTENT_STARTED),
      contentCompleted: eventCount(LearningEventType.CONTENT_COMPLETED),
      quizOpened: eventCount(LearningEventType.QUIZ_OPENED),
      quizSubmitted: eventCount(LearningEventType.QUIZ_SUBMITTED),
      simulationsOpened: eventCount(LearningEventType.SIMULATION_OPENED),
      simulationActions: eventCount(LearningEventType.SIMULATION_ACTION),
      gamesStarted: eventCount(LearningEventType.GAME_STARTED),
      gameCompleted: eventCount(LearningEventType.GAME_COMPLETED),
      rushedAttempts: events.filter(isRushedLearningEvent).length,
      averageDurationSeconds
    },
    byEventType: Array.from(eventTypeCounts.entries())
      .map(([eventType, count]) => ({
        eventType,
        label: formatLearningEventType(eventType),
        count
      }))
      .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label)),
    riskSignals: Array.from(riskSignalCounts.entries())
      .map(([riskSignal, count]) => ({
        riskSignal,
        label: formatRiskSignal(riskSignal),
        count
      }))
      .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label))
      .slice(0, 8),
    departmentActivity: Array.from(departments.values())
      .map((department) => ({
        departmentId: department.departmentId,
        department: department.department,
        users: department.users.size,
        events: department.events,
        rushedAttempts: department.rushedAttempts,
        quizSubmissions: department.quizSubmissions,
        simulationActions: department.simulationActions,
        gameCompletions: department.gameCompletions
      }))
      .sort((left, right) => right.events - left.events || left.department.localeCompare(right.department))
      .slice(0, 8),
    recentEvents: [...events]
      .sort((left, right) => coerceLearningEventTime(right.createdAt) - coerceLearningEventTime(left.createdAt))
      .slice(0, 10)
      .map((event) => ({
        id: event.id,
        eventType: event.eventType,
        label: formatLearningEventType(event.eventType),
        learner: event.user?.displayName ?? "Unknown learner",
        email: event.user?.email ?? "",
        department: event.user?.department?.name ?? "Unassigned",
        topic: event.topic ?? "General Awareness",
        riskSignal: event.riskSignal,
        riskLabel: event.riskSignal ? formatRiskSignal(event.riskSignal) : null,
        durationSeconds: event.durationSeconds,
        createdAt: new Date(event.createdAt).toISOString()
      }))
  };
}

export function buildPersonalizedLearningInsights({
  learningEvents,
  quizAttempts,
  gameSessions,
  simulationEvents,
  openAssignments,
  highestRisk
}: {
  learningEvents: LearningEventAnalyticsInput[];
  quizAttempts: Array<{ score: number; passed: boolean; weakTopics: string[]; createdAt: Date | string }>;
  gameSessions: Array<{ topic: string; outcome: string; stars: number; score: number; completedAt: Date | string | null }>;
  simulationEvents: Array<{ action: string; topic: string; riskScore: number; createdAt: Date | string }>;
  openAssignments: Array<{ id: string; campaign: { name: string; dueDate: Date | null } }>;
  highestRisk: { topic: string; score: number } | null;
}) {
  const insights: PersonalizedLearningInsight[] = [];
  const recentEvents = [...learningEvents].sort(
    (left, right) => coerceLearningEventTime(right.createdAt) - coerceLearningEventTime(left.createdAt)
  );
  const rushedEvent = recentEvents.find(isRushedLearningEvent);
  const latestFailedQuiz = quizAttempts.find((attempt) => !attempt.passed);
  const latestFailedGame = gameSessions.find((session) => ["FAILED", "ABANDONED"].includes(session.outcome));
  const latestSimulationRisk = simulationEvents.find((event) => event.action !== "REPORTED");
  const latestReportedSimulation = simulationEvents.find((event) => event.action === "REPORTED");
  const contentCompleted = learningEvents.filter((event) => event.eventType === LearningEventType.CONTENT_COMPLETED).length;
  const latestOpenAssignment = openAssignments[0];

  if (rushedEvent) {
    insights.push({
      id: "slow-down-signal",
      title: "Slow down before submitting",
      detail: `${formatLearningEventType(rushedEvent.eventType)} was completed very quickly, so the engine marked it as a rushed attempt.`,
      signal: rushedEvent.riskSignal ?? "rushed_attempt",
      priority: "high",
      topic: rushedEvent.topic ?? highestRisk?.topic ?? "Awareness behavior",
      actionLabel: "Review the explanation before retrying"
    });
  }

  if (latestFailedQuiz) {
    insights.push({
      id: "quiz-remediation",
      title: "Revisit the quiz weak spots",
      detail: latestFailedQuiz.weakTopics.length
        ? `Weak topics captured: ${latestFailedQuiz.weakTopics.slice(0, 3).join(", ")}.`
        : `Latest quiz score was ${latestFailedQuiz.score}%, so the next path should reinforce the topic.`,
      signal: "quiz_remediation_needed",
      priority: "high",
      topic: latestFailedQuiz.weakTopics[0] ?? highestRisk?.topic ?? "Quiz awareness",
      actionLabel: "Open recommended module"
    });
  } else if (highestRisk) {
    insights.push({
      id: "highest-risk-focus",
      title: `Focus on ${highestRisk.topic}`,
      detail: `Your current risk score for this topic is ${highestRisk.score}/100, so CyberAw3h will prioritize related practice.`,
      signal: "highest_risk_topic",
      priority: highestRisk.score >= 60 ? "high" : "medium",
      topic: highestRisk.topic,
      actionLabel: "Follow adaptive path"
    });
  }

  if (latestSimulationRisk) {
    insights.push({
      id: "simulation-behavior",
      title: "Practice safer simulation response",
      detail: `${formatRiskSignal(getSimulationActionRiskSignal(latestSimulationRisk.action))} was captured in ${latestSimulationRisk.topic}.`,
      signal: getSimulationActionRiskSignal(latestSimulationRisk.action),
      priority: latestSimulationRisk.action === "SUBMITTED_CREDENTIALS" ? "high" : "medium",
      topic: latestSimulationRisk.topic,
      actionLabel: "Run another scenario"
    });
  } else if (latestReportedSimulation) {
    insights.push({
      id: "reporting-strength",
      title: "Strong reporting behavior",
      detail: `You reported a ${latestReportedSimulation.topic} simulation. That lowers the risk signal for this behavior.`,
      signal: "secure_reporting_behavior",
      priority: "positive",
      topic: latestReportedSimulation.topic,
      actionLabel: "Keep reporting suspicious messages"
    });
  }

  if (latestFailedGame) {
    insights.push({
      id: "game-replay",
      title: `Replay ${latestFailedGame.topic}`,
      detail: `The latest game outcome was ${latestFailedGame.outcome.toLowerCase()}, so another mission can improve the behavior signal.`,
      signal: "game_remediation_needed",
      priority: "medium",
      topic: latestFailedGame.topic,
      actionLabel: "Replay mission"
    });
  } else if (contentCompleted > 0) {
    insights.push({
      id: "learning-momentum",
      title: "Learning evidence is building",
      detail: `${contentCompleted} completed content event(s) are now part of your evidence trail.`,
      signal: "content_completed",
      priority: "positive",
      topic: highestRisk?.topic ?? "Training",
      actionLabel: "Continue next assignment"
    });
  }

  if (latestOpenAssignment) {
    insights.push({
      id: "open-assignment",
      title: `Finish ${latestOpenAssignment.campaign.name}`,
      detail: latestOpenAssignment.campaign.dueDate
        ? `This assignment is due ${latestOpenAssignment.campaign.dueDate.toLocaleDateString("en")}.`
        : "This assignment is still open in your training evidence trail.",
      signal: "open_campaign_assignment",
      priority: "medium",
      topic: highestRisk?.topic ?? "Assigned training",
      actionLabel: "Complete assignment"
    });
  }

  if (insights.length === 0) {
    insights.push({
      id: "evidence-baseline",
      title: "Start building your evidence trail",
      detail: "Complete a quiz, simulation, audio briefing, or game mission so the adaptive engine can personalize your path.",
      signal: "no_learning_events_yet",
      priority: "high",
      topic: "Baseline Awareness",
      actionLabel: "Start first activity"
    });
  }

  return dedupeInsights(insights).slice(0, 4);
}

function isRushedLearningEvent(event: LearningEventAnalyticsInput) {
  if (event.riskSignal?.includes("rushed")) return true;
  if (!event.durationSeconds || event.durationSeconds <= 0) return false;
  if (event.eventType === LearningEventType.QUIZ_SUBMITTED) return event.durationSeconds < rushedQuizThresholdSeconds;
  if (event.eventType === LearningEventType.GAME_COMPLETED) return event.durationSeconds < rushedGameThresholdSeconds;
  if (event.eventType === LearningEventType.CONTENT_COMPLETED) return event.durationSeconds < rushedContentThresholdSeconds;
  return false;
}

function dedupeInsights(insights: PersonalizedLearningInsight[]) {
  const seen = new Set<string>();
  return insights.filter((insight) => {
    if (seen.has(insight.id)) return false;
    seen.add(insight.id);
    return true;
  });
}

function coerceLearningEventTime(value: Date | string) {
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
}

function formatLearningEventType(eventType: string) {
  return eventType
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

function formatRiskSignal(signal: string) {
  return signal
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}
