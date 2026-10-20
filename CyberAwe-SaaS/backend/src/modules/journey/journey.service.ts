import { CampaignStatus, ContentStatus, GameOutcome, LearningEventType, SimulationAction } from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import {
  CORE_TOPICS,
  type CoreTopicKey,
  resolveCoreTopicKey,
  resolveCoreTopicKeys
} from "../learning/coreTopics.js";
import { RECOMMENDED_RISK_THRESHOLD } from "../training/learnVideoRanking.js";

// The guided path a learner follows: baseline > eLearning > cyber game > quiz
// > simulation - learn it (eLearning, then the game as a second, hands-on way
// to practise the same awareness), then prove it (the quiz tests knowledge,
// the simulation tests it for real). It is guidance, never a lock: every
// stage stays reachable, the journey just says where to go next and which
// core topic to revisit when something went wrong. A stage the admin has not
// set up yet (no quiz assigned, no simulation pushed) is reported as
// "unavailable" and skipped when picking the next step.

export const JOURNEY_STAGES = ["baseline", "elearning", "game", "quiz", "simulation"] as const;
export type JourneyStageId = (typeof JOURNEY_STAGES)[number];
export type JourneyStageStatus = "done" | "in_progress" | "not_started" | "unavailable";

// Levels cleared in the game before the stage counts as done. One level is a
// taste, not a habit.
export const GAME_DONE_PASSED_LEVELS = 3;

export type JourneyInput = {
  baselineCompleted: boolean;
  riskScores: Array<{ topic: string; score: number }>;
  // Every core topic the learner has opened content for in the Learn
  // library at least once - checked against the recommended topic to decide
  // whether eLearning counts as done, the same "visited it" bar the game
  // uses for a level (see GAME_DONE_PASSED_LEVELS), not a completion test.
  elearning: { viewedTopicKeys: CoreTopicKey[] };
  quiz: {
    assigned: number;
    completed: number;
    attempted: number;
    nextAssignmentId: string | null;
    weakTopics: string[];
  };
  game: { completedSessions: number; passedSessions: number; weakTopics: string[] };
  // The Simulation Lab has one scenario per core topic; the step is how many of the
  // topics that have a scenario the learner has practised.
  simulation: { topicsAvailable: number; topicsPracticed: number; weakTopics: string[] };
};

export type JourneyStage = {
  id: JourneyStageId;
  label: string;
  status: JourneyStageStatus;
  path: string;
  detail: string;
  // Core topics this stage showed a weakness in; drives its "review" links.
  reviewTopicKeys: CoreTopicKey[];
};

export type JourneyTopic = {
  key: CoreTopicKey;
  label: string;
  description: string;
  riskScore: number | null;
  needsWork: boolean;
  weakInStages: JourneyStageId[];
  learnPath: string;
};

export type Journey = {
  stages: JourneyStage[];
  nextStage: JourneyStageId | null;
  skippedStages: JourneyStageId[];
  topics: JourneyTopic[];
  recommendedTopicKey: CoreTopicKey | null;
  completed: boolean;
};

// The single baseline topic the learner scored worst on, or null with no
// baseline evidence yet. Used to steer "next quiz" toward something actually
// relevant instead of just whichever assignment is oldest.
export function pickWeakestRiskTopic(riskScores: Array<{ topic: string; score: number }>): string | null {
  if (riskScores.length === 0) return null;
  return riskScores.reduce((worst, risk) => (risk.score > worst.score ? risk : worst)).topic;
}

