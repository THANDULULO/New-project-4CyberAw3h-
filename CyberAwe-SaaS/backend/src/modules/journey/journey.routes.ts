import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { requirePermission } from "../security/authorization.js";
import { getJourney, getTopicCoverage } from "./journey.service.js";

export const journeyRouter = Router();

journeyRouter.use(requireAuth);

// Where the signed-in learner is on baseline > quiz > game > simulation, what
// to do next, and which core topics to revisit.
journeyRouter.get("/", async (request, response, next) => {
  try {
    const tenantId = request.auth?.tenantId;
    const userId = request.auth?.userId;

    if (!tenantId || !userId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    response.json(await getJourney(tenantId, userId));
  } catch (error) {
    next(error);
  }
});

// Admin: which core topics have published content and an active campaign.
journeyRouter.get("/coverage", requirePermission("campaigns.read"), async (request, response, next) => {
  try {
    const tenantId = request.auth?.tenantId;

    if (!tenantId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    response.json({ topics: await getTopicCoverage(tenantId) });
  } catch (error) {
    next(error);
  }
});
