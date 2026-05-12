import { CampaignStatus, InstitutionCategory, Role } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";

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

export async function getCampaignWorkspace(tenantId: string) {
  const [campaigns, contentModules, departments] = await Promise.all([
    prisma.campaign.findMany({
      where: { tenantId },
      orderBy: { updatedAt: "desc" },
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
      where: { tenantId },
      orderBy: { name: "asc" }
    })
  ]);

  return { campaigns, contentModules, departments };
}

export async function createCampaign(tenantId: string, input: CreateCampaignInput) {
  const contentModule = await prisma.contentModule.findFirst({
    where: {
      id: input.contentModuleId,
      tenantId,
      isPlatform: false
    }
  });

  if (!contentModule) {
    return { ok: false as const, reason: "Tenant content module not found." };
  }

  const users = await prisma.user.findMany({
    where: {
      tenantId,
      status: "ACTIVE",
      ...(input.audienceDepartmentId ? { departmentId: input.audienceDepartmentId } : {}),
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
      audienceDepartmentId: input.audienceDepartmentId || null,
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

  return { ok: true as const, campaign, assignedUsers: users.length };
}
