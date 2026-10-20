import { GameOutcome, Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { canonicalBaselineTopics } from "../learning/coreTopics.js";
import { RECOMMENDED_RISK_THRESHOLD } from "../training/learnVideoRanking.js";
import {
  buildGameLearningSummary,
  gameTelemetryEventsSchema,
  getGameTelemetryEventImpact
} from "./gameLearningContract.js";

export const startGameSessionSchema = z.object({
  stageId: z.string().min(1)
});

export const completeGameSessionSchema = z.object({
  sessionId: z.string().min(1),
  outcome: z.enum(["PASSED", "FAILED", "ABANDONED"]),
  clientScore: z.number().int().min(0).max(5000).default(0),
  movesUsed: z.number().int().min(0).max(500).default(0),
  timeTaken: z.number().int().min(0).max(60 * 60).default(0),
  boostersUsed: z.array(z.string().trim().min(1).max(80)).max(10).default([]),
  mistakes: z.array(z.record(z.unknown())).max(100).default([]),
  telemetryEvents: gameTelemetryEventsSchema
});

export type StartGameSessionInput = z.infer<typeof startGameSessionSchema>;
export type CompleteGameSessionInput = z.infer<typeof completeGameSessionSchema>;
export type GameCompletionIntegrityIssue = {
  field: "timeTaken" | "movesUsed" | "telemetryEvents" | "completedAt";
  message: string;
};
export type GameCoachingFeedback = {
  summary: string;
  microLesson: {
    title: string;
    durationSeconds: number;
    bullets: string[];
    retryPrompt: string;
  };
  mistakeInsights: Array<{
    type: string;
    title: string;
    detail: string;
    severity: "LOW" | "MEDIUM" | "HIGH";
  }>;
  adaptiveNextStep: {
    label: string;
    reason: string;
    difficulty: "EASIER_RETRY" | "SAME_RETRY" | "NEXT_MISSION" | "ADVANCED_CHALLENGE";
  };
  rolePractice: Array<{
    role: string;
    scenario: string;
  }>;
  teamSignal: {
    label: string;
    metric: string;
  };
};
export const gameLeaderboardQuerySchema = z.object({
  scope: z.enum(["global", "department"]).default("global"),
  period: z.enum(["weekly", "monthly", "all"]).default("weekly")
});
export type GameLeaderboardQuery = z.infer<typeof gameLeaderboardQuerySchema>;

export async function getGameProfile(tenantId: string, userId: string) {
  const chipState = await reconcileCyberChips(tenantId, userId);
  const [user, completedSessions, recentSessions] = await Promise.all([
    prisma.user.findFirstOrThrow({
      where: { id: userId, tenantId },
      select: {
        xp: true,
        cyberChips: true,
        lastCyberChipRegeneratedAt: true,
        tenant: {
          select: {
            maxCyberChips: true,
            cyberChipRegenMinutes: true
          }
        }
      }
    }),
    prisma.gameSession.findMany({
      where: { tenantId, userId, completedAt: { not: null } },
      select: { stageId: true, stars: true }
    }),
    prisma.gameSession.findMany({
      where: { tenantId, userId, completedAt: { not: null } },
      orderBy: { createdAt: "desc" },
      take: 20,
      include: { stage: true }
    })
  ]);

  const stars = completedSessions.reduce<Record<string, number>>((acc, session) => {
    if (session.stageId) {
      acc[session.stageId] = Math.max(acc[session.stageId] ?? 0, session.stars);
    }
    return acc;
  }, {});

  return {
    xp: user.xp,
    chips: chipState.chips,
    maxChips: user.tenant.maxCyberChips,
    regenIntervalMinutes: user.tenant.cyberChipRegenMinutes,
    nextRegenerationAt: chipState.nextRegenerationAt,
    stars,
    completedSessions: completedSessions.length,
    recentSessions
  };
}

export async function getCyberChips(tenantId: string, userId: string) {
  return reconcileCyberChips(tenantId, userId);
}

export async function getGameStages(tenantId: string, userId: string) {
  const [rawStages, sessions, user, passedQuizEvidence, riskScores, assignedCampaignTopics] = await Promise.all([
    prisma.gameStage.findMany({
      where: {
        OR: [{ isPlatform: true }, { tenantId }]
      },
      orderBy: [{ world: "asc" }, { levelNumber: "asc" }, { isPlatform: "asc" }, { createdAt: "asc" }]
    }),
    prisma.gameSession.findMany({
      where: { tenantId, userId, completedAt: { not: null } },
      select: { stageId: true, stars: true, score: true }
    }),
    prisma.user.findFirstOrThrow({
      where: { id: userId, tenantId },
      select: {
        institutionCategory: true,
        department: {
          select: {
            name: true
          }
        },
        roleAssignments: {
          select: {
            role: true
          }
        }
      }
    }),
    getPassedQuizEvidence(tenantId, userId),
    prisma.riskScore.findMany({ where: { tenantId, userId }, select: { topic: true, score: true } }),
    getAssignedCampaignTopics(tenantId, userId)
  ]);
  const { passedQuizTopics, passedContentModuleIds } = passedQuizEvidence;
  const stages = dedupeGameStages(rawStages, tenantId);
  const audienceSegments = getGameAudienceSegmentsForUser(user);
  const playableStagesDefaultOrder = stages.filter(
    (stage) =>
      !isLegacyAdaptiveStage(stage) &&
      !isMatchSecuritySymbolsStage(stage.objectives) &&
      isStageVisibleForAudience(stage.objectives, audienceSegments)
  );

  // Worlds are reordered per user, highest personal risk first, instead of
  // everyone playing the same fixed (accidentally alphabetical) world
  // sequence. A brand-new user with no risk evidence yet just keeps the
  // original order as a stable fallback.
  const worldRisk = rankWorldsByRisk(playableStagesDefaultOrder, riskScores);
  const playableStages = orderStagesByWorldRank(playableStagesDefaultOrder, worldRisk.worldRank);
  const recommendedWorld = worldRisk.recommendedWorld;

  const bestByStage = sessions.reduce<Record<string, { stars: number; score: number }>>((acc, session) => {
    if (!session.stageId) return acc;
    const current = acc[session.stageId];
    if (!current || session.stars > current.stars || session.score > current.score) {
      acc[session.stageId] = { stars: session.stars, score: session.score };
    }
    return acc;
  }, {});

  const gates = computeWorldGatedUnlocks(
    playableStages.map((stage) => ({
      id: stage.id,
      world: stage.world,
      stars: bestByStage[stage.id]?.stars ?? 0,
      isRoleDrill: Boolean(getStageAudienceRole(stage.objectives))
    }))
  );

  return playableStages.map((stage, index) => {
    const audienceRole = getStageAudienceRole(stage.objectives);
    const gate = gates[index];
    // A world can also open early when an admin has assigned the user an
    // active campaign covering one of that world's topics — practising the
    // thing you're currently being trained on shouldn't wait on star-gate
    // order.
    const unlockedByCampaign = !gate.unlocked && assignedCampaignTopics.has(normalizeTopic(stage.topic));

    return {
      ...stage,
      audienceRole,
      best: bestByStage[stage.id] ?? { stars: 0, score: 0 },
      unlocked: gate.unlocked || unlockedByCampaign,
      unlockedByCampaign,
      worldGatePending: gate.worldGatePending,
      worldProgress: gate.worldProgress,
      relatedQuizPassed: isRelatedQuizPassed(stage, passedQuizTopics, passedContentModuleIds),
      isRecommendedZone: recommendedWorld !== null && stage.world === recommendedWorld
    };
  });
}

// Same threshold learnVideoRanking.ts uses for its "recommended" badge, kept
// equal on purpose so the game's recommended zone never disagrees with what
// the Learn library or the baseline result screen already told the learner.
const RECOMMENDED_ZONE_RISK_THRESHOLD = RECOMMENDED_RISK_THRESHOLD;

// Ranks each world by the learner's own risk evidence: the highest risk
// score among any topic that world actually teaches. Worlds mix topics
// today (e.g. "Department Elite" covers finance fraud, HR data breaches and
// privilege management), so this matches on any of a world's topics rather
// than assuming one topic per world.
// The baseline assessment only ever produces risk scores under these five
// exact names. Most zone topics are far more specific ("SMS Phishing",
// "Network Lateral Movement", "Password Spray and Credential Attack") and
// will never equal one of them — checked against the real seed data, and
// an exact-match-only version of this function could only ever recommend
// 3 of the 8 zones (the only ones containing a literally exact topic
// name). This classifies a zone topic into whichever baseline categories
// it's actually about, so a risk score on "Phishing Awareness" also lifts
// zones about SMS phishing, pretexting, business email compromise, and so
// on — not just the zone that happens to share the exact wording. A topic
// can belong to more than one category (e.g. "Student Identity Fraud" is
// both fraud/phishing-adjacent and identity/access); some advanced-zone
// topics (AI Security and Model Integrity, Nation-State Cyber Warfare)
// genuinely don't map to any of the five and are left unmatched — the
// baseline was never designed to test for those, so that's accurate, not
// a bug.
export { canonicalBaselineTopics };

export function rankWorldsByRisk<T extends { world: string; topic: string }>(
  stagesInDefaultOrder: T[],
  riskScores: Array<{ topic: string; score: number }>
): { worldRank: Map<string, number>; recommendedWorld: string | null } {
  const riskByTopic = new Map<string, number>();
  for (const risk of riskScores) {
    const key = normalizeTopic(risk.topic);
    const existing = riskByTopic.get(key);
    if (existing === undefined || risk.score > existing) riskByTopic.set(key, risk.score);
  }

  const defaultWorldOrder: string[] = [];
  const worldTopics = new Map<string, Set<string>>();
  for (const stage of stagesInDefaultOrder) {
    if (!worldTopics.has(stage.world)) {
      defaultWorldOrder.push(stage.world);
      worldTopics.set(stage.world, new Set());
    }
    worldTopics.get(stage.world)!.add(normalizeTopic(stage.topic));
  }

  const worldScore = new Map<string, number>();
  for (const [world, topics] of worldTopics) {
    const matchedCanonical = new Set<string>();
    for (const topic of topics) {
      // Exact match first — covers the few zone topics that already share
      // the baseline's literal wording.
      if (riskByTopic.has(topic)) matchedCanonical.add(topic);

      // Keyword classification — covers every zone topic that's really
      // about one of the five baseline categories but never literally
      // equals its name.
      for (const canonical of canonicalBaselineTopics(topic)) {
        matchedCanonical.add(normalizeTopic(canonical));
      }
    }

    // Averaged across the DISTINCT baseline categories this zone actually
    // covers, not the single best one. Scoring by the max let a zone
    // spanning several categories (e.g. Signal Basics, which touches both
    // Phishing Awareness and Incident Reporting) beat a precisely targeted
    // single-category zone almost by default — it only takes ONE of its
    // several categories to be the user's worst, regardless of how the
    // rest of that zone's content matches them. Averaging means a broad
    // zone only wins when the user is genuinely weak across everything it
    // covers; otherwise the categories they're already fine on drag its
    // score down, and the zone that matches their actual weak spot wins.
    let total = 0;
    let count = 0;
    for (const canonical of matchedCanonical) {
      const score = riskByTopic.get(canonical);
      if (score !== undefined) {
        total += score;
        count += 1;
      }
    }
    worldScore.set(world, count > 0 ? total / count : -1);
  }

  const personalizedOrder = [...defaultWorldOrder].sort((a, b) => {
    const scoreDiff = (worldScore.get(b) ?? -1) - (worldScore.get(a) ?? -1);
    if (scoreDiff !== 0) return scoreDiff;
    return defaultWorldOrder.indexOf(a) - defaultWorldOrder.indexOf(b);
  });

  const topWorld = personalizedOrder[0] ?? null;
  const topScore = topWorld ? worldScore.get(topWorld) ?? -1 : -1;

  return {
    worldRank: new Map(personalizedOrder.map((world, index) => [world, index])),
    recommendedWorld: topWorld && topScore >= RECOMMENDED_ZONE_RISK_THRESHOLD ? topWorld : null
  };
}

export function orderStagesByWorldRank<T extends { world: string; levelNumber: number }>(
  stages: T[],
  worldRank: Map<string, number>
): T[] {
  return [...stages].sort((a, b) => {
    const rankDiff = (worldRank.get(a.world) ?? 0) - (worldRank.get(b.world) ?? 0);
    if (rankDiff !== 0) return rankDiff;
    return a.levelNumber - b.levelNumber;
  });
}

// Lower rank = easier. Covers every difficulty string actually used on a
// GameStage; "FOUNDATIONAL" is only the schema's column default (never set
// by seeded content today) and sorts as the easiest in case it's ever used.
// Anything unrecognized sorts last rather than throwing, so a future typo'd
// difficulty value degrades to "goes at the end" instead of crashing the sync.
const STAGE_DIFFICULTY_RANK: Record<string, number> = {
  FOUNDATIONAL: 0,
  EASY: 1,
  MEDIUM: 2,
  HARD: 3,
  ADVANCED: 4,
  CRITICAL: 5,
  EXPERT: 6
};

export type ZoneLocalLevelInput = {
  id: string;
  tenantId: string | null;
  world: string;
  levelNumber: number;
  difficulty: string;
};

// Levels used to be numbered globally across the whole game (e.g. 1-92)
// instead of per zone, so clearing a zone's last level could jump straight
// to "Level 24" with no indication you'd even left the zone - the number
// never actually meant "Nth level of THIS zone." This computes the
// zone-local number (1..N) each stage SHOULD have, ordered by difficulty
// first (so levels still read easiest-to-hardest within the zone even
// where the original authored order didn't) and by the previous level
// number as a tiebreak, to preserve relative order within the same
// difficulty. Grouped by tenant + world, since the same world name can
// exist as both shared platform content and a tenant's own custom stages.
// Pure and DB-free so it's unit-testable on its own — see
// ensureZoneLocalGameStageLevels for the part that actually writes it.
export function computeZoneLocalLevelNumbers(stages: ZoneLocalLevelInput[]): Map<string, number> {
  const groups = new Map<string, ZoneLocalLevelInput[]>();
  for (const stage of stages) {
    const key = `${stage.tenantId ?? "platform"}::${stage.world}`;
    const group = groups.get(key);
    if (group) group.push(stage);
    else groups.set(key, [stage]);
  }

  const desired = new Map<string, number>();
  for (const group of groups.values()) {
    const ordered = [...group].sort((a, b) => {
      const rankDiff = (STAGE_DIFFICULTY_RANK[a.difficulty] ?? 99) - (STAGE_DIFFICULTY_RANK[b.difficulty] ?? 99);
      if (rankDiff !== 0) return rankDiff;
      return a.levelNumber - b.levelNumber;
    });
    ordered.forEach((stage, index) => desired.set(stage.id, index + 1));
  }

  return desired;
}

// Idempotent and safe to run on every boot, same as the other ensureCoreX
// helpers in this codebase - only writes rows whose number actually needs
// to change, so a database that's already correct does nothing.
//
// One transaction PER ZONE, each in two phases, rather than one transaction
// for the entire database. Two real failures in production taught this the
// hard way:
//
// 1) Updating rows one at a time, in whatever order Postgres happened to
//    return them, hit the @@unique([tenantId, world, levelNumber])
//    constraint partway through and threw. Every row already written
//    stayed written, everything after it didn't, and since the collision
//    was deterministic it reproduced on every later boot, leaving several
//    zones stuck as a mix of old and new numbers with no visible error.
//    Fixed by moving every row that needs to change to a guaranteed-unique
//    temporary number first (phase 1; nothing real is ever anywhere near
//    1,000,000), so phase 2 can then write the real target numbers in any
//    order without ever colliding with a row that hasn't been touched yet.
// 2) Wrapping that whole two-phase move for EVERY zone in a single
//    transaction fixed #1 but introduced a new failure: ~75 stages needing
//    to change means ~150 sequential queries in one transaction, and
//    Prisma's default transaction timeout is 5 seconds - comfortably
//    exceeded by 150 round-trips to a pooled Neon connection at a few
//    hundred ms each. The transaction silently timed out and rolled back
//    every single boot, which a small local test (one zone, 16 queries)
//    never would have caught. Chunking to one transaction per zone keeps
//    each one well under ~40 queries, and a slow or failing zone no longer
//    blocks every other zone from getting fixed.
export async function ensureZoneLocalGameStageLevels(): Promise<number> {
  const stages = await prisma.gameStage.findMany({
    select: { id: true, tenantId: true, world: true, levelNumber: true, difficulty: true }
  });
  const desired = computeZoneLocalLevelNumbers(stages);
  const toChange = stages.filter((stage) => stage.levelNumber !== desired.get(stage.id));

  if (toChange.length === 0) return 0;

  const groups = new Map<string, typeof toChange>();
  for (const stage of toChange) {
    const key = `${stage.tenantId ?? "platform"}::${stage.world}`;
    const group = groups.get(key);
    if (group) group.push(stage);
    else groups.set(key, [stage]);
  }

  let changed = 0;
  const failedZones: string[] = [];
  let lastError: unknown;

  for (const [key, group] of groups) {
    try {
      await prisma.$transaction(
        [
          ...group.map((stage, index) =>
            prisma.gameStage.update({ where: { id: stage.id }, data: { levelNumber: 1_000_000 + index } })
          ),
          ...group.map((stage) =>
            prisma.gameStage.update({ where: { id: stage.id }, data: { levelNumber: desired.get(stage.id)! } })
          )
        ],
        { timeout: 20_000 }
      );
      changed += group.length;
    } catch (error) {
      failedZones.push(key);
      lastError = error;
    }
  }

  if (failedZones.length > 0) {
    throw new Error(`Failed to renumber ${failedZones.length} zone group(s): ${failedZones.join(", ")}`, {
      cause: lastError
    });
  }

  return changed;
}

// Topics the user currently has an active (assigned, not necessarily
// completed) campaign for — used to let a zone open early regardless of
// where it falls in the personalized star-gate order.
async function getAssignedCampaignTopics(tenantId: string, userId: string): Promise<Set<string>> {
  const assignments = await prisma.campaignAssignment.findMany({
    where: { tenantId, userId, campaign: { status: "ACTIVE" } },
    select: {
      campaign: {
        select: {
          contentModule: { select: { topic: true } }
        }
      }
    }
  });

  const topics = new Set<string>();
  for (const assignment of assignments) {
    const topic = assignment.campaign?.contentModule?.topic;
    if (topic) topics.add(normalizeTopic(topic));
  }
  return topics;
}

export type WorldProgress = {
  world: string;
  earnedStars: number;
  totalPossibleStars: number;
  minStarsToAdvance: number;
  goldThreshold: number;
  isGold: boolean;
  passedLevels: number;
  minLevelsToAdvance: number;
};

export type WorldGateStageInput = {
  id: string;
  world: string;
  stars: number;
  isRoleDrill: boolean;
};

export type WorldGateResult = {
  unlocked: boolean;
  worldGatePending: WorldProgress | null;
  worldProgress: WorldProgress;
};

// Star-gate between worlds — not a strict one-world-unlocks-the-next chain.
// Worlds are grouped into tiers by their personalized rank (the single
// recommended world is tier 0, alone; the next 2 most-relevant worlds are
// tier 1; the next 3 are tier 2; remaining worlds fill the last tier,
// however many are left). A tier opens once the COMBINED stars earned
// across every world in the tier before it reach half that tier's total
// possible stars (same 50% convention as before, just applied per-tier
// instead of per-world) — so clearing the recommended world opens the
// next two at once, clearing those two (combined) opens the next three,
// and so on until every world is reachable. Reaching 80% of a world's own
// stars still marks that one world "gold", independent of tiering.
// Computed live from existing star data rather than stored, so it needs
// no new schema and always reflects current standing. Stages must already
// be in their intended play order (world, then levelNumber) — see
// orderStagesByWorldRank, which this assumes already ran.
// A tier can't open just because one or two levels happened to earn a lot
// of stars — clearing a single level in a world used to be enough to open
// the next one in some cases, which didn't read as "you made progress in
// this zone," it read as a fluke. Requiring a minimum level count (capped
// to however many levels the tier actually has, so a short zone isn't
// impossible to clear) makes advancing feel earned regardless of how the
// star math shakes out.
const MIN_LEVELS_TO_ADVANCE = 4;

export function computeWorldGatedUnlocks(stages: WorldGateStageInput[]): WorldGateResult[] {
  const worldOrder: string[] = [];
  for (const stage of stages) {
    if (!worldOrder.includes(stage.world)) worldOrder.push(stage.world);
  }

  const tierOfWorld = new Map<string, number>();
  {
    let index = 0;
    let tier = 0;
    let tierSize = 1;
    while (index < worldOrder.length) {
      const take = Math.min(tierSize, worldOrder.length - index);
      for (let i = 0; i < take; i++) tierOfWorld.set(worldOrder[index + i], tier);
      index += take;
      tier += 1;
      tierSize += 1;
    }
  }

  const worldStats = new Map<string, { totalPossible: number; earned: number; totalLevels: number; passedLevels: number }>();
  for (const stage of stages) {
    const entry = worldStats.get(stage.world) ?? { totalPossible: 0, earned: 0, totalLevels: 0, passedLevels: 0 };
    entry.totalPossible += 3;
    entry.earned += stage.stars;
    entry.totalLevels += 1;
    if (stage.stars >= 1) entry.passedLevels += 1;
    worldStats.set(stage.world, entry);
  }

  function worldStatsFor(world: string): WorldProgress {
    const stats = worldStats.get(world) ?? { totalPossible: 0, earned: 0, totalLevels: 0, passedLevels: 0 };
    const minStarsToAdvance = Math.ceil(stats.totalPossible * 0.5);
    const goldThreshold = Math.ceil(stats.totalPossible * 0.8);
    return {
      world,
      earnedStars: stats.earned,
      totalPossibleStars: stats.totalPossible,
      minStarsToAdvance,
      goldThreshold,
      isGold: stats.earned >= goldThreshold,
      passedLevels: stats.passedLevels,
      minLevelsToAdvance: Math.min(MIN_LEVELS_TO_ADVANCE, stats.totalLevels)
    };
  }

  const tierStats = new Map<
    number,
    { worlds: string[]; totalPossible: number; earned: number; totalLevels: number; passedLevels: number }
  >();
  for (const world of worldOrder) {
    const tier = tierOfWorld.get(world)!;
    const stats = worldStats.get(world)!;
    const entry = tierStats.get(tier) ?? { worlds: [], totalPossible: 0, earned: 0, totalLevels: 0, passedLevels: 0 };
    entry.worlds.push(world);
    entry.totalPossible += stats.totalPossible;
    entry.earned += stats.earned;
    entry.totalLevels += stats.totalLevels;
    entry.passedLevels += stats.passedLevels;
    tierStats.set(tier, entry);
  }

  function tierGateFor(tier: number): WorldProgress | null {
    const previous = tierStats.get(tier - 1);
    if (!previous) return null;
    const minStarsToAdvance = Math.ceil(previous.totalPossible * 0.5);
    const goldThreshold = Math.ceil(previous.totalPossible * 0.8);
    return {
      world: previous.worlds.join(" & "),
      earnedStars: previous.earned,
      totalPossibleStars: previous.totalPossible,
      minStarsToAdvance,
      goldThreshold,
      isGold: previous.earned >= goldThreshold,
      passedLevels: previous.passedLevels,
      minLevelsToAdvance: Math.min(MIN_LEVELS_TO_ADVANCE, previous.totalLevels)
    };
  }

  const firstStageIdOfWorld = new Map<string, string>();
  for (const stage of stages) {
    if (!firstStageIdOfWorld.has(stage.world)) firstStageIdOfWorld.set(stage.world, stage.id);
  }

  return stages.map((stage, index) => {
    const tierGate = tierGateFor(tierOfWorld.get(stage.world)!);
    const tierOpen =
      !tierGate ||
      (tierGate.earnedStars >= tierGate.minStarsToAdvance && tierGate.passedLevels >= tierGate.minLevelsToAdvance);
    const isFirstStageOfWorld = firstStageIdOfWorld.get(stage.world) === stage.id;

    const previousStage = stages[index - 1];
    const previousInSameWorld = previousStage && previousStage.world === stage.world ? previousStage : null;
    const previousCleared = previousInSameWorld ? previousInSameWorld.stars >= 1 : true;

    return {
      unlocked: stage.isRoleDrill || (tierOpen && (isFirstStageOfWorld || previousCleared)),
      worldGatePending: isFirstStageOfWorld && !tierOpen ? tierGate : null,
      worldProgress: worldStatsFor(stage.world)
    };
  });
}

const BASELINE_TOPIC_PASS_THRESHOLD = 70;

function isRelatedQuizPassed(
  stage: { topic: string; linkedContentModuleId: string | null },
  passedQuizTopics: Set<string>,
  passedContentModuleIds: Set<string>
) {
  if (stage.linkedContentModuleId && passedContentModuleIds.has(stage.linkedContentModuleId)) {
    return true;
  }

  return passedQuizTopics.has(normalizeTopic(stage.topic));
}

async function getPassedQuizEvidence(
  tenantId: string,
  userId: string
): Promise<{ passedQuizTopics: Set<string>; passedContentModuleIds: Set<string> }> {
  const [attempts, assessmentResults] = await Promise.all([
    prisma.quizAttempt.findMany({
      where: { tenantId, userId, passed: true },
      select: {
        assignment: {
          select: {
            campaign: {
              select: {
                contentModule: {
                  select: { id: true, topic: true, sourceModuleId: true }
                }
              }
            }
          }
        }
      }
    }),
    prisma.assessmentResult.findMany({
      where: { tenantId, userId },
      select: { topicBreakdown: true }
    })
  ]);

  const topics = new Set<string>();
  const contentModuleIds = new Set<string>();

  for (const attempt of attempts) {
    const contentModule = attempt.assignment?.campaign?.contentModule;
    if (!contentModule) continue;

    topics.add(normalizeTopic(contentModule.topic));
    contentModuleIds.add(contentModule.id);
    if (contentModule.sourceModuleId) contentModuleIds.add(contentModule.sourceModuleId);
  }

  for (const result of assessmentResults) {
    const breakdown = result.topicBreakdown;
    if (!breakdown || typeof breakdown !== "object" || Array.isArray(breakdown)) continue;

    for (const [topic, score] of Object.entries(breakdown as Record<string, unknown>)) {
      if (typeof score === "number" && score >= BASELINE_TOPIC_PASS_THRESHOLD) {
        topics.add(normalizeTopic(topic));
      }
    }
  }

  return { passedQuizTopics: topics, passedContentModuleIds: contentModuleIds };
}

function normalizeTopic(topic: string) {
  return topic.trim().toLowerCase();
}

function dedupeGameStages<T extends { tenantId: string | null; world: string; levelNumber: number; isPlatform: boolean }>(
  stages: T[],
  tenantId: string
) {
  const selectedByRoute = new Map<string, T>();

  for (const stage of stages) {
    const key = `${stage.world}:${stage.levelNumber}`;
    const current = selectedByRoute.get(key);

    if (!current) {
      selectedByRoute.set(key, stage);
      continue;
    }

    const currentIsTenantOverride = current.tenantId === tenantId;
    const nextIsTenantOverride = stage.tenantId === tenantId;

    if (nextIsTenantOverride && !currentIsTenantOverride) {
      selectedByRoute.set(key, stage);
    }
  }

  return Array.from(selectedByRoute.values()).sort(
    (left, right) =>
      left.levelNumber - right.levelNumber ||
      left.world.localeCompare(right.world) ||
      Number(left.isPlatform) - Number(right.isPlatform)
  );
}

function isMatchSecuritySymbolsStage(objectives: Prisma.JsonValue) {
  if (!Array.isArray(objectives)) return false;

  return objectives.some(
    (objective) =>
      typeof objective === "object" &&
      objective !== null &&
      "mode" in objective &&
      String(objective.mode).toUpperCase() === "MATCH3"
  );
}

function isLegacyAdaptiveStage(stage: { world: string; title: string; isPlatform: boolean }) {
  return !stage.isPlatform && (stage.world === "Adaptive" || stage.title.startsWith("Adaptive Practice"));
}

function getStageAudienceRole(objectives: Prisma.JsonValue) {
  if (!Array.isArray(objectives)) return null;

  for (const objective of objectives) {
    if (typeof objective !== "object" || objective === null || Array.isArray(objective)) continue;
    if (String(objective.type ?? "").toUpperCase() !== "MISSION_CONFIG") continue;
    const audienceRole = objective.audienceRole;
    return typeof audienceRole === "string" && audienceRole.trim() ? audienceRole.trim() : null;
  }

  return null;
}

function isStageVisibleForAudience(objectives: Prisma.JsonValue, audienceSegments: Set<string>) {
  const audienceRole = getStageAudienceRole(objectives);
  if (!audienceRole) return true;

  return audienceSegments.has(normalizeAudienceSegment(audienceRole));
}

export function getGameAudienceSegmentsForUser(user: {
  institutionCategory: string;
  department: { name: string } | null;
  roleAssignments: Array<{ role: string }>;
}) {
  const segments = new Set<string>(["ALL"]);
  const departmentName = user.department?.name ?? "";
  const normalizedDepartment = departmentName.toLowerCase();

  if (/\b(finance|accounts|payroll|procurement|billing|bursar)\b/.test(normalizedDepartment)) {
    segments.add("FINANCE");
  }

  if (/\b(hr|human resources|people|talent|recruitment)\b/.test(normalizedDepartment)) {
    segments.add("HR");
  }

  if (/\b(ict|it|information technology|technology|security|helpdesk|service desk|systems)\b/.test(normalizedDepartment)) {
    segments.add("IT");
  }

  if (/\b(student|students|learner|learners)\b/.test(normalizedDepartment)) {
    segments.add("STUDENTS");
  }

  if (/\b(executive|management|leadership|board|dean|director)\b/.test(normalizedDepartment)) {
    segments.add("EXECUTIVES");
  }

  switch (user.institutionCategory) {
    case "IT_STAFF":
      segments.add("IT");
      break;
    case "STUDENT":
      segments.add("STUDENTS");
      break;
    case "EXECUTIVE":
    case "MANAGEMENT":
      segments.add("EXECUTIVES");
      break;
    case "LECTURER":
      segments.add("FACULTY");
      break;
    default:
      break;
  }

  for (const assignment of user.roleAssignments) {
    if (assignment.role === "DEPARTMENT_MANAGER") segments.add("DEPARTMENT_MANAGERS");
    if (assignment.role === "CONTENT_AUTHOR") segments.add("CONTENT_AUTHORS");
    if (assignment.role === "AUDITOR") segments.add("AUDITORS");
  }

  return segments;
}

function normalizeAudienceSegment(value: string) {
  const normalized = value.trim().toUpperCase().replace(/[^A-Z0-9]+/g, "_");
  if (["ICT", "IT_STAFF", "TECHNOLOGY", "INFORMATION_TECHNOLOGY"].includes(normalized)) return "IT";
  if (["STUDENT", "LEARNER", "LEARNERS"].includes(normalized)) return "STUDENTS";
  if (["EXECUTIVE", "MANAGEMENT", "MANAGERS"].includes(normalized)) return "EXECUTIVES";
  if (["HUMAN_RESOURCES", "PEOPLE", "TALENT"].includes(normalized)) return "HR";
  return normalized;
}

export async function getGameLeaderboard({
  tenantId,
  userId,
  departmentId,
  input
}: {
  tenantId: string;
  userId: string;
  departmentId: string | null;
  input: GameLeaderboardQuery;
}) {
  const since = getLeaderboardPeriodStart(input.period);
  const completedAtFilter: Prisma.DateTimeNullableFilter = since
    ? { not: null, gte: since }
    : { not: null };
  const where: Prisma.GameSessionWhereInput = {
    tenantId,
    completedAt: completedAtFilter
  };

  if (input.scope === "department") {
    where.user = departmentId ? { departmentId } : { departmentId: null };
  }

  const [sessions, currentUser] = await Promise.all([
    prisma.gameSession.findMany({
      where,
      orderBy: { completedAt: "desc" },
      include: {
        user: {
          select: {
            id: true,
            displayName: true,
            email: true,
            departmentId: true,
            department: {
              select: {
                id: true,
                name: true
              }
            }
          }
        }
      }
    }),
    prisma.user.findFirst({
      where: { id: userId, tenantId },
      select: {
        id: true,
        displayName: true,
        email: true,
        departmentId: true,
        department: {
          select: {
            id: true,
            name: true
          }
        }
      }
    })
  ]);

  const statsByUser = new Map<
    string,
    {
      userId: string;
      displayName: string;
      department: string | null;
      xp: number;
      stars: number;
      completedMissions: number;
      attempts: number;
      passed: number;
      failed: number;
      abandoned: number;
      bestScore: number;
      lastPlayedAt: Date | null;
    }
  >();

  for (const session of sessions) {
    const current = statsByUser.get(session.userId) ?? {
      userId: session.userId,
      displayName: privacySafeGameName({
        displayName: session.user.displayName,
        email: session.user.email,
        userId: session.user.id,
        isCurrentUser: session.userId === userId
      }),
      department: session.user.department?.name ?? null,
      xp: 0,
      stars: 0,
      completedMissions: 0,
      attempts: 0,
      passed: 0,
      failed: 0,
      abandoned: 0,
      bestScore: 0,
      lastPlayedAt: null
    };

    const outcome = session.outcome.toString();
    current.attempts += 1;
    current.xp += session.xpEarned;
    current.stars += session.stars;
    current.bestScore = Math.max(current.bestScore, session.score);
    current.lastPlayedAt =
      session.completedAt && (!current.lastPlayedAt || session.completedAt > current.lastPlayedAt)
        ? session.completedAt
        : current.lastPlayedAt;

    if (outcome === "PASSED") {
      current.passed += 1;
      current.completedMissions += 1;
    } else if (outcome === "FAILED") {
      current.failed += 1;
      current.completedMissions += 1;
    } else {
      current.abandoned += 1;
    }

    statsByUser.set(session.userId, current);
  }

  if (currentUser && !statsByUser.has(userId)) {
    statsByUser.set(userId, {
      userId,
      displayName: "You",
      department: currentUser.department?.name ?? null,
      xp: 0,
      stars: 0,
      completedMissions: 0,
      attempts: 0,
      passed: 0,
      failed: 0,
      abandoned: 0,
      bestScore: 0,
      lastPlayedAt: null
    });
  }

  const rankedEntries = Array.from(statsByUser.values())
    .map((entry) => {
      const passRate =
        entry.completedMissions === 0 ? 0 : Math.round((entry.passed / entry.completedMissions) * 100);
      const leaderboardScore =
        entry.xp + entry.stars * 35 + entry.passed * 20 + entry.completedMissions * 5 - entry.abandoned * 3;

      return {
        ...entry,
        passRate,
        leaderboardScore,
        lastPlayedAt: entry.lastPlayedAt?.toISOString() ?? null
      };
    })
    .sort(
      (left, right) =>
        right.leaderboardScore - left.leaderboardScore ||
        right.xp - left.xp ||
        right.stars - left.stars ||
        right.passRate - left.passRate ||
        right.completedMissions - left.completedMissions ||
        right.bestScore - left.bestScore
    )
    .map((entry, index) => ({
      rank: index + 1,
      isCurrentUser: entry.userId === userId,
      userId: entry.userId,
      displayName: entry.displayName,
      department: entry.department,
      xp: entry.xp,
      stars: entry.stars,
      passRate: entry.passRate,
      completedMissions: entry.completedMissions,
      attempts: entry.attempts,
      bestScore: entry.bestScore,
      leaderboardScore: entry.leaderboardScore,
      lastPlayedAt: entry.lastPlayedAt
    }));

  const currentUserEntry = rankedEntries.find((entry) => entry.userId === userId) ?? null;

  return {
    scope: input.scope,
    period: input.period,
    generatedAt: new Date().toISOString(),
    summary: {
      participants: rankedEntries.filter((entry) => entry.attempts > 0).length,
      sessions: sessions.length,
      department: input.scope === "department" ? currentUser?.department?.name ?? "Unassigned" : null
    },
    entries: rankedEntries.slice(0, 20),
    currentUser: currentUserEntry
  };
}

export async function startGameSession({
  tenantId,
  userId,
  input
}: {
  tenantId: string;
  userId: string;
  input: StartGameSessionInput;
}) {
  const stage = await prisma.gameStage.findFirst({
    where: {
      id: input.stageId,
      OR: [{ isPlatform: true }, { tenantId }]
    }
  });

  if (!stage) {
    return { ok: false as const, status: 404, reason: "Game stage not found." };
  }

  if (isMatchSecuritySymbolsStage(stage.objectives)) {
    return { ok: false as const, status: 404, reason: "Game stage not found." };
  }

  const { passedQuizTopics, passedContentModuleIds } = await getPassedQuizEvidence(tenantId, userId);
  const stageWithQuizStatus = {
    ...stage,
    relatedQuizPassed: isRelatedQuizPassed(stage, passedQuizTopics, passedContentModuleIds)
  };

  const user = await prisma.user.findFirstOrThrow({
    where: { id: userId, tenantId },
    select: {
      institutionCategory: true,
      department: {
        select: {
          name: true
        }
      },
      roleAssignments: {
        select: {
          role: true
        }
      }
    }
  });

  if (!isStageVisibleForAudience(stage.objectives, getGameAudienceSegmentsForUser(user))) {
    return { ok: false as const, status: 403, reason: "This role-based mission is not assigned to your department or user category." };
  }

  const chipState = await reconcileCyberChips(tenantId, userId);

  if (chipState.chips < stage.chipCostOnFail) {
    return {
      ok: false as const,
      status: 409,
      reason: "No Cyber Chips available. Wait for regeneration before starting another stage.",
      chipState
    };
  }

  const existingActiveSessions = await prisma.gameSession.findMany({
    where: {
      tenantId,
      userId,
      completedAt: null
    },
    orderBy: { startedAt: "desc" },
    include: { stage: true }
  });

  if (existingActiveSessions.length > 0) {
    const resumableSession = existingActiveSessions.find((session) => session.stageId === stage.id);
    const sessionsToClose = resumableSession
      ? existingActiveSessions.filter((session) => session.id !== resumableSession.id)
      : existingActiveSessions;

    if (sessionsToClose.length > 0) {
      await closeActiveGameSessionsForNewMission(
        sessionsToClose.map((session) => session.id),
        input.stageId
      );
    }

    if (resumableSession) {
      return {
        ok: true as const,
        session: resumableSession,
        stage: stageWithQuizStatus,
        chipState,
        seed: `${resumableSession.id}:${stage.id}`
      };
    }
  }

  const session = await prisma.gameSession.create({
    data: {
      tenantId,
      userId,
      stageId: stage.id,
      topic: stage.topic,
      outcome: GameOutcome.ABANDONED,
      chipsConsumed: 0,
      riskSignals: []
    },
    include: { stage: true }
  });

  return {
    ok: true as const,
    session,
    stage: stageWithQuizStatus,
    chipState,
    seed: `${session.id}:${stage.id}`
  };
}

async function closeActiveGameSessionsForNewMission(sessionIds: string[], nextStageId: string) {
  if (sessionIds.length === 0) return;

  await prisma.gameSession.updateMany({
    where: {
      id: { in: sessionIds },
      completedAt: null
    },
    data: {
      outcome: GameOutcome.ABANDONED,
      mistakes: {
        items: [
          {
            type: "AUTO_ABANDONED_FOR_NEW_STAGE",
            nextStageId
          }
        ]
      } satisfies Prisma.InputJsonValue,
      riskSignals: { items: [] } satisfies Prisma.InputJsonValue,
      completedAt: new Date()
    }
  });
}

export async function completeGameSession({
  tenantId,
  userId,
  input
}: {
  tenantId: string;
  userId: string;
  input: CompleteGameSessionInput;
}) {
  const session = await prisma.gameSession.findFirst({
    where: {
      id: input.sessionId,
      tenantId,
      userId
    },
    include: { stage: true }
  });

  if (!session) {
    return { ok: false as const, status: 404, reason: "Game session not found." };
  }

  if (session.completedAt) {
    return {
      ok: true as const,
      session,
      chipState: await getCyberChips(tenantId, userId),
      coachingFeedback: await buildGameCoachingFeedback({
        tenantId,
        userId,
        session,
        input
      }),
      alreadyCompleted: true
    };
  }

  const integrityIssues = validateGameCompletionIntegrity(input, session.startedAt, new Date());

  if (integrityIssues.length > 0) {
    return {
      ok: false as const,
      status: 400,
      reason: `Game completion payload is not consistent: ${integrityIssues
        .map((issue) => issue.message)
        .join(" ")}`
    };
  }

  const score = computeServerScore(input);
  const stars = computeStars(input.outcome, score, input.mistakes.length);
  const xpEarned = input.outcome === "PASSED" ? computeXp(session.stage?.xpReward ?? 50, stars) : 0;
  const learningSummary = buildGameLearningSummary({
    stageTopic: session.topic,
    outcome: input.outcome,
    stars,
    mistakes: input.mistakes.length,
    telemetryEvents: input.telemetryEvents
  });
  const riskSignals = learningSummary.riskSignals;
  const telemetryRecords = learningSummary.events.map((event, sequence) => {
    const impact = getGameTelemetryEventImpact(event);
    const topic = event.topic ?? session.topic;

    return {
      tenantId,
      userId,
      sessionId: session.id,
      stageId: session.stageId,
      sequence,
      eventType: event.type,
      behavior: event.behavior ?? "credential_hygiene",
      topic,
      severity: event.severity,
      timestampOffsetMs: event.timestampOffsetMs,
      riskDelta: impact.delta,
      reason: impact.reason,
      details: event.details as Prisma.InputJsonValue
    };
  });
  const chipCostOnFail = session.stage?.chipCostOnFail ?? 1;

  const updatedSession = await prisma.$transaction(async (tx) => {
    let chipsConsumed = 0;

    if (xpEarned > 0) {
      await tx.user.update({
        where: { id: userId },
        data: { xp: { increment: xpEarned } }
      });
    }

    if (input.outcome === "FAILED") {
      const user = await tx.user.findFirstOrThrow({
        where: { id: userId, tenantId },
        select: { cyberChips: true }
      });
      chipsConsumed = Math.min(chipCostOnFail, user.cyberChips);

      if (chipsConsumed > 0) {
        const updatedUser = await tx.user.update({
          where: { id: userId },
          data: { cyberChips: { decrement: chipsConsumed } },
          select: { cyberChips: true }
        });

        await tx.cyberChipLedger.create({
          data: {
            tenantId,
            userId,
            eventType: "SPENT",
            amount: -chipsConsumed,
            balanceAfter: updatedUser.cyberChips,
            reason: "game_stage_failed",
            metadata: { stageId: session.stageId, sessionId: session.id }
          }
        });
      }
    }

    // Single atomic upsert per signal instead of a separate findUnique read
    // followed by an upsert (was 2 round trips per signal, held open inside this
    // transaction). The clamp to [0, 100] happens in the same statement as the
    // conflict-update, so there's no read-then-write gap where a concurrent game
    // completion for the same user/topic could race with this one.
    for (const signal of riskSignals) {
      const baselineScore = Math.max(0, Math.min(100, 35 + signal.delta));

      await tx.$executeRaw`
        INSERT INTO "RiskScore" (id, "tenantId", "userId", topic, score, reason, "updatedAt")
        VALUES (${randomUUID()}, ${tenantId}, ${userId}, ${signal.topic}, ${baselineScore}, ${signal.reason}, now())
        ON CONFLICT ("tenantId", "userId", "topic")
        DO UPDATE SET
          score = GREATEST(0, LEAST(100, "RiskScore".score + ${signal.delta})),
          reason = ${signal.reason},
          "updatedAt" = now()
      `;
    }

    if (telemetryRecords.length > 0) {
      await tx.gameTelemetryEvent.createMany({
        data: telemetryRecords,
        skipDuplicates: true
      });
    }

    return tx.gameSession.update({
      where: { id: session.id },
      data: {
        outcome: input.outcome,
        score,
        stars,
        xpEarned,
        chipsConsumed,
        boostersUsed: { items: input.boostersUsed } satisfies Prisma.InputJsonValue,
        mistakes: { items: input.mistakes } as Prisma.InputJsonValue,
        telemetryEvents: learningSummary as unknown as Prisma.InputJsonValue,
        riskSignals: { items: riskSignals } satisfies Prisma.InputJsonValue,
        completedAt: new Date()
      },
      include: { stage: true }
    });
  });

  return {
    ok: true as const,
    session: updatedSession,
    chipState: await getCyberChips(tenantId, userId),
    coachingFeedback: await buildGameCoachingFeedback({
      tenantId,
      userId,
      session: updatedSession,
      input
    }),
    alreadyCompleted: false
  };
}

export function validateGameCompletionIntegrity(
  input: CompleteGameSessionInput,
  startedAt: Date,
  completedAt: Date
): GameCompletionIntegrityIssue[] {
  const issues: GameCompletionIntegrityIssue[] = [];
  const elapsedSeconds = Math.max(0, Math.round((completedAt.getTime() - startedAt.getTime()) / 1000));

  if (completedAt < startedAt) {
    issues.push({
      field: "completedAt",
      message: "Completion time cannot be earlier than start time."
    });
  }

  if (input.outcome === "PASSED" && input.timeTaken < 5) {
    issues.push({
      field: "timeTaken",
      message: "Passed missions must report a realistic completion duration."
    });
  }

  if (input.timeTaken > elapsedSeconds + 30) {
    issues.push({
      field: "timeTaken",
      message: "Reported game duration is longer than the session runtime."
    });
  }

  if (input.outcome === "PASSED" && input.movesUsed < 1) {
    issues.push({
      field: "movesUsed",
      message: "Passed missions must use at least one move or decision."
    });
  }

  const expectedEventBudget = Math.max(8, input.movesUsed + input.mistakes.length + input.boostersUsed.length + 6);

  if (input.telemetryEvents.length > expectedEventBudget) {
    issues.push({
      field: "telemetryEvents",
      message: "Telemetry volume is too high for the submitted gameplay facts."
    });
  }

  return issues;
}

async function reconcileCyberChips(tenantId: string, userId: string) {
  const user = await prisma.user.findFirstOrThrow({
    where: { id: userId, tenantId },
    include: {
      tenant: {
        select: {
          maxCyberChips: true,
          cyberChipRegenMinutes: true
        }
      }
    }
  });

  const now = new Date();
  const maxChips = user.tenant.maxCyberChips;
  const regenMinutes = user.tenant.cyberChipRegenMinutes;
  const lastRegeneratedAt = user.lastCyberChipRegeneratedAt ?? user.createdAt;

  if (user.cyberChips >= maxChips) {
    return {
      chips: maxChips,
      maxChips,
      regenIntervalMinutes: regenMinutes,
      lastRegeneratedAt: now,
      nextRegenerationAt: null
    };
  }

  const elapsedMinutes = (now.getTime() - lastRegeneratedAt.getTime()) / 60000;
  const regenerated = Math.floor(elapsedMinutes / regenMinutes);

  if (regenerated <= 0) {
    return {
      chips: user.cyberChips,
      maxChips,
      regenIntervalMinutes: regenMinutes,
      lastRegeneratedAt,
      nextRegenerationAt: new Date(lastRegeneratedAt.getTime() + regenMinutes * 60000)
    };
  }

  const nextBalance = Math.min(maxChips, user.cyberChips + regenerated);
  const amount = nextBalance - user.cyberChips;
  const consumedMinutes = regenerated * regenMinutes;
  const nextLastRegenAt =
    nextBalance >= maxChips ? now : new Date(lastRegeneratedAt.getTime() + consumedMinutes * 60000);

  const updatedUser = await prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id: userId },
      data: {
        cyberChips: nextBalance,
        lastCyberChipRegeneratedAt: nextLastRegenAt
      },
      select: {
        cyberChips: true,
        lastCyberChipRegeneratedAt: true
      }
    });

    await tx.cyberChipLedger.create({
      data: {
        tenantId,
        userId,
        eventType: "REGENERATED",
        amount,
        balanceAfter: nextBalance,
        reason: "lazy_regeneration",
        metadata: { regenMinutes }
      }
    });

    return updated;
  });

  return {
    chips: updatedUser.cyberChips,
    maxChips,
    regenIntervalMinutes: regenMinutes,
    lastRegeneratedAt: updatedUser.lastCyberChipRegeneratedAt ?? nextLastRegenAt,
    nextRegenerationAt:
      updatedUser.cyberChips >= maxChips
        ? null
        : new Date((updatedUser.lastCyberChipRegeneratedAt ?? nextLastRegenAt).getTime() + regenMinutes * 60000)
  };
}

