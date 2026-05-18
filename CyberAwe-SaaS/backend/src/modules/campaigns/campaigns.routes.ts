import { Router } from "express";
import { ZodError } from "zod";
import { requireAuth } from "../../middleware/auth.js";
import { writeAuditLog } from "../audit/audit.service.js";
import { getDepartmentScope, requirePermission } from "../security/authorization.js";
import {
  createCampaign,
  createCampaignSchema,
  createSimulationCampaign,
  createSimulationCampaignSchema,
  getCampaignWorkspace
} from "./campaigns.service.js";

export const campaignsRouter = Router();

campaignsRouter.use(requireAuth);

campaignsRouter.get("/", requirePermission("campaigns.read"), async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const departmentScopeId = getDepartmentScope(auth, "campaigns.read");

    if (departmentScopeId === undefined) {
      response.status(403).json({ message: "Department manager account is not assigned to a department." });
      return;
    }

    response.json(await getCampaignWorkspace(auth.tenantId, departmentScopeId));
  } catch (error) {
    next(error);
  }
});

campaignsRouter.post("/", requirePermission("campaigns.create"), async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const departmentScopeId = getDepartmentScope(auth, "campaigns.create");

    if (departmentScopeId === undefined) {
      response.status(403).json({ message: "Department manager account is not assigned to a department." });
      return;
    }

    const result = await createCampaign(
      auth.tenantId,
      createCampaignSchema.parse(request.body),
      departmentScopeId
    );

    if (!result.ok) {
      await writeAuditLog({
        request,
        tenantId: auth.tenantId,
        actorUserId: auth.userId,
        actorEmail: auth.email,
        actorRoles: auth.roles,
        action: "CAMPAIGN_CREATE_DENIED",
        targetType: "Campaign",
        outcome: result.status === 403 ? "DENIED" : "FAILURE",
        reason: result.reason,
        metadata: {
          requestedAudienceDepartmentId: request.body?.audienceDepartmentId
        }
      });
      response.status(result.status).json({ message: result.reason });
      return;
    }

    await writeAuditLog({
      request,
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRoles: auth.roles,
      action: "CAMPAIGN_CREATED",
      targetType: "Campaign",
      targetId: result.campaign.id,
      metadata: {
        name: result.campaign.name,
        assignedUsers: result.assignedUsers,
        audienceDepartmentId: result.campaign.audienceDepartmentId,
        audienceRole: result.campaign.audienceRole,
        audienceCategory: result.campaign.audienceCategory
      }
    });

    response.status(201).json(result);
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid campaign payload.", issues: error.issues });
      return;
    }

    next(error);
  }
});

campaignsRouter.post("/simulations", requirePermission("campaigns.create"), async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const departmentScopeId = getDepartmentScope(auth, "campaigns.create");

    if (departmentScopeId === undefined) {
      response.status(403).json({ message: "Department manager account is not assigned to a department." });
      return;
    }

    const result = await createSimulationCampaign(
      auth.tenantId,
      createSimulationCampaignSchema.parse(request.body),
      departmentScopeId
    );

    if (!result.ok) {
      await writeAuditLog({
        request,
        tenantId: auth.tenantId,
        actorUserId: auth.userId,
        actorEmail: auth.email,
        actorRoles: auth.roles,
        action: "SIMULATION_CAMPAIGN_CREATE_DENIED",
        targetType: "SimulationTemplate",
        targetId: request.body?.templateId,
        outcome: result.status === 403 ? "DENIED" : "FAILURE",
        reason: result.reason,
        metadata: {
          requestedAudienceDepartmentId: request.body?.audienceDepartmentId
        }
      });
      response.status(result.status).json({ message: result.reason });
      return;
    }

    await writeAuditLog({
      request,
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRoles: auth.roles,
      action: "SIMULATION_CAMPAIGN_CREATED",
      targetType: "SimulationTemplate",
      targetId: result.template.id,
      metadata: {
        title: result.template.title,
        assignedUsers: result.assignedUsers,
        attemptsCreated: result.attemptsCreated,
        notificationCount: result.notificationCount
      }
    });

    response.status(201).json(result);
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid simulation campaign payload.", issues: error.issues });
      return;
    }

    next(error);
  }
});
