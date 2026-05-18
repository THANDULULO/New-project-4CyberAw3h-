import { CampaignStatus, InstitutionCategory, Role } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { notifyCampaignAssigned } from "../notifications/notifications.service.js";

export const createCampaignSchema = z.object({
  name: z.string().min(3).max(140),
  description: z.string().max(700).optional().default(""),
  contentModuleId: z.string().min(1),
  status: z.nativeEnum(CampaignStatus).default(CampaignStatus.ACTIVE),
  startDate: z.string().datetime().optional().or(z.literal("")),
  dueDate: z.string().datetime().optional().or(z.literal("")),
  audienceDepartmentId: z.string().optional().or(z.literal("")),
  audienceRole: z.nativeEnum(Role).optional().or(z.literal("")),
  audienceCategory: z.nativeEnum(InstitutionCategory).optional().or(z.literal(""))
});

export type CreateCampaignInput = z.infer<typeof createCampaignSchema>;

export async function getCampaignWorkspace(tenantId: string, departmentScopeId?: string | null) {
  const campaignWhere = departmentScopeId
    ? {
        tenantId,
        assignments: {
          some: {
            user: {
              departmentId: departmentScopeId
            }
          }
        }
      }
    : { tenantId };

  const [campaigns, contentModules, departments, audienceUsers] = await Promise.all([
    prisma.campaign.findMany({
      where: campaignWhere,
      orderBy: { updatedAt: "desc" },
      include: {
        contentModule: true,
        assignments: {
          where: departmentScopeId
            ? {
                user: {
                  departmentId: departmentScopeId
                }
              }
            : undefined,
          include: {
            user: {
              select: {
                id: true,
                displayName: true,
                email: true,
                institutionCategory: true,
                department: { select: { id: true, name: true } }
              }
            }
          },
          orderBy: { assignedAt: "desc" }
        }
      }
    }),
    prisma.contentModule.findMany({
      where: {
        tenantId,
        isPlatform: false
      },
      orderBy: [{ status: "asc" }, { title: "asc" }]
    }),
    prisma.department.findMany({
      where: {
        tenantId,
        ...(departmentScopeId ? { id: departmentScopeId } : {})
      },
      orderBy: { name: "asc" }
    }),
    prisma.user.findMany({
      where: {
        tenantId,
        status: "ACTIVE",
        ...(departmentScopeId ? { departmentId: departmentScopeId } : {})
      },
      orderBy: { displayName: "asc" },
      select: {
        id: true,
        displayName: true,
        email: true,
        departmentId: true,
        institutionCategory: true,
        roleAssignments: {
          where: { tenantId },
          select: { role: true }
        }
      }
    })
  ]);

  return {
    campaigns,
    contentModules,
    departments,
    audienceUsers: audienceUsers.map((user) => ({
      id: user.id,
      displayName: user.displayName,
      email: user.email,
      departmentId: user.departmentId,
      institutionCategory: user.institutionCategory,
      roles: user.roleAssignments.map((assignment) => assignment.role)
    }))
  };
}

export async function createCampaign(
  tenantId: string,
  input: CreateCampaignInput,
  departmentScopeId?: string | null
) {
  const contentModule = await prisma.contentModule.findFirst({
    where: {
      id: input.contentModuleId,
      tenantId,
      isPlatform: false
    }
  });

  if (!contentModule) {
    return { ok: false as const, status: 404, reason: "Institution content module not found." };
  }

  if (departmentScopeId && input.audienceDepartmentId && input.audienceDepartmentId !== departmentScopeId) {
    return {
      ok: false as const,
      status: 403,
      reason: "Department managers can only create campaigns for their own department."
    };
  }

  const effectiveAudienceDepartmentId = (departmentScopeId ?? input.audienceDepartmentId) || null;

  if (effectiveAudienceDepartmentId) {
    const department = await prisma.department.findFirst({
      where: {
        id: effectiveAudienceDepartmentId,
        tenantId
      }
    });

    if (!department) {
      return { ok: false as const, status: 400, reason: "Audience department does not belong to this workspace." };
    }
  }

  const users = await prisma.user.findMany({
    where: {
      tenantId,
      status: "ACTIVE",
      ...(effectiveAudienceDepartmentId ? { departmentId: effectiveAudienceDepartmentId } : {}),
      ...(input.audienceCategory ? { institutionCategory: input.audienceCategory } : {}),
      ...(input.audienceRole
        ? {
            roleAssignments: {
              some: {
                tenantId,
                role: input.audienceRole
              }
            }
          }
        : {})
    },
    select: { id: true }
  });

  const campaign = await prisma.campaign.create({
    data: {
      tenantId,
      contentModuleId: input.contentModuleId,
      name: input.name,
      description: input.description,
      status: input.status,
      startDate: input.startDate ? new Date(input.startDate) : null,
      dueDate: input.dueDate ? new Date(input.dueDate) : null,
      audienceDepartmentId: effectiveAudienceDepartmentId,
      audienceRole: input.audienceRole || null,
      audienceCategory: input.audienceCategory || null,
      assignments: {
        create: users.map((user) => ({
          tenantId,
          userId: user.id
        }))
      }
    },
    include: {
      contentModule: true,
      assignments: {
        include: {
          user: {
            select: {
              id: true,
              displayName: true,
              email: true,
              institutionCategory: true,
              department: { select: { id: true, name: true } }
            }
          }
        }
      }
    }
  });

  const notificationCount = await notifyCampaignAssigned(tenantId, campaign.id);

  return { ok: true as const, campaign, assignedUsers: users.length, notificationCount };
}