function computeServerScore(input: CompleteGameSessionInput) {
  const outcomeBase = input.outcome === "PASSED" ? 1000 : input.outcome === "FAILED" ? 300 : 100;
  const cappedClientScore = Math.min(input.clientScore, input.outcome === "PASSED" ? 2200 : 800);
  const movePenalty = input.movesUsed * 8;
  const timePenalty = Math.floor(input.timeTaken / 5);
  const mistakePenalty = input.mistakes.length * 90;

  return Math.max(0, outcomeBase + cappedClientScore - movePenalty - timePenalty - mistakePenalty);
}

function computeStars(outcome: CompleteGameSessionInput["outcome"], score: number, mistakes: number) {
  if (outcome !== "PASSED") return 0;
  if (score >= 1700 && mistakes <= 1) return 3;
  if (score >= 1200) return 2;
  return 1;
}

function computeXp(baseXp: number, stars: number) {
  if (stars <= 0) return 0;
  return Math.round(baseXp * (0.6 + stars * 0.2));
}

async function buildGameCoachingFeedback({
  tenantId,
  userId,
  session,
  input
}: {
  tenantId: string;
  userId: string;
  session: Prisma.GameSessionGetPayload<{ include: { stage: true } }>;
  input: CompleteGameSessionInput;
}): Promise<GameCoachingFeedback> {
  const mistakeInsights = input.mistakes.map((mistake) => classifyGameMistake(mistake, session.stage?.objectives));
  const recentSameTopic = await prisma.gameSession.findMany({
    where: {
      tenantId,
      userId,
      topic: session.topic,
      completedAt: { not: null }
    },
    orderBy: { completedAt: "desc" },
    take: 5,
    select: {
      outcome: true,
      stars: true,
      completedAt: true
    }
  });
  const recentFailures = recentSameTopic.filter((item) => item.outcome === "FAILED").length;
  const repeatedMistakes = recentFailures >= 2 || input.mistakes.length >= 3;
  const passedCleanly = input.outcome === "PASSED" && session.stars >= 2 && input.mistakes.length <= 1;
  const topic = session.topic || "Cybersecurity Awareness";

  return {
    summary: getCoachingSummary({
      topic,
      outcome: input.outcome,
      mistakeCount: input.mistakes.length,
      repeatedMistakes,
      stars: session.stars
    }),
    microLesson: getMicroLesson(topic, mistakeInsights),
    mistakeInsights,
    adaptiveNextStep: getAdaptiveNextStep({
      topic,
      outcome: input.outcome,
      passedCleanly,
      repeatedMistakes,
      mistakeCount: input.mistakes.length
    }),
    rolePractice: getRolePractice(topic),
    teamSignal: {
      label: getTeamSignalLabel(topic, input.outcome),
      metric: repeatedMistakes
        ? "Repeated mistakes should be watched at department level."
        : "Use department leaderboard trends to spot shared weak areas."
    }
  };
}

