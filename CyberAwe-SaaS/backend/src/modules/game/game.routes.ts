import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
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
      response.status(result.status).json({ message: result.reason });
      return;
    }

    response.json({
      session: result.session,
      chipState: result.chipState,
      alreadyCompleted: result.alreadyCompleted
    });
  } catch (error) {
    next(error);
  }
});
