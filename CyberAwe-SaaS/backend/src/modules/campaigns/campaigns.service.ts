import {
  CampaignStatus,
  ContentStatus,
  InstitutionCategory,
  NotificationType,
  Role,
  SimulationAttemptStatus,
  UserStatus
} from "@prisma/client";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import {
  createNotificationsForUsers,
  notifyCampaignAssigned
} from "../notifications/notifications.service.js";

const campaignAssignmentUserSelect = {
  id: true,
  displayName: true,
  email: true,
  institutionCategory: true,
  department: { select: { id: true, name: true } }
} satisfies Prisma.UserSelect;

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

export const createSimulationCampaignSchema = z.object({
  name: z.string().min(3).max(140),
  templateId: z.string().min(1),
  dueDate: z.string().datetime().optional().or(z.literal("")),
  audienceDepartmentId: z.string().optional().or(z.literal("")),
  audienceRole: z.nativeEnum(Role).optional().or(z.literal("")),
  audienceCategory: z.nativeEnum(InstitutionCategory).optional().or(z.literal(""))
});

export type CreateSimulationCampaignInput = z.infer<typeof createSimulationCampaignSchema>;

export const campaignReminderSchema = z.object({
  assignmentIds: z.array(z.string().min(1)).optional().default([]),
  message: z.string().trim().max(500).optional().default("")
});

export type CampaignReminderInput = z.infer<typeof campaignReminderSchema>;

type CampaignAssignmentWithEvidence = {
  id: string;
  assignedAt: Date;
  completedAt: Date | null;
  user: {
    id: string;
    displayName: string;
    email: string;
    institutionCategory: InstitutionCategory;
    department: { id: string; name: string } | null;
  };
  quizAttempts: Array<{
    id: string;
    score: number;
    passed: boolean;
    weakTopics: string[];
    createdAt: Date;
  }>;
};

type CampaignWithEvidence = {
  id: string;
  tenantId: string;
  contentModuleId: string | null;
  name: string;
  description: string | null;
  status: CampaignStatus;
  startDate: Date | null;
  dueDate: Date | null;
  audienceDepartmentId: string | null;
  audienceRole: Role | null;
  audienceCategory: InstitutionCategory | null;
  createdAt: Date;
  updatedAt: Date;
  contentModule: {
    id: string;
    title: string;
    topic: string;
    contentType: ContentStatus | string;
    difficulty: string;
    estimatedMinutes: number | null;
    summary: string | null;
    status: ContentStatus;
  } | null;
  assignments: CampaignAssignmentWithEvidence[];
};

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

  const [campaigns, contentModules, departments, audienceUsers, simulationTemplates, simulationAttempts] = await Promise.all([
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
              select: campaignAssignmentUserSelect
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
        status: UserStatus.ACTIVE,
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
    }),
    prisma.simulationTemplate.findMany({
      where: {
        status: ContentStatus.PUBLISHED,
        OR: [{ tenantId }, { isPlatform: true }]
      },
      orderBy: [{ tenantId: "desc" }, { difficulty: "asc" }, { title: "asc" }]
    }),
    prisma.simulationAttempt.findMany({
      where: {
        tenantId,
        ...(departmentScopeId
          ? {
              user: {
                departmentId: departmentScopeId
              }
            }
          : {})
      },
      include: {
        template: true,
        user: {
          select: campaignAssignmentUserSelect
        }
      },
      orderBy: { assignedAt: "desc" },
      take: 100
    })
  ]);

  return {
    campaigns,
    contentModules,
    departments,
    simulationTemplates,
    simulationAttempts,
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

export async function getCampaignDetail(
  tenantId: string,
  campaignId: string,
  departmentScopeId?: string | null
) {
  const campaign = await prisma.campaign.findFirst({
    where: {
      id: campaignId,
      tenantId,
      ...(departmentScopeId
        ? {
            assignments: {
              some: {
                user: {
                  departmentId: departmentScopeId
                }
              }
            }
          }
        : {})
    },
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
            select: campaignAssignmentUserSelect
          },
          quizAttempts: {
            orderBy: { createdAt: "desc" }
          }
        },
        orderBy: { assignedAt: "desc" }
      }
    }
  });

  if (!campaign) {
    return { ok: false as const, status: 404, reason: "Campaign not found." };
  }

  return {
    ok: true as const,
    campaign,
    summary: buildCampaignEvidenceSummary(campaign),
    departmentBreakdown: buildDepartmentBreakdown(campaign),
    weakTopics: buildWeakTopicBreakdown(campaign),
    evidenceTimeline: buildEvidenceTimeline(campaign),
    recommendedActions: buildCampaignRecommendedActions(campaign)
  };
}

