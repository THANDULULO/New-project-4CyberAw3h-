import { GameOutcome, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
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
  const [rawStages, sessions] = await Promise.all([
    prisma.gameStage.findMany({
      where: {
        OR: [{ isPlatform: true }, { tenantId }]
      },
      orderBy: [{ world: "asc" }, { levelNumber: "asc" }, { isPlatform: "asc" }, { createdAt: "asc" }]
    }),
    prisma.gameSession.findMany({
      where: { tenantId, userId, completedAt: { not: null } },
      select: { stageId: true, stars: true, score: true }
    })
  ]);
  const stages = dedupeGameStages(rawStages, tenantId);
  const playableStages = stages.filter((stage) => !isMatchSecuritySymbolsStage(stage.objectives));

  const bestByStage = sessions.reduce<Record<string, { stars: number; score: number }>>((acc, session) => {
    if (!session.stageId) return acc;
    const current = acc[session.stageId];
    if (!current || session.stars > current.stars || session.score > current.score) {
      acc[session.stageId] = { stars: session.stars, score: session.score };
    }
    return acc;
  }, {});

  return playableStages.map((stage, index) => {
    const previousStage = playableStages[index - 1];
    const isFirstStage = index === 0;
    const previousCleared = previousStage ? (bestByStage[previousStage.id]?.stars ?? 0) >= 1 : true;

    return {
      ...stage,
      best: bestByStage[stage.id] ?? { stars: 0, score: 0 },
      unlocked: isFirstStage || previousCleared
    };
  });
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
        stage,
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
    stage,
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
