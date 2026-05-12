import { Router } from "express";
import { GameOutcome } from "@prisma/client";
import { ZodError } from "zod";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { requireAuth, requireRoles } from "../../middleware/auth.js";

export const gameRouter = Router();

const gameOutcomeSchema = z.object({
  topic: z.string().min(2).max(80),
  stageTitle: z.string().min(2).max(120),
  outcome: z.nativeEnum(GameOutcome),
  score: z.coerce.number().int().min(0).max(1000).default(0),
  stars: z.coerce.number().int().min(0).max(3).default(0),
  mistakes: z.array(z.string()).default([])
});
const gameStageSchema = z.object({
  title: z.string().min(2).max(120),
  world: z.string().min(2).max(80).default("Core"),
  topic: z.string().min(2).max(80),
  levelNumber: z.coerce.number().int().min(1),
  difficulty: z.string().min(2).max(80).default("FOUNDATIONAL"),
  objectives: z.array(z.string()).default([]),
  maxMoves: z.coerce.number().int().min(1).optional().nullable(),
  chipCostOnFail: z.coerce.number().int().min(0).max(5).default(1),
  xpReward: z.coerce.number().int().min(1).max(1000).default(50),
  isPlatform: z.boolean().default(false)
});

gameRouter.use(requireAuth);

gameRouter.get("/stages", async (request, response, next) => {
  try {
    const tenantId = request.auth?.tenantId;

    if (!tenantId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const stages = await prisma.gameStage.findMany({
      where: { OR: [{ tenantId }, { isPlatform: true }] },
      orderBy: [{ world: "asc" }, { levelNumber: "asc" }]
    });

    response.json({ stages });
  } catch (error) {
    next(error);
  }
});

gameRouter.post(
  "/stages",
  requireRoles("TENANT_ADMIN", "PLATFORM_OWNER", "CONTENT_AUTHOR"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const input = gameStageSchema.parse(request.body);
      const stage = await prisma.gameStage.create({
        data: {
          tenantId: input.isPlatform ? null : tenantId,
          title: input.title,
          world: input.world,
          topic: input.topic,
          levelNumber: input.levelNumber,
          difficulty: input.difficulty,
          objectives: input.objectives,
          maxMoves: input.maxMoves,
          chipCostOnFail: input.chipCostOnFail,
          xpReward: input.xpReward,
          isPlatform: input.isPlatform
        }
      });

      response.status(201).json({ stage });
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({ message: "Invalid game stage.", issues: error.issues });
        return;
      }

      next(error);
    }
  }
);

gameRouter.get("/next-stage", async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const [user, highestRisk] = await Promise.all([
      prisma.user.findUnique({
        where: { id: auth.userId },
        include: { tenant: true }
      }),
      prisma.riskScore.findFirst({
        where: { tenantId: auth.tenantId, userId: auth.userId },
        orderBy: { score: "desc" }
      })
    ]);

    if (!user) {
      response.status(404).json({ message: "User not found." });
      return;
    }

    const topic = highestRisk?.topic ?? "Password Security";

    response.json({
      stage: {
        title: topic === "Phishing Awareness" ? "Link Labyrinth" : "Password Fortress",
        topic,
        difficulty: highestRisk && highestRisk.score >= 60 ? "ADAPTIVE_HARD" : "FOUNDATIONAL",
        xpReward: highestRisk && highestRisk.score >= 60 ? 100 : 70,
        chipCostOnFail: 1,
        objectives: [
          `Practice ${topic.toLowerCase()} decisions`,
          "Avoid high-risk actions",
          "Report suspicious signals quickly"
        ]
      },
      user: {
        cyberChips: user.cyberChips,
        maxCyberChips: user.tenant.maxCyberChips,
        xp: user.xp
      }
    });
  } catch (error) {
    next(error);
  }
});

gameRouter.post("/outcomes", async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const input = gameOutcomeSchema.parse(request.body);
    const chipsConsumed = input.outcome === GameOutcome.FAILED ? 1 : 0;
    const xpEarned = input.outcome === GameOutcome.PASSED ? 80 + input.stars * 10 : 20;
    const riskDelta = input.outcome === GameOutcome.FAILED ? 12 : -8;

    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUniqueOrThrow({
        where: { id: auth.userId }
      });

      const nextChips = Math.max(0, user.cyberChips - chipsConsumed);
      const nextXp = user.xp + xpEarned;

      const session = await tx.gameSession.create({
        data: {
          tenantId: auth.tenantId,
          userId: auth.userId,
          topic: input.topic,
          outcome: input.outcome,
          score: input.score,
          stars: input.stars,
          xpEarned,
          chipsConsumed,
          mistakes: input.mistakes,
          riskSignals: {
            source: "game",
            riskDelta,
            stageTitle: input.stageTitle
          },
          completedAt: new Date()
        }
      });

      await tx.user.update({
        where: { id: auth.userId },
        data: {
          cyberChips: nextChips,
          xp: nextXp
        }
      });

      const risk = await tx.riskScore.upsert({
        where: {
          tenantId_userId_topic: {
            tenantId: auth.tenantId,
            userId: auth.userId,
            topic: input.topic
          }
        },
        update: {
          score: { increment: riskDelta },
          reason:
            input.outcome === GameOutcome.FAILED
              ? "Game stage failure increased this behavioral risk signal."
              : "Game stage success reduced this behavioral risk signal."
        },
        create: {
          tenantId: auth.tenantId,
          userId: auth.userId,
          topic: input.topic,
          score: input.outcome === GameOutcome.FAILED ? 55 : 25,
          reason: "Game stage outcome initialized this behavioral risk signal."
        }
      });

      if (chipsConsumed) {
        await tx.cyberChipLedger.create({
          data: {
            tenantId: auth.tenantId,
            userId: auth.userId,
            eventType: "SPENT",
            amount: -chipsConsumed,
            balanceAfter: nextChips,
            reason: `Failed ${input.stageTitle}`,
            metadata: { topic: input.topic }
          }
        });
      }

      return { session, risk, cyberChips: nextChips, xp: nextXp };
    });

    response.status(201).json(result);
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid game outcome.", issues: error.issues });
      return;
    }

    next(error);
  }
});