function classifyGameMistake(
  mistake: Record<string, unknown>,
  objectives: Prisma.JsonValue | undefined
): GameCoachingFeedback["mistakeInsights"][number] {
  const type = String(mistake.type ?? "GAMEPLAY_MISTAKE");
  const scenarioId = String(mistake.scenarioId ?? "");
  const selected = String(mistake.selected ?? "");
  const expected = String(mistake.expected ?? "");
  const scenario = findObjectiveById(objectives, scenarioId);
  const clue = stringFromJsonRecord(scenario, "clue");
  const subject = stringFromJsonRecord(scenario, "subject");

  if (type === "TRIAGE_MISS" && expected === "REPORT") {
    return {
      type,
      title: "Warning signal ignored",
      detail: clue ? `You allowed a risky message: ${clue}.` : "You allowed a message that should have been reported.",
      severity: "HIGH"
    };
  }

  if (type === "TRIAGE_MISS" && selected === "REPORT") {
    return {
      type,
      title: "Legitimate message over-reported",
      detail: clue ? `You reported a safe message: ${clue}.` : "You reported a normal business message.",
      severity: "MEDIUM"
    };
  }

  if (type === "SEQUENCE_MISORDER") {
    return {
      type,
      title: "Security step out of order",
      detail: `You chose ${String(mistake.selected ?? "a later step")} before ${String(
        mistake.expected ?? "the required control"
      )}.`,
      severity: "MEDIUM"
    };
  }

  if (type === "PLAYER_EXITED_STAGE") {
    return {
      type,
      title: "Mission exited early",
      detail: "The practice session ended before enough evidence was captured.",
      severity: "LOW"
    };
  }

  return {
    type,
    title: subject ? `Review: ${subject}` : "Gameplay decision needs review",
    detail: clue || "Replay the mission and slow down on sender, action request, and policy clues.",
    severity: "LOW"
  };
}

