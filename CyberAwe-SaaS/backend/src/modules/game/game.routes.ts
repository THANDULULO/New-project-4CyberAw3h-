import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { writeAuditLog } from "../audit/audit.service.js";
import {
  completeGameSession,
  completeGameSessionSchema,
  getCyberChips,
  getGameProfile,
  getGameStages,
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

gameRouter.post("/session/start", async (request, response, next) => {
  try {
    const tenantId = request.auth?.tenantId;
    const userId = request.auth?.userId;

    if (!tenantId || !userId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const result = await startGameSession({
      tenantId,
      userId,
      input: startGameSessionSchema.parse(request.body)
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

    const result = await completeGameSession({
      tenantId,
      userId,
      input: completeGameSessionSchema.parse(request.body)
    });

    if (!result.ok) {
      response.status(result.status).json({
        message: result.reason,
        issues: "issues" in result ? result.issues : undefined
      });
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

    response.json({
      session: result.session,
      chipState: result.chipState,
      feedback: result.feedback,
      alreadyCompleted: result.alreadyCompleted
    });
  } catch (error) {
    next(error);
  }
});
