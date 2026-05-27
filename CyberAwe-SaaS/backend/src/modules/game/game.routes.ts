import { Router } from "express";
import { LearningEventType } from "@prisma/client";
import { requireAuth } from "../../middleware/auth.js";
import { writeAuditLog } from "../audit/audit.service.js";
import { getGameCompletionRiskSignal, recordLearningEvent } from "../learning/learningEvents.service.js";
import {
  completeGameSession,
  completeGameSessionSchema,
  getCyberChips,
  getGameLeaderboard,
  getGameProfile,
  getGameStages,
  gameLeaderboardQuerySchema,
  startGameSession,
  startGameSessionSchema
} from "./game.service.js";

export const gameRouter = Router();

gameRouter.use(requireAuth);

gameRouter.get("/profile", async (request, response, next) => {
  try {
    const tenantId = request.auth?.tenantId;
    const userId = request.auth?.userId;

    if (!tenantId || !userId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    response.json({ profile: await getGameProfile(tenantId, userId) });
  } catch (error) {
    next(error);
  }
});

gameRouter.get("/chips", async (request, response, next) => {
  try {
    const tenantId = request.auth?.tenantId;
    const userId = request.auth?.userId;

    if (!tenantId || !userId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    response.json({ chips: await getCyberChips(tenantId, userId) });
  } catch (error) {
    next(error);
  }
});

gameRouter.get("/stages", async (request, response, next) => {
  try {
    const tenantId = request.auth?.tenantId;
    const userId = request.auth?.userId;

    if (!tenantId || !userId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    response.json({ stages: await getGameStages(tenantId, userId) });
  } catch (error) {
    next(error);
  }
});

gameRouter.get("/leaderboard", async (request, response, next) => {
  try {
    const tenantId = request.auth?.tenantId;
    const userId = request.auth?.userId;

    if (!tenantId || !userId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const input = gameLeaderboardQuerySchema.parse(request.query);
    response.json({
      leaderboard: await getGameLeaderboard({
        tenantId,
        userId,
        departmentId: request.auth?.departmentId ?? null,
        input
      })
    });
  } catch (error) {
    next(error);
  }
});

gameRouter.post("/session/start", async (request, response, next) => {
  try {
    const tenantId = request.auth?.tenantId;
    const userId = request.auth?.userId;

    if (!tenantId || !userId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const input = startGameSessionSchema.parse(request.body);
    const result = await startGameSession({
      tenantId,
      userId,
      input
    });

    if (!result.ok) {
      response.status(result.status).json({ message: result.reason, chips: result.chipState });
      return;
    }

    await writeAuditLog({
      request,
      tenantId,
      actorUserId: userId,
      actorEmail: request.auth?.email,
      actorRoles: request.auth?.roles,
      action: "GAME_SESSION_STARTED",
      targetType: "GameSession",
      targetId: result.session.id,
      metadata: {
        stageId: result.stage.id,
        topic: result.stage.topic
      }
    });

    await recordLearningEvent({
      tenantId,
      userId,
      eventType: LearningEventType.GAME_STARTED,
      targetType: "GameSession",
      targetId: result.session.id,
      topic: result.stage.topic,
      riskSignal: "game_started",
      metadata: {
        stageId: result.stage.id,
        stageTitle: result.stage.title,
        world: result.stage.world,
        levelNumber: result.stage.levelNumber,
        difficulty: result.stage.difficulty
      }
    });

    response.status(201).json({
      session: result.session,
      stage: result.stage,
      chipState: result.chipState,
      seed: result.seed
    });
  } catch (error) {
    next(error);
  }
});

gameRouter.post("/session/complete", async (request, response, next) => {
  try {
    const tenantId = request.auth?.tenantId;
    const userId = request.auth?.userId;

    if (!tenantId || !userId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const input = completeGameSessionSchema.parse(request.body);
    const result = await completeGameSession({
      tenantId,
      userId,
      input
    });

    if (!result.ok) {
      response.status(result.status).json({ message: result.reason });
      return;
    }

    await writeAuditLog({
      request,
      tenantId,
      actorUserId: userId,
      actorEmail: request.auth?.email,
      actorRoles: request.auth?.roles,
      action: "GAME_SESSION_COMPLETED",
      targetType: "GameSession",
      targetId: result.session.id,
      outcome: result.session.outcome === "PASSED" ? "SUCCESS" : "FAILURE",
      metadata: {
        outcome: result.session.outcome,
        score: result.session.score,
        stars: result.session.stars,
        xpEarned: result.session.xpEarned,
        chipsConsumed: result.session.chipsConsumed,
        telemetryEvents:
          typeof result.session.telemetryEvents === "object" && result.session.telemetryEvents !== null
            ? "recorded"
            : "none"
      }
    });

    await recordLearningEvent({
      tenantId,
      userId,
      eventType: LearningEventType.GAME_COMPLETED,
      targetType: "GameSession",
      targetId: result.session.id,
      topic: result.session.topic,
      durationSeconds: input.timeTaken,
      riskSignal: getGameCompletionRiskSignal({
        outcome: result.session.outcome,
        mistakes: input.mistakes.length,
        durationSeconds: input.timeTaken
      }),
      metadata: {
        stageId: result.session.stageId,
        stageTitle: result.session.stage?.title ?? null,
        outcome: result.session.outcome,
        score: result.session.score,
        stars: result.session.stars,
        xpEarned: result.session.xpEarned,
        chipsConsumed: result.session.chipsConsumed,
        movesUsed: input.movesUsed,
        mistakes: input.mistakes.length,
        telemetryEvents: input.telemetryEvents.length
      }
    });

    response.json({
      session: result.session,
      chipState: result.chipState,
      coachingFeedback: result.coachingFeedback,
      alreadyCompleted: result.alreadyCompleted
    });
  } catch (error) {
    next(error);
  }
});