function findObjectiveById(objectives: Prisma.JsonValue | undefined, id: string) {
  if (!id || !Array.isArray(objectives)) return null;

  for (const objective of objectives) {
    if (!isJsonRecord(objective)) continue;
    if (objective.id === id) return objective;
  }

  return null;
}

function isJsonRecord(value: Prisma.JsonValue): value is Prisma.JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringFromJsonRecord(record: Prisma.JsonObject | null, key: string) {
  const value = record?.[key];
  return typeof value === "string" ? value : "";
}

function getCoachingSummary({
  topic,
  outcome,
  mistakeCount,
  repeatedMistakes,
  stars
}: {
  topic: string;
  outcome: CompleteGameSessionInput["outcome"];
  mistakeCount: number;
  repeatedMistakes: boolean;
  stars: number;
}) {
  if (outcome === "PASSED" && stars >= 2 && mistakeCount <= 1) {
    return `Strong ${topic} behavior. You made secure choices with enough consistency to move forward.`;
  }

  if (outcome === "PASSED") {
    return `${topic} mission cleared, but the mistakes show one habit still needs reinforcement.`;
  }

  if (repeatedMistakes) {
    return `${topic} needs a short remediation loop before the next challenge. The same behavior is showing up more than once.`;
  }

  if (outcome === "ABANDONED") {
    return `${topic} practice was not completed. Restart with the briefing open and use the first clue before deciding.`;
  }

  return `${topic} mission failed. Use the micro-lesson, then retry while the evidence is still fresh.`;
}

