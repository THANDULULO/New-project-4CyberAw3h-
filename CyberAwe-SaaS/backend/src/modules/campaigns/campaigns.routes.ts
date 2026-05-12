import { Router } from "express";
import { ZodError } from "zod";
import { CampaignStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { requireAuth, requireRoles } from "../../middleware/auth.js";

export const campaignsRouter = Router();

const createCampaignSchema = z.object({
  name: z.string().min(3).max(140),
  status: z.nativeEnum(CampaignStatus).default(CampaignStatus.DRAFT),
  startDate: z.string().datetime().optional().nullable(),
  dueDate: z.string().datetime().optional().nullable(),
  userIds: z.array(z.string().uuid()).default([])
});

campaignsRouter.use(requireAuth);

campaignsRouter.get(
  "/",
  requireRoles("TENANT_ADMIN", "PLATFORM_OWNER", "DEPARTMENT_MANAGER", "CONTENT_AUTHOR", "AUDITOR"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const campaigns = await prisma.campaign.findMany({
        where: { tenantId },
        orderBy: [{ status: "asc" }, { dueDate: "asc" }],
        include: {
          assignments: {
            include: {
              user: {
                select: {
                  id: true,
                  displayName: true,
                  email: true,
                  department: { select: { name: true } }
                }
              }
            }
          }
        }
      });

      response.json({
        campaigns: campaigns.map(serializeCampaign)
      });
    } catch (error) {
      next(error);
    }
  }
);

campaignsRouter.post(
  "/",
  requireRoles("TENANT_ADMIN", "PLATFORM_OWNER", "DEPARTMENT_MANAGER", "CONTENT_AUTHOR"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const input = createCampaignSchema.parse(request.body);
      const users = await prisma.user.findMany({
        where: {
          tenantId,
          id: { in: input.userIds }
        },
        select: { id: true }
      });

      if (users.length !== input.userIds.length) {
        response.status(400).json({ message: "One or more assigned users are not in this tenant." });
        return;
      }

      const campaign = await prisma.campaign.create({
        data: {
          tenantId,
          name: input.name,
          status: input.status,
          startDate: input.startDate ? new Date(input.startDate) : null,
          dueDate: input.dueDate ? new Date(input.dueDate) : null,
          assignments: {
            create: users.map((user) => ({
              tenantId,
              userId: user.id
            }))
          }
        },
        include: {
          assignments: {
            include: {
              user: {
                select: {
                  id: true,
                  displayName: true,
                  email: true,
                  department: { select: { name: true } }
                }
              }
            }
          }
        }
      });

      response.status(201).json({ campaign: serializeCampaign(campaign) });
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({ message: "Invalid campaign payload.", issues: error.issues });
        return;
      }

      next(error);
    }
  }
);

type CampaignWithAssignments = {
  id: string;
  name: string;
  status: CampaignStatus;
  startDate: Date | null;
  dueDate: Date | null;
  assignments: Array<{
    id: string;
    assignedAt: Date;
    completedAt: Date | null;
    user: {
      id: string;
      displayName: string;
      email: string;
      department: { name: string } | null;
    };
  }>;
};

function serializeCampaign(campaign: CampaignWithAssignments) {
  const completed = campaign.assignments.filter((assignment) => assignment.completedAt).length;

  return {
    id: campaign.id,
    name: campaign.name,
    status: campaign.status,
    startDate: campaign.startDate,
    dueDate: campaign.dueDate,
    assignedUsers: campaign.assignments.length,
    completedUsers: completed,
    completionRate:
      campaign.assignments.length === 0
        ? 0
        : Math.round((completed / campaign.assignments.length) * 100),
    assignments: campaign.assignments.map((assignment) => ({
      id: assignment.id,
      assignedAt: assignment.assignedAt,
      completedAt: assignment.completedAt,
      user: assignment.user
    }))
  };
}