// Which still-open quiz assignment counts as "next": prefers one whose
// module topic matches the learner's weakest baseline topic, over just the
// oldest one assigned (`assignments` must already be in the order "next"
// should fall back to, i.e. oldest-assigned first). New users get campaigns
// auto-assigned by department/role match alone (autoAssignActiveCampaigns),
// with no idea yet what they're actually weak at — without this, "next
// quiz" is just whichever campaign happened to be running first, not the
// one that's actually relevant to them. Falls back to the oldest open
// assignment exactly as before when there's no baseline yet or no topic
// match, so a learner with no risk evidence sees the same behavior as today.
export function pickNextAssignmentId(
  assignments: Array<{ id: string; completedAt: Date | null; moduleTopic: string | null }>,
  weakestTopicKey: CoreTopicKey | null
): string | null {
  let oldestOpenAssignmentId: string | null = null;

  for (const assignment of assignments) {
    if (assignment.completedAt) continue;
    if (!oldestOpenAssignmentId) oldestOpenAssignmentId = assignment.id;
    if (weakestTopicKey && assignment.moduleTopic && resolveCoreTopicKey(assignment.moduleTopic) === weakestTopicKey) {
      return assignment.id;
    }
  }

  return oldestOpenAssignmentId;
}

const STAGE_LABELS: Record<JourneyStageId, string> = {
  baseline: "Baseline check",
  elearning: "eLearning",
  quiz: "Quiz",
  game: "Cyber game",
  simulation: "Simulation"
};

function toTopicKeys(topics: string[]): CoreTopicKey[] {
  const keys = new Set<CoreTopicKey>();
  for (const topic of topics) {
    for (const key of resolveCoreTopicKeys(topic)) keys.add(key);
  }
  return CORE_TOPICS.map((topic) => topic.key).filter((key) => keys.has(key));
}