function getMicroLesson(
  topic: string,
  mistakeInsights: GameCoachingFeedback["mistakeInsights"]
): GameCoachingFeedback["microLesson"] {
  const normalized = topic.toLowerCase();
  const mainIssue = mistakeInsights[0]?.title ?? "Decision review";

  if (normalized.includes("phish") || normalized.includes("social")) {
    return {
      title: "60-second phishing reset",
      durationSeconds: 60,
      bullets: [
        "Check the real sender domain before trusting the display name.",
        "Treat urgency, secrecy, and credential requests as warning signs.",
        "Report suspicious messages instead of clicking links or replying."
      ],
      retryPrompt: mainIssue
    };
  }

  if (normalized.includes("zero trust") || normalized.includes("access")) {
    return {
      title: "90-second access control reset",
      durationSeconds: 90,
      bullets: [
        "Verify the user, device, and context before granting access.",
        "Give only the minimum access needed for the task.",
        "Keep monitoring after access is granted."
      ],
      retryPrompt: mainIssue
    };
  }

  if (normalized.includes("incident")) {
    return {
      title: "90-second incident response reset",
      durationSeconds: 90,
      bullets: [
        "Contain the issue without destroying evidence.",
        "Preserve screenshots, headers, timestamps, and affected assets.",
        "Escalate through the approved security channel immediately."
      ],
      retryPrompt: mainIssue
    };
  }

  return {
    title: "60-second secure decision reset",
    durationSeconds: 60,
    bullets: [
      "Pause before acting on unusual requests.",
      "Confirm the source and the policy requirement.",
      "Choose the action that reduces exposure first."
    ],
    retryPrompt: mainIssue
  };
}

