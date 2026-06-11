import {
  CampaignStatus,
  ContentStatus,
  NotificationType,
  Prisma,
  Role,
  UserStatus
} from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import { logger } from "../../config/logger.js";
import { buildPaginationMeta, getPagination, type PaginationInput } from "../shared/pagination.js";
import { buildNotificationEmail, sendEmail } from "./email.service.js";

let _broadcast: ((userId: string, payload: Record<string, unknown>) => void) | null = null;

export function registerNotificationBroadcast(fn: (userId: string, payload: Record<string, unknown>) => void) {
  _broadcast = fn;
}

const DUE_REMINDER_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

type NotificationSeed = {
  tenantId: string;
  userIds: string[];
  type: NotificationType;
  title: string;
  message: string;
  targetUrl?: string;
  dedupeKeyPrefix?: string;
  metadata?: Prisma.InputJsonObject;
};

export function getNotificationStatus(notification: { dismissedAt: Date | null; readAt: Date | null }) {
  if (notification.dismissedAt) return "dismissed";
  if (notification.readAt) return "read";
  return "unread";
}

export function getWeeklySimulationDedupePeriod(date = new Date()) {
  const startOfYear = Date.UTC(date.getUTCFullYear(), 0, 1);
  const dayOfYear = Math.floor((Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - startOfYear) / 86400000);
  const week = Math.floor(dayOfYear / 7) + 1;

  return `${date.getUTCFullYear()}-W${week.toString().padStart(2, "0")}`;
}

export async function createNotificationsForUsers(input: NotificationSeed) {
  const userIds = Array.from(new Set(input.userIds)).filter(Boolean);

  if (userIds.length === 0) return 0;

  const recipients = await prisma.user.findMany({
    where: {
      id: { in: userIds },
      tenantId: input.tenantId,
      status: UserStatus.ACTIVE
    },
    select: {
      id: true,
      email: true,
      displayName: true,
      preferences: {
        select: {
          notificationsInApp: true,
          notificationsEmail: true
        }
      }
    }
  });

  const notificationRows: Prisma.NotificationCreateManyInput[] = recipients
    .filter((recipient) => recipient.preferences?.notificationsInApp !== false)
    .map((recipient) => ({
      tenantId: input.tenantId,
      userId: recipient.id,
      type: input.type,
      title: input.title,
      message: input.message,
      targetUrl: input.targetUrl ?? null,
      dedupeKey: input.dedupeKeyPrefix ? `${input.dedupeKeyPrefix}:${recipient.id}` : null,
      ...(input.metadata ? { metadata: input.metadata } : {})
    }));

  if (notificationRows.length === 0) return 0;

  const result = await prisma.notification.createMany({
    data: notificationRows,
    skipDuplicates: true
  });

  if (_broadcast && result.count > 0) {
    for (const row of notificationRows) {
      if (row.userId) {
        _broadcast(row.userId, { type: "notification", title: input.title, notificationType: input.type });
      }
    }
  }

  const emailRecipients = recipients.filter(
    (recipient) => recipient.preferences?.notificationsEmail !== false
  );

  if (emailRecipients.length > 0) {
    const emailContent = buildNotificationEmail({
      recipientName: "Team",
      subject: input.title,
      heading: input.title,
      body: input.message,
      ctaLabel: input.targetUrl ? "Open in CyberAw3h" : undefined,
      ctaUrl: input.targetUrl
    });

    const emailResults = await Promise.allSettled(
      emailRecipients.map((recipient) =>
        sendEmail({
          to: recipient.email,
          subject: input.title,
          tenantId: input.tenantId,
          template: "notification",
          ...buildNotificationEmail({
            recipientName: recipient.displayName.split(" ")[0] ?? recipient.displayName,
            subject: input.title,
            heading: input.title,
            body: input.message,
            ctaLabel: input.targetUrl ? "Open in CyberAw3h" : undefined,
            ctaUrl: input.targetUrl
          })
        })
      )
    );

    const sent = emailResults.filter((r) => r.status === "fulfilled" && r.value).length;
    if (sent > 0) {
      logger.debug({ sent, total: emailRecipients.length, type: input.type }, "Notification emails sent");
    }

    void emailContent;
  }

  return result.count;
}