export async function sendCampaignReminders(
  tenantId: string,
  campaignId: string,
  input: CampaignReminderInput,
  departmentScopeId?: string | null
) {
  const detail = await getCampaignDetail(tenantId, campaignId, departmentScopeId);

  if (!detail.ok) return detail;

  const selectedIds = new Set(input.assignmentIds);
  const incompleteAssignments = detail.campaign.assignments.filter(
    (assignment) =>
      !assignment.completedAt &&
      (selectedIds.size === 0 || selectedIds.has(assignment.id))
  );

  if (incompleteAssignments.length === 0) {
    return {
      ok: false as const,
      status: 400,
      reason: "No incomplete assignments match this reminder request."
    };
  }

  const moduleTitle = detail.campaign.contentModule?.title ?? detail.campaign.name;
  const notificationCount = await createNotificationsForUsers({
    tenantId,
    userIds: incompleteAssignments.map((assignment) => assignment.user.id),
    type: NotificationType.TRAINING_DUE,
    title: `Training reminder: ${moduleTitle}`,
    message:
      input.message ||
      `${detail.campaign.name} is still open in your CyberAw3h training workspace${
        detail.campaign.dueDate
          ? ` and due on ${detail.campaign.dueDate.toLocaleDateString("en-ZA")}`
          : ""
      }.`,
    targetUrl: "/app/training",
    dedupeKeyPrefix: `campaign:${detail.campaign.id}:manual-reminder:${Date.now()}`,
    metadata: {
      campaignId: detail.campaign.id,
      moduleId: detail.campaign.contentModuleId ?? "",
      campaignName: detail.campaign.name,
      reminderType: "manual-follow-up"
    }
  });

  return {
    ok: true as const,
    remindedUsers: incompleteAssignments.length,
    notificationCount
  };
}

export async function markCampaignComplete(
  tenantId: string,
  campaignId: string,
  departmentScopeId?: string | null
) {
  if (departmentScopeId) {
    return {
      ok: false as const,
      status: 403,
      reason: "Department-scoped managers cannot close a tenant-wide campaign."
    };
  }

  const campaign = await prisma.campaign.findFirst({
    where: { id: campaignId, tenantId }
  });

  if (!campaign) {
    return { ok: false as const, status: 404, reason: "Campaign not found." };
  }

  const updatedCampaign = await prisma.campaign.update({
    where: { id: campaign.id },
    data: { status: CampaignStatus.COMPLETED },
    include: {
      contentModule: true,
      assignments: {
        include: {
          user: { select: campaignAssignmentUserSelect },
          quizAttempts: { orderBy: { createdAt: "desc" } }
        },
        orderBy: { assignedAt: "desc" }
      }
    }
  });

  return {
    ok: true as const,
    campaign: updatedCampaign,
    summary: buildCampaignEvidenceSummary(updatedCampaign)
  };
}