export function buildJourney(input: JourneyInput): Journey {
  const riskByKey = new Map<CoreTopicKey, number>();
  for (const risk of input.riskScores) {
    for (const key of resolveCoreTopicKeys(risk.topic)) {
      const existing = riskByKey.get(key);
      if (existing === undefined || risk.score > existing) riskByKey.set(key, risk.score);
    }
  }
  const needsWorkKeys = CORE_TOPICS.map((topic) => topic.key).filter(
    (key) => (riskByKey.get(key) ?? -1) >= RECOMMENDED_RISK_THRESHOLD
  );

  const quizWeak = toTopicKeys(input.quiz.weakTopics);
  const gameWeak = toTopicKeys(input.game.weakTopics);
  const simulationWeak = toTopicKeys(input.simulation.weakTopics);

  const quizStatus: JourneyStageStatus =
    input.quiz.assigned === 0
      ? "unavailable"
      : input.quiz.completed >= input.quiz.assigned
        ? "done"
        : input.quiz.attempted > 0 || input.quiz.completed > 0
          ? "in_progress"
          : "not_started";
  const gameStatus: JourneyStageStatus =
    input.game.passedSessions >= GAME_DONE_PASSED_LEVELS
      ? "done"
      : input.game.completedSessions > 0
        ? "in_progress"
        : "not_started";
  const simulationStatus: JourneyStageStatus =
    input.simulation.topicsAvailable === 0
      ? "unavailable"
      : input.simulation.topicsPracticed >= input.simulation.topicsAvailable
        ? "done"
        : input.simulation.topicsPracticed > 0
          ? "in_progress"
          : "not_started";

  const baselineStage: JourneyStage = {
    id: "baseline",
    label: STAGE_LABELS.baseline,
    status: input.baselineCompleted ? "done" : "not_started",
    path: "/app/baseline",
    detail: input.baselineCompleted
      ? needsWorkKeys.length
        ? `${needsWorkKeys.length} topic${needsWorkKeys.length === 1 ? "" : "s"} to work on`
        : "Strong start across every topic"
      : "A quick check so we can focus your training",
    reviewTopicKeys: needsWorkKeys
  };
  const quizStage: JourneyStage = {
    id: "quiz",
    label: STAGE_LABELS.quiz,
    status: quizStatus,
    path: input.quiz.nextAssignmentId ? `/app/training/${input.quiz.nextAssignmentId}/quiz` : "/app/training",
    detail:
      quizStatus === "unavailable" ? "No quiz assigned yet" : `${input.quiz.completed} of ${input.quiz.assigned} passed`,
    reviewTopicKeys: quizWeak
  };
  const gameStage: JourneyStage = {
    id: "game",
    label: STAGE_LABELS.game,
    status: gameStatus,
    path: "/app/game",
    detail: `${Math.min(input.game.passedSessions, GAME_DONE_PASSED_LEVELS)} of ${GAME_DONE_PASSED_LEVELS} levels cleared`,
    reviewTopicKeys: gameWeak
  };
  const simulationStage: JourneyStage = {
    id: "simulation",
    label: STAGE_LABELS.simulation,
    status: simulationStatus,
    path: "/app/simulations",
    detail:
      simulationStatus === "unavailable"
        ? "No simulations available yet"
        : `${input.simulation.topicsPracticed} of ${input.simulation.topicsAvailable} topics practised`,
    reviewTopicKeys: simulationWeak
  };

  // The recommended topic has to be known before the eLearning stage can be
  // built (its status is "has the learner opened THAT topic's content yet"),
  // but the recommendation itself comes from where every OTHER stage says
  // the learner is weak - so it's computed from the other four stages first.
  // eLearning deliberately contributes no weakness signal of its own (it's a
  // recommendation to go learn the already-identified topic, not an
  // assessment), so leaving it out of this pass doesn't change what gets
  // recommended.
  const coreStages = [baselineStage, quizStage, gameStage, simulationStage];
  const weakInStages = (key: CoreTopicKey) =>
    coreStages.filter((stage) => stage.reviewTopicKeys.includes(key)).map((stage) => stage.id);

  const topics: JourneyTopic[] = CORE_TOPICS.map((topic) => ({
    key: topic.key,
    label: topic.label,
    description: topic.description,
    riskScore: riskByKey.get(topic.key) ?? null,
    needsWork: needsWorkKeys.includes(topic.key),
    weakInStages: weakInStages(topic.key),
    learnPath: `/app/learn/${topic.key}`
  })).sort((left, right) => {
    const leftHot = left.needsWork || left.weakInStages.length > 0;
    const rightHot = right.needsWork || right.weakInStages.length > 0;
    if (leftHot !== rightHot) return leftHot ? -1 : 1;
    return (right.riskScore ?? -1) - (left.riskScore ?? -1) || right.weakInStages.length - left.weakInStages.length;
  });

  const first = topics[0];
  const recommendedTopicKey = first && (first.needsWork || first.weakInStages.length > 0) ? first.key : null;

  // With nothing specific recommended (a clean baseline, or no baseline
  // evidence at all), there's nothing for this stage to check off - treated
  // as "unavailable" and skipped, the same way quiz/simulation report
  // "nothing to do here yet" rather than sitting not_started forever.
  const elearningViewed = recommendedTopicKey !== null && input.elearning.viewedTopicKeys.includes(recommendedTopicKey);
  const elearningStatus: JourneyStageStatus =
    recommendedTopicKey === null ? "unavailable" : elearningViewed ? "done" : "not_started";
  const elearningStage: JourneyStage = {
    id: "elearning",
    label: STAGE_LABELS.elearning,
    status: elearningStatus,
    path: recommendedTopicKey ? `/app/learn/${recommendedTopicKey}` : "/app/learn",
    detail:
      elearningStatus === "unavailable"
        ? "Nothing specific recommended yet"
        : elearningViewed
          ? "Reviewed your recommended topic"
          : `Worth a look: ${CORE_TOPICS.find((topic) => topic.key === recommendedTopicKey)?.label ?? "your recommended topic"}`,
    reviewTopicKeys: []
  };

  const stages: JourneyStage[] = [baselineStage, elearningStage, gameStage, quizStage, simulationStage];

  // Next step: the first stage, in order, that is not finished and is actually
  // available. A stage that is not available yet is skipped, not waited on.
  const nextStage = stages.find((stage) => stage.status !== "done" && stage.status !== "unavailable")?.id ?? null;
  const skippedStages = stages
    .filter((stage) => stage.status === "unavailable")
    .map((stage) => stage.id)
    .filter((id) => nextStage === null || JOURNEY_STAGES.indexOf(id) < JOURNEY_STAGES.indexOf(nextStage));

  return {
    stages,
    nextStage,
    skippedStages,
    topics,
    recommendedTopicKey,
    completed:
      stages.every((stage) => stage.status === "done" || stage.status === "unavailable") &&
      stages.some((stage) => stage.status === "done")
  };
}