export async function notifyCampaignAssigned(tenantId: string, campaignId: string) {
  const campaign = await prisma.campaign.findFirst({
    where: {
      id: campaignId,
      tenantId
    },
    include: {
      contentModule: true,
      assignments: {
        select: {
          id: true,
          userId: true
        }
      }
    }
  });

  if (!campaign || campaign.assignments.length === 0) return 0;

  const userIds = campaign.assignments.map((assignment) => assignment.userId);
  const moduleTitle = campaign.contentModule?.title ?? campaign.name;
  const assignedCount = await createNotificationsForUsers({
    tenantId,
    userIds,
    type: NotificationType.CONTENT_ASSIGNED,
    title: `New content assigned: ${moduleTitle}`,
    message: `${campaign.name} is ready in your CyberAw3h training workspace.`,
    targetUrl: "/app/training",
    dedupeKeyPrefix: `campaign:${campaign.id}:content-assigned`,
    metadata: {
      campaignId: campaign.id,
      moduleId: campaign.contentModuleId ?? "",
      campaignName: campaign.name
    }
  });

  if (!campaign.dueDate) return assignedCount;

  const dueDate = campaign.dueDate.toISOString();
  const dueCount = await createNotificationsForUsers({
    tenantId,
    userIds,
    type: NotificationType.QUIZ_DUE,
    title: `Quiz due: ${moduleTitle}`,
    message: `${campaign.name} is due on ${campaign.dueDate.toLocaleDateString("en-ZA")}.`,
    targetUrl: "/app/training",
    dedupeKeyPrefix: `campaign:${campaign.id}:quiz-due`,
    metadata: {
      campaignId: campaign.id,
      moduleId: campaign.contentModuleId ?? "",
      campaignName: campaign.name,
      dueDate
    }
  });

  return assignedCount + dueCount;
}

export async function notifyTenantAdminsOfPlatformContent(moduleId: string) {
  const module = await prisma.contentModule.findFirst({
    where: {
      id: moduleId,
      isPlatform: true,
      status: ContentStatus.PUBLISHED
    }
  });

  if (!module) return 0;

  const recipients = await prisma.user.findMany({
    where: {
      status: UserStatus.ACTIVE,
      roleAssignments: {
        some: {
          role: {
            in: [Role.TENANT_ADMIN, Role.CONTENT_AUTHOR]
          }
        }
      }
    },
    select: {
      id: true,
      tenantId: true
    }
  });

  const recipientsByTenant = recipients.reduce<Map<string, string[]>>((groups, recipient) => {
    const current = groups.get(recipient.tenantId) ?? [];
    current.push(recipient.id);
    groups.set(recipient.tenantId, current);
    return groups;
  }, new Map());

  let created = 0;
  for (const [tenantId, userIds] of recipientsByTenant) {
    created += await createNotificationsForUsers({
      tenantId,
      userIds,
      type: NotificationType.PLATFORM_CONTENT_AVAILABLE,
      title: `New CyberModStore content: ${module.title}`,
      message: `${module.topic} is now published by the platform team and ready to review.`,
      targetUrl: "/admin/cybermodstore",
      dedupeKeyPrefix: `platform-module:${module.id}:published`,
      metadata: {
        moduleId: module.id,
        topic: module.topic,
        difficulty: module.difficulty
      }
    });
  }

  return created;
}

