import { Router } from "express";
import { env } from "../../config/env.js";
import { requireAuth } from "../../middleware/auth.js";
import { requirePermission } from "../security/authorization.js";
import { getCampaignAIReport, getRiskNarrative } from "./ai.service.js";

export const aiRouter = Router();

aiRouter.use(requireAuth);

aiRouter.get("/risk-narrative", async (request, response, next) => {
  try {
    if (!env.anthropicApiKey) {
      response.status(503).json({ narrative: null, available: false, message: "AI features are not configured on this instance." });
      return;
    }
    const userId = request.auth?.userId;
    const tenantId = request.auth?.tenantId;
    if (!userId || !tenantId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }
    const narrative = await getRiskNarrative(userId, tenantId);
    response.json({ narrative, available: true });
  } catch (error) {
    next(error);
  }
});

// Admin: generate a risk narrative about a specific user
aiRouter.get("/user-narrative/:userId", requirePermission("users.read"), async (request, response, next) => {
  try {
    if (!env.anthropicApiKey) {
      response.status(503).json({ narrative: null, available: false, message: "AI features are not configured on this instance." });
      return;
    }
    const tenantId = request.auth?.tenantId;
    if (!tenantId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }
    const narrative = await getRiskNarrative(request.params.userId, tenantId);
    response.json({ narrative, available: true });
  } catch (error) {
    next(error);
  }
});

aiRouter.post("/campaign-report/:campaignId", requirePermission("campaigns.read"), async (request, response, next) => {
  try {
    if (!env.anthropicApiKey) {
      response.status(503).json({ report: null, available: false, message: "AI features are not configured on this instance." });
      return;
    }
    const tenantId = request.auth?.tenantId;
    if (!tenantId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }
    const report = await getCampaignAIReport(request.params.campaignId, tenantId);
    response.json({ report, available: true });
  } catch (error) {
    next(error);
  }
});
