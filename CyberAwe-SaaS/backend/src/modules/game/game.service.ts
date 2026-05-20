import { GameOutcome, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import {
  type GameLearningFeedback,
  type GameLearningSummary,
  buildGameLearningFeedback,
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
  field: keyof CompleteGameSessionInput | "stage";
  reason: string;
};

export async function getGameProfile(tenantId: string, userId: string) {
  const chipState = await reconcileCyberChips(tenantId, userId);
  const [user, sessions] = await Promise.all([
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
      orderBy: { createdAt: "desc" },
      take: 20,
      include: { stage: true }
    })
  ]);

  const stars = sessions.reduce<Record<string, number>>((acc, session) => {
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
    completedSessions: sessions.length,
    recentSessions: sessions
  };
}

export async function getCyberChips(tenantId: string, userId: string) {
  return reconcileCyberChips(tenantId, userId);
}

export async function getGameStages(tenantId: string, userId: string) {
  const [stages, sessions] = await Promise.all([
    prisma.gameStage.findMany({
      where: {
        OR: [{ isPlatform: true }, { tenantId }]
      },
      orderBy: [{ levelNumber: "asc" }, { world: "asc" }]
    }),
    prisma.gameSession.findMany({
      where: { tenantId, userId, completedAt: { not: null } },
      select: { stageId: true, stars: true, score: true }
    })
  ]);

  const bestByStage = sessions.reduce<Record<string, { stars: number; score: number }>>((acc, session) => {
    if (!session.stageId) return acc;
    const current = acc[session.stageId];
    if (!current || session.stars > current.stars || session.score > current.score) {
      acc[session.stageId] = { stars: session.stars, score: session.score };
    }
    return acc;
  }, {});

  return stages.map((stage, index) => {
    const previousStage = stages[index - 1];
    const isFirstStage = index === 0;
    const previousCleared = previousStage ? (bestByStage[previousStage.id]?.stars ?? 0) >= 1 : true;

    return {
      ...stage,
      best: bestByStage[stage.id] ?? { stars: 0, score: 0 },
      unlocked: isFirstStage || previousCleared
    };
  });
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

  const stageUnlocked = await isStageUnlocked(tenantId, userId, stage.id);

  if (!stageUnlocked) {
    return {
      ok: false as const,
      status: 403,
      reason: "Clear the previous CyberAw3h stage before starting this mission."
    };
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

  const existingActiveSession = await prisma.gameSession.findFirst({
    where: {
      tenantId,
      userId,
      completedAt: null
    }
  });

  if (existingActiveSession) {
    return {
      ok: false as const,
      status: 409,
      reason: "Finish or exit your current stage before starting another mission.",
      chipState
    };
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
    stage,
    chipState,
    seed: `${session.id}:${stage.id}`
  };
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
    const feedback = feedbackFromStoredSession(session);

    return {
      ok: true as const,
      session,
      chipState: await getCyberChips(tenantId, userId),
      feedback,
      alreadyCompleted: true
    };
  }

  const integrityIssues = validateGameCompletionIntegrity(input, session.startedAt);

  if (integrityIssues.length > 0) {
    return {
      ok: false as const,
      status: 422,
      reason: "Game result failed server validation.",
      issues: integrityIssues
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
  const feedback = buildGameLearningFeedback({
    stageTitle: session.stage?.title ?? session.topic,
    stageTopic: session.topic,
    outcome: input.outcome,
    stars,
    score,
    mistakes: input.mistakes.length,
    summary: learningSummary
  });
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

    for (const signal of riskSignals) {
      const existingRisk = await tx.riskScore.findUnique({
        where: {
          tenantId_userId_topic: {
            tenantId,
            userId,
            topic: signal.topic
          }
        }
      });
      const nextScore = Math.max(0, Math.min(100, (existingRisk?.score ?? 35) + signal.delta));

      await tx.riskScore.upsert({
        where: {
          tenantId_userId_topic: {
            tenantId,
            userId,
            topic: signal.topic
          }
        },
        create: {
          tenantId,
          userId,
          topic: signal.topic,
          score: nextScore,
          reason: signal.reason
        },
        update: {
          score: nextScore,
          reason: signal.reason
        }
      });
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
    feedback,
    alreadyCompleted: false
  };
}

export function validateGameCompletionIntegrity(
  input: CompleteGameSessionInput,
  startedAt: Date,
  now = new Date()
): GameCompletionIntegrityIssue[] {
  const issues: GameCompletionIntegrityIssue[] = [];
  const elapsedSeconds = Math.max(0, Math.floor((now.getTime() - startedAt.getTime()) / 1000));

  if (input.outcome === "PASSED" && input.timeTaken < 3) {
    issues.push({ field: "timeTaken", reason: "Passed missions must take at least 3 seconds." });
  }

  if (input.outcome !== "ABANDONED" && input.movesUsed < 1) {
    issues.push({ field: "movesUsed", reason: "Completed missions must include at least one player move." });
  }

  if (input.timeTaken > elapsedSeconds + 30) {
    issues.push({ field: "timeTaken", reason: "Submitted duration is longer than the active server session window." });
  }

  if (input.outcome !== "PASSED" && input.clientScore > 1200) {
    issues.push({ field: "clientScore", reason: "Failed or abandoned missions cannot submit high completion scores." });
  }

  if (input.telemetryEvents.length > Math.max(12, input.movesUsed * 8 + input.boostersUsed.length + input.mistakes.length + 6)) {
    issues.push({ field: "telemetryEvents", reason: "Telemetry volume is not plausible for the submitted move count." });
  }

  return issues;
}

async function isStageUnlocked(tenantId: string, userId: string, stageId: string) {
  const stages = await getGameStages(tenantId, userId);
  return Boolean(stages.find((stage) => stage.id === stageId && stage.unlocked));
}

function feedbackFromStoredSession(session: {
  topic: string;
  outcome: "PASSED" | "FAILED" | "ABANDONED";
  stars: number;
  score: number;
  mistakes: unknown;
  telemetryEvents: unknown;
  stage?: { title: string } | null;
}): GameLearningFeedback | null {
  const summary = extractStoredLearningSummary(session.telemetryEvents);
  if (!summary) return null;

  return buildGameLearningFeedback({
    stageTitle: session.stage?.title ?? session.topic,
    stageTopic: session.topic,
    outcome: session.outcome,
    stars: session.stars,
    score: session.score,
    mistakes: extractStoredMistakeCount(session.mistakes),
    summary
  });
}

function extractStoredLearningSummary(value: unknown): GameLearningSummary | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Partial<GameLearningSummary>;
  if (!Array.isArray(candidate.behaviorSummary) || !Array.isArray(candidate.events) || !Array.isArray(candidate.riskSignals)) {
    return null;
  }

  return candidate as GameLearningSummary;
}

function extractStoredMistakeCount(value: unknown) {
  if (!value || typeof value !== "object") return 0;
  const items = (value as { items?: unknown }).items;
  return Array.isArray(items) ? items.length : 0;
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