export async function exportCampaignEvidenceCsv(
  tenantId: string,
  campaignId: string,
  departmentScopeId?: string | null
) {
  const detail = await getCampaignDetail(tenantId, campaignId, departmentScopeId);

  if (!detail.ok) return detail;

  const headers = [
    "Campaign",
    "Module",
    "Topic",
    "Learner",
    "Email",
    "Department",
    "Category",
    "Assigned At",
    "Completed At",
    "Status",
    "Latest Quiz Score",
    "Latest Quiz Passed",
    "Quiz Attempts",
    "Weak Topics"
  ];
  const rows = detail.campaign.assignments.map((assignment) => {
    const latestAttempt = assignment.quizAttempts[0];

    return [
      detail.campaign.name,
      detail.campaign.contentModule?.title ?? "",
      detail.campaign.contentModule?.topic ?? "",
      assignment.user.displayName,
      assignment.user.email,
      assignment.user.department?.name ?? "Unassigned",
      assignment.user.institutionCategory,
      assignment.assignedAt.toISOString(),
      assignment.completedAt?.toISOString() ?? "",
      getAssignmentEvidenceStatus(assignment, detail.campaign.dueDate),
      latestAttempt?.score.toString() ?? "",
      latestAttempt ? (latestAttempt.passed ? "Yes" : "No") : "",
      assignment.quizAttempts.length.toString(),
      Array.from(new Set(assignment.quizAttempts.flatMap((attempt) => attempt.weakTopics))).join("; ")
    ];
  });

  return {
    ok: true as const,
    fileName: `${slugify(detail.campaign.name)}-campaign-evidence.csv`,
    csv: [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\n")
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
      status: UserStatus.ACTIVE,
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

export async function createSimulationCampaign(
  tenantId: string,
  input: CreateSimulationCampaignInput,
  departmentScopeId?: string | null
) {
  const template = await prisma.simulationTemplate.findFirst({
    where: {
      id: input.templateId,
      status: ContentStatus.PUBLISHED,
      OR: [{ tenantId }, { isPlatform: true }]
    }
  });

  if (!template) {
    return { ok: false as const, status: 404, reason: "Simulation template not found." };
  }

  if (departmentScopeId && input.audienceDepartmentId && input.audienceDepartmentId !== departmentScopeId) {
    return {
      ok: false as const,
      status: 403,
      reason: "Department managers can only assign simulations to their own department."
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
      status: UserStatus.ACTIVE,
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

  if (users.length === 0) {
    return { ok: false as const, status: 400, reason: "No active users match this simulation audience." };
  }

  const assignedAt = new Date();
  const attempts = await prisma.simulationAttempt.createMany({
    data: users.map((user) => ({
      tenantId,
      userId: user.id,
      templateId: template.id,
      status: SimulationAttemptStatus.ASSIGNED,
      assignedAt
    }))
  });
  const dueDate = input.dueDate ? new Date(input.dueDate) : null;
  const notificationCount = await createNotificationsForUsers({
    tenantId,
    userIds: users.map((user) => user.id),
    type: NotificationType.SIMULATION_DUE,
    title: `Simulation assigned: ${template.title}`,
    message: `${input.name} is ready in your simulation lab${dueDate ? ` and due on ${dueDate.toLocaleDateString("en-ZA")}` : ""}.`,
    targetUrl: "/app/simulations",
    dedupeKeyPrefix: `simulation-campaign:${template.id}:${assignedAt.getTime()}`,
    metadata: {
      templateId: template.id,
      templateTitle: template.title,
      campaignName: input.name,
      dueDate: dueDate?.toISOString() ?? ""
    }
  });

  return {
    ok: true as const,
    template,
    assignedUsers: users.length,
    attemptsCreated: attempts.count,
    notificationCount
  };
}

function buildCampaignEvidenceSummary(campaign: CampaignWithEvidence) {
  const assigned = campaign.assignments.length;
  const completed = campaign.assignments.filter((assignment) => assignment.completedAt).length;
  const overdue = campaign.assignments.filter(
    (assignment) => getAssignmentEvidenceStatus(assignment, campaign.dueDate) === "OVERDUE"
  ).length;
  const inProgress = campaign.assignments.filter(
    (assignment) => getAssignmentEvidenceStatus(assignment, campaign.dueDate) === "IN_PROGRESS"
  ).length;
  const quizAttempts = campaign.assignments.flatMap((assignment) => assignment.quizAttempts);
  const passedAttempts = quizAttempts.filter((attempt) => attempt.passed).length;
  const averageQuizScore =
    quizAttempts.length === 0
      ? null
      : Math.round(quizAttempts.reduce((total, attempt) => total + attempt.score, 0) / quizAttempts.length);

  return {
    assigned,
    completed,
    pending: assigned - completed,
    inProgress,
    overdue,
    completionRate: assigned === 0 ? 0 : Math.round((completed / assigned) * 100),
    quizAttempts: quizAttempts.length,
    passRate: quizAttempts.length === 0 ? 0 : Math.round((passedAttempts / quizAttempts.length) * 100),
    averageQuizScore
  };
}

function buildDepartmentBreakdown(campaign: CampaignWithEvidence) {
  const rows = new Map<
    string,
    {
      departmentId: string | null;
      department: string;
      assigned: number;
      completed: number;
      overdue: number;
      quizAttempts: number;
      scoreTotal: number;
      scoredAttempts: number;
    }
  >();

  for (const assignment of campaign.assignments) {
    const departmentId = assignment.user.department?.id ?? null;
    const key = departmentId ?? "unassigned";
    const row =
      rows.get(key) ??
      {
        departmentId,
        department: assignment.user.department?.name ?? "Unassigned",
        assigned: 0,
        completed: 0,
        overdue: 0,
        quizAttempts: 0,
        scoreTotal: 0,
        scoredAttempts: 0
      };

    row.assigned += 1;
    if (assignment.completedAt) row.completed += 1;
    if (getAssignmentEvidenceStatus(assignment, campaign.dueDate) === "OVERDUE") row.overdue += 1;
    row.quizAttempts += assignment.quizAttempts.length;
    row.scoreTotal += assignment.quizAttempts.reduce((total, attempt) => total + attempt.score, 0);
    row.scoredAttempts += assignment.quizAttempts.length;
    rows.set(key, row);
  }

  return Array.from(rows.values())
    .map(({ scoreTotal, scoredAttempts, ...row }) => ({
      ...row,
      completionRate: row.assigned === 0 ? 0 : Math.round((row.completed / row.assigned) * 100),
      averageQuizScore: scoredAttempts === 0 ? null : Math.round(scoreTotal / scoredAttempts)
    }))
    .sort((left, right) => right.assigned - left.assigned || left.department.localeCompare(right.department));
}

function buildWeakTopicBreakdown(campaign: CampaignWithEvidence) {
  const counts = new Map<string, number>();

  for (const attempt of campaign.assignments.flatMap((assignment) => assignment.quizAttempts)) {
    for (const topic of attempt.weakTopics) {
      counts.set(topic, (counts.get(topic) ?? 0) + 1);
    }
  }

  return Array.from(counts.entries())
    .map(([topic, count]) => ({ topic, count }))
    .sort((left, right) => right.count - left.count || left.topic.localeCompare(right.topic))
    .slice(0, 8);
}

function buildEvidenceTimeline(campaign: CampaignWithEvidence) {
  const events = campaign.assignments.flatMap((assignment) => {
    const userLabel = assignment.user.displayName;
    const assignmentEvents = [
      {
        id: `${assignment.id}:assigned`,
        type: "ASSIGNED",
        occurredAt: assignment.assignedAt,
        title: `${userLabel} assigned`,
        detail: campaign.contentModule?.title ?? campaign.name,
        user: assignment.user,
        score: null as number | null,
        passed: null as boolean | null
      },
      ...assignment.quizAttempts.map((attempt) => ({
        id: `${attempt.id}:quiz`,
        type: "QUIZ_ATTEMPT",
        occurredAt: attempt.createdAt,
        title: `${userLabel} scored ${attempt.score}%`,
        detail: attempt.weakTopics.length
          ? `Weak topics: ${attempt.weakTopics.join(", ")}`
          : "No weak topics recorded",
        user: assignment.user,
        score: attempt.score,
        passed: attempt.passed
      }))
    ];

    if (!assignment.completedAt) return assignmentEvents;

    return [
      ...assignmentEvents,
      {
        id: `${assignment.id}:completed`,
        type: "COMPLETED",
        occurredAt: assignment.completedAt,
        title: `${userLabel} completed training`,
        detail: campaign.name,
        user: assignment.user,
        score: null,
        passed: null
      }
    ];
  });

  return events
    .sort((left, right) => right.occurredAt.getTime() - left.occurredAt.getTime())
    .slice(0, 80);
}

function buildCampaignRecommendedActions(campaign: CampaignWithEvidence) {
  const summary = buildCampaignEvidenceSummary(campaign);
  const weakTopics = buildWeakTopicBreakdown(campaign);
  const actions: Array<{
    id: string;
    label: string;
    priority: "HIGH" | "MEDIUM" | "LOW";
    rationale: string;
  }> = [];

  if (summary.overdue > 0) {
    actions.push({
      id: "remind-overdue",
      label: "Resend reminders to overdue learners",
      priority: "HIGH",
      rationale: `${summary.overdue} assignment(s) are overdue and still incomplete.`
    });
  }

  if (summary.completionRate < 85 && summary.pending > 0) {
    actions.push({
      id: "raise-completion",
      label: "Push completion before executive reporting",
      priority: "MEDIUM",
      rationale: `Completion is ${summary.completionRate}%, below the 85% enterprise reporting target.`
    });
  }

  if (weakTopics.length > 0) {
    actions.push({
      id: "assign-remediation",
      label: `Assign remediation for ${weakTopics[0].topic}`,
      priority: "MEDIUM",
      rationale: `${weakTopics[0].count} quiz signal(s) point to this topic.`
    });
  }

  if (summary.pending === 0 && campaign.status !== CampaignStatus.COMPLETED) {
    actions.push({
      id: "close-campaign",
      label: "Mark campaign complete",
      priority: "LOW",
      rationale: "All assignments are complete and ready to be closed for reporting."
    });
  }

  if (actions.length === 0) {
    actions.push({
      id: "monitor",
      label: "Monitor evidence movement",
      priority: "LOW",
      rationale: "This campaign is moving normally with no urgent evidence gaps."
    });
  }

  return actions;
}

function getAssignmentEvidenceStatus(
  assignment: CampaignAssignmentWithEvidence,
  dueDate: Date | null
) {
  if (assignment.completedAt) return "COMPLETED";
  if (dueDate && dueDate.getTime() < Date.now()) return "OVERDUE";
  if (assignment.quizAttempts.length > 0) return "IN_PROGRESS";
  return "NOT_STARTED";
}

function csvCell(value: string) {
  return `"${value.replace(/"/g, '""')}"`;
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80) || "campaign";
}