export async function getMyNotifications(
  tenantId: string,
  userId: string,
  paginationInput: PaginationInput = { page: 1, pageSize: 20 }
) {
  const notificationsEnabled = await areInAppNotificationsEnabled(userId);

  if (!notificationsEnabled) {
    return {
      muted: true,
      unreadCount: 0,
      notifications: [],
      pagination: buildPaginationMeta(0, paginationInput)
    };
  }

  await ensureActionableUserNotifications(tenantId, userId);

  const pagination = getPagination(paginationInput);
  const where = {
    tenantId,
    userId,
    dismissedAt: null
  };
  const [notifications, totalNotifications, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: {
        createdAt: "desc"
      },
      skip: pagination.skip,
      take: pagination.take
    }),
    prisma.notification.count({ where }),
    prisma.notification.count({
      where: {
        ...where,
        readAt: null
      }
    })
  ]);

  return {
    muted: false,
    unreadCount,
    notifications,
    pagination: buildPaginationMeta(totalNotifications, paginationInput)
  };
}

export async function markNotificationRead(tenantId: string, userId: string, notificationId: string) {
  await prisma.notification.updateMany({
    where: {
      id: notificationId,
      tenantId,
      userId,
      dismissedAt: null
    },
    data: {
      readAt: new Date()
    }
  });

  return prisma.notification.findFirst({
    where: {
      id: notificationId,
      tenantId,
      userId
    }
  });
}

export async function markAllNotificationsRead(tenantId: string, userId: string) {
  const result = await prisma.notification.updateMany({
    where: {
      tenantId,
      userId,
      dismissedAt: null,
      readAt: null
    },
    data: {
      readAt: new Date()
    }
  });

  return result.count;
}

export async function dismissNotification(tenantId: string, userId: string, notificationId: string) {
  const now = new Date();

  await prisma.notification.updateMany({
    where: {
      id: notificationId,
      tenantId,
      userId
    },
    data: {
      dismissedAt: now,
      readAt: now
    }
  });

  return prisma.notification.findFirst({
    where: {
      id: notificationId,
      tenantId,
      userId
    }
  });
}

async function areInAppNotificationsEnabled(userId: string) {
  const preference = await prisma.userPreference.findUnique({
    where: {
      userId
    },
    select: {
      notificationsInApp: true
    }
  });

  return preference?.notificationsInApp !== false;
}

async function ensureActionableUserNotifications(tenantId: string, userId: string) {
  const now = new Date();
  const dueBefore = new Date(now.getTime() + DUE_REMINDER_WINDOW_MS);

  const dueAssignments = await prisma.campaignAssignment.findMany({
    where: {
      tenantId,
      userId,
      completedAt: null,
      campaign: {
        status: {
          in: [CampaignStatus.ACTIVE, CampaignStatus.SCHEDULED]
        },
        dueDate: {
          not: null,
          lte: dueBefore
        }
      }
    },
    include: {
      campaign: {
        include: {
          contentModule: true
        }
      }
    },
    take: 10
  });

  for (const assignment of dueAssignments) {
    if (!assignment.campaign.dueDate) continue;

    await createNotificationsForUsers({
      tenantId,
      userIds: [userId],
      type: NotificationType.QUIZ_DUE,
      title: `Quiz due: ${assignment.campaign.contentModule?.title ?? assignment.campaign.name}`,
      message: `${assignment.campaign.name} is due on ${assignment.campaign.dueDate.toLocaleDateString("en-ZA")}.`,
      targetUrl: "/app/training",
      dedupeKeyPrefix: `assignment:${assignment.id}:quiz-due`,
      metadata: {
        assignmentId: assignment.id,
        campaignId: assignment.campaignId,
        dueDate: assignment.campaign.dueDate.toISOString()
      }
    });
  }

  const simulationPeriod = getWeeklySimulationDedupePeriod(now);
  await createNotificationsForUsers({
    tenantId,
    userIds: [userId],
    type: NotificationType.SIMULATION_DUE,
    title: "Simulation reminder",
    message: "Run this week's phishing simulation so the adaptive engine has a fresh behavior signal.",
    targetUrl: "/app/simulations",
    dedupeKeyPrefix: `simulation:${simulationPeriod}:due`,
    metadata: {
      period: simulationPeriod
    }
  });
}
