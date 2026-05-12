import { Router } from "express";
import { ZodError } from "zod";
import { requireAuth, requireRoles } from "../../middleware/auth.js";
import { createCampaign, createCampaignSchema, getCampaignWorkspace } from "./campaigns.service.js";

export const campaignsRouter = Router();

campaignsRouter.use(requireAuth);
campaignsRouter.use(requireRoles("TENANT_ADMIN", "PLATFORM_OWNER", "DEPARTMENT_MANAGER", "CONTENT_AUTHOR"));

campaignsRouter.get("/", async (request, response, next) => {
  try {
    const tenantId = request.auth?.tenantId;

    if (!tenantId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    response.json(await getCampaignWorkspace(tenantId));
  } catch (error) {
    next(error);
  }
});

campaignsRouter.post("/", async (request, response, next) => {
  try {
    const tenantId = request.auth?.tenantId;

    if (!tenantId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const result = await createCampaign(tenantId, createCampaignSchema.parse(request.body));

    if (!result.ok) {
      response.status(404).json({ message: result.reason });
      return;
    }

    response.status(201).json(result);
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid campaign payload.", issues: error.issues });
      return;
    }

    next(error);
  }
});