function getAdaptiveNextStep({
  topic,
  outcome,
  passedCleanly,
  repeatedMistakes,
  mistakeCount
}: {
  topic: string;
  outcome: CompleteGameSessionInput["outcome"];
  passedCleanly: boolean;
  repeatedMistakes: boolean;
  mistakeCount: number;
}): GameCoachingFeedback["adaptiveNextStep"] {
  if (passedCleanly) {
    return {
      label: "Unlock a harder scenario",
      reason: `The ${topic} evidence is strong enough for a tougher mission.`,
      difficulty: "ADVANCED_CHALLENGE"
    };
  }

  if (outcome === "PASSED") {
    return {
      label: "Retry for three stars",
      reason: `You passed, but ${mistakeCount} mistake(s) suggest the same mission can still teach more.`,
      difficulty: "SAME_RETRY"
    };
  }

  if (repeatedMistakes) {
    return {
      label: "Do an easier retry after microlearning",
      reason: `Repeated ${topic} mistakes should trigger a short remedial loop.`,
      difficulty: "EASIER_RETRY"
    };
  }

  return {
    label: "Replay this mission",
    reason: `A same-level retry is enough to reinforce ${topic}.`,
    difficulty: "SAME_RETRY"
  };
}

function getRolePractice(topic: string) {
  const normalized = topic.toLowerCase();

  if (normalized.includes("phish") || normalized.includes("social")) {
    return [
      { role: "Finance", scenario: "invoice fraud and supplier banking changes" },
      { role: "HR", scenario: "CV attachments and personal-data requests" },
      { role: "Students", scenario: "fake portals, bursary scams, and QR phishing" },
      { role: "Executives", scenario: "authority pressure and confidential supplier requests" }
    ];
  }

  if (normalized.includes("zero trust") || normalized.includes("network") || normalized.includes("access")) {
    return [
      { role: "IT", scenario: "MFA resets, device health, and least-privilege access" },
      { role: "Managers", scenario: "approving access only after business need is verified" }
    ];
  }

  return [
    { role: "All teams", scenario: "apply the same secure habit in department-specific work" }
  ];
}