export async function getJourney(tenantId: string, userId: string): Promise<Journey> {
  const [
    baseline,
    riskScores,
    viewedLearnEvents,
    assignments,
    gameSessions,
    simulationAttempts,
    simulationTemplates,
    simulationEvents
  ] = await Promise.all([
    prisma.assessmentResult.findFirst({ where: { tenantId, userId }, select: { id: true } }),
    prisma.riskScore.findMany({ where: { tenantId, userId }, select: { topic: true, score: true } }),
    // Every topic the learner has opened Learn content for at least once -
    // logged by LearnPage on arrival, whether or not anything played.
    prisma.learningEvent.findMany({
      where: { tenantId, userId, eventType: LearningEventType.CONTENT_STARTED, topic: { not: null } },
      select: { topic: true }
    }),
    prisma.campaignAssignment.findMany({
      where: {
        tenantId,
        userId,
        campaign: { contentModuleId: { not: null }, contentModule: { status: ContentStatus.PUBLISHED } }
      },
      orderBy: { assignedAt: "asc" },
      select: {
        id: true,
        completedAt: true,
        campaign: { select: { contentModule: { select: { topic: true } } } },
        quizAttempts: { orderBy: { createdAt: "desc" }, select: { passed: true, weakTopics: true } }
      }
    }),
    prisma.gameSession.findMany({
      where: { tenantId, userId, completedAt: { not: null } },
      orderBy: { completedAt: "desc" },
      take: 60,
      select: { topic: true, outcome: true }
    }),
    // Every scenario the learner has finished, with the topic it practises.
    prisma.simulationAttempt.findMany({
      where: { tenantId, userId, completedAt: { not: null } },
      select: { template: { select: { topic: true, topicKey: true } } }
    }),
    // Every scenario they could do: published platform scenarios plus their workspace's own.
    prisma.simulationTemplate.findMany({
      where: { status: ContentStatus.PUBLISHED, OR: [{ tenantId }, { isPlatform: true }] },
      select: { topic: true, topicKey: true }
    }),
    prisma.simulationEvent.findMany({
      where: {
        tenantId,
        userId,
        action: { in: [SimulationAction.CLICKED_LINK, SimulationAction.SUBMITTED_CREDENTIALS] }
      },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: { topic: true }
    })
  ]);

  // Quiz: the latest failed attempt on a still-open assignment names the
  // topics to revisit (passing it completes the assignment and clears them).
  const weakestTopicKey = resolveCoreTopicKey(pickWeakestRiskTopic(riskScores) ?? "");

  const quizWeakTopics: string[] = [];
  for (const assignment of assignments) {
    const latest = assignment.quizAttempts[0];
    if (latest && !latest.passed && !assignment.completedAt) {
      quizWeakTopics.push(...latest.weakTopics);
      const moduleTopic = assignment.campaign.contentModule?.topic;
      if (moduleTopic) quizWeakTopics.push(moduleTopic);
    }
  }
  const nextAssignmentId = pickNextAssignmentId(
    assignments.map((assignment) => ({
      id: assignment.id,
      completedAt: assignment.completedAt,
      moduleTopic: assignment.campaign.contentModule?.topic ?? null
    })),
    weakestTopicKey
  );

  // Game: a failed level only counts as a weak spot while that core topic has
  // not since been passed.
  const passedGameTopics = new Set(
    gameSessions
      .filter((session) => session.outcome === GameOutcome.PASSED)
      .map((session) => resolveCoreTopicKey(session.topic))
  );
  const gameWeakTopics = gameSessions
    .filter((session) => session.outcome === GameOutcome.FAILED)
    .filter((session) => {
      const key = resolveCoreTopicKey(session.topic);
      return !key || !passedGameTopics.has(key);
    })
    .map((session) => session.topic);

  // Simulations: which core topics have a scenario, and which of those they have finished.
  const topicOf = (template: { topic: string; topicKey: string | null }) =>
    template.topicKey ?? resolveCoreTopicKey(template.topic);
  const topicsAvailable = new Set(simulationTemplates.map(topicOf).filter(Boolean));
  const topicsPracticed = new Set(
    simulationAttempts.map((attempt) => topicOf(attempt.template)).filter((key) => key && topicsAvailable.has(key))
  );

  const viewedTopicKeys = Array.from(
    new Set(viewedLearnEvents.flatMap((event) => resolveCoreTopicKeys(event.topic)))
  );

  return buildJourney({
    baselineCompleted: Boolean(baseline),
    riskScores,
    elearning: { viewedTopicKeys },
    quiz: {
      assigned: assignments.length,
      completed: assignments.filter((assignment) => assignment.completedAt).length,
      attempted: assignments.filter((assignment) => assignment.quizAttempts.length > 0).length,
      nextAssignmentId,
      weakTopics: quizWeakTopics
    },
    game: {
      completedSessions: gameSessions.filter((session) => session.outcome !== GameOutcome.ABANDONED).length,
      passedSessions: gameSessions.filter((session) => session.outcome === GameOutcome.PASSED).length,
      weakTopics: gameWeakTopics
    },
    simulation: {
      topicsAvailable: topicsAvailable.size,
      topicsPracticed: topicsPracticed.size,
      weakTopics: simulationEvents.map((event) => event.topic)
    }
  });
}