function getTeamSignalLabel(topic: string, outcome: CompleteGameSessionInput["outcome"]) {
  if (outcome === "PASSED") return `${topic} readiness improved for the department trend.`;
  if (outcome === "ABANDONED") return `${topic} engagement needs follow-up if abandonment repeats.`;
  return `${topic} should be considered for a team practice campaign.`;
}

function getLeaderboardPeriodStart(period: GameLeaderboardQuery["period"]) {
  if (period === "all") return null;

  const now = new Date();
  const days = period === "weekly" ? 7 : 30;
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
}

function privacySafeGameName({
  displayName,
  email,
  userId,
  isCurrentUser
}: {
  displayName: string;
  email: string;
  userId: string;
  isCurrentUser: boolean;
}) {
  if (isCurrentUser) return "You";

  const name = displayName.trim();
  const parts = name.split(/\s+/).filter(Boolean);

  if (parts.length >= 2) {
    return `${parts[0]} ${parts[parts.length - 1].charAt(0).toUpperCase()}.`;
  }

  if (parts.length === 1) return parts[0];

  const emailName = email.split("@")[0]?.replace(/[._-]+/g, " ").trim();
  if (emailName) {
    const emailParts = emailName.split(/\s+/).filter(Boolean);
    if (emailParts.length >= 2) return `${emailParts[0]} ${emailParts[1].charAt(0).toUpperCase()}.`;
    if (emailParts[0]) return emailParts[0];
  }

  return `Learner ${userId.slice(0, 4).toUpperCase()}`;
}