// ---- Admin view: which of the five core topics have quiz material ----------
// The quiz stage only works when an admin has published content and assigned it
// in a campaign. This tells them, topic by topic, where that hasn't happened
// yet, so a learner is not sent to a quiz step that doesn't exist.

export type TopicCoverageStatus = "covered" | "ready" | "missing";

export type TopicCoverage = {
  key: CoreTopicKey;
  label: string;
  status: TopicCoverageStatus;
  publishedModules: number;
  activeCampaigns: number;
  assignedLearners: number;
};

export function buildTopicCoverage(input: {
  modules: Array<{ topic: string }>;
  campaigns: Array<{ topic: string | null; assignmentCount: number }>;
}): TopicCoverage[] {
  return CORE_TOPICS.map((topic) => {
    const publishedModules = input.modules.filter((module) => resolveCoreTopicKey(module.topic) === topic.key).length;
    const campaigns = input.campaigns.filter((campaign) => resolveCoreTopicKey(campaign.topic) === topic.key);
    const activeCampaigns = campaigns.length;
    const assignedLearners = campaigns.reduce((total, campaign) => total + campaign.assignmentCount, 0);

    return {
      key: topic.key,
      label: topic.label,
      status: activeCampaigns > 0 ? "covered" : publishedModules > 0 ? "ready" : "missing",
      publishedModules,
      activeCampaigns,
      assignedLearners
    };
  });
}

export async function getTopicCoverage(tenantId: string): Promise<TopicCoverage[]> {
  const [modules, campaigns] = await Promise.all([
    prisma.contentModule.findMany({
      where: { status: ContentStatus.PUBLISHED, OR: [{ tenantId }, { isPlatform: true }] },
      select: { topic: true }
    }),
    prisma.campaign.findMany({
      where: { tenantId, status: CampaignStatus.ACTIVE, contentModuleId: { not: null } },
      select: { contentModule: { select: { topic: true } }, _count: { select: { assignments: true } } }
    })
  ]);

  return buildTopicCoverage({
    modules,
    campaigns: campaigns.map((campaign) => ({
      topic: campaign.contentModule?.topic ?? null,
      assignmentCount: campaign._count.assignments
    }))
  });
}
