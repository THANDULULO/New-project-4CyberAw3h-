import {
  CampaignStatus,
  ContentStatus,
  EmailDeliveryStatus,
  NotificationType,
  Prisma,
  Role,
  UserStatus
} from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import { env } from "../../config/env.js";
import { buildPaginationMeta, getPagination, type PaginationInput } from "../shared/pagination.js";
import { isEmailDeliveryEnabled, sendNotificationEmail } from "./email.service.js";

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

export type AnnouncementInput = {
  subject: string;
  message: string;
  audience: "all" | "department" | "role" | "campaign" | "overdue";
  departmentId?: string;
  role?: Role;
  campaignId?: string;
  targetUrl?: string;
};

export type WeeklyDigestInput = {
  audience: "all" | "department" | "role";
  departmentId?: string;
  role?: Role;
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
          notificationsEmail: true,
          notificationsInApp: true
        }
      }
    }
  });

  const activeRecipients = recipients.filter(
    (recipient) =>
      recipient.preferences?.notificationsInApp !== false || recipient.preferences?.notificationsEmail !== false
  );

  if (activeRecipients.length === 0) return 0;

  // Single-recipient calls are the common case (per-user reminders and digest
  // entries, one call per user) - there's nothing to batch for one row, so keep
  // the direct create-then-maybe-email shape.
  if (activeRecipients.length === 1) {
    const recipient = activeRecipients[0];

    try {
      const notification = await prisma.notification.create({
        data: {
          tenantId: input.tenantId,
          userId: recipient.id,
          type: input.type,
          title: input.title,
          message: input.message,
          targetUrl: input.targetUrl ?? null,
          dedupeKey: input.dedupeKeyPrefix ? `${input.dedupeKeyPrefix}:${recipient.id}` : null,
          ...(input.metadata ? { metadata: input.metadata } : {})
        }
      });

      if (recipient.preferences?.notificationsEmail !== false && shouldSendLocalEmail(0)) {
        await sendNotificationEmailSafely({
          tenantId: input.tenantId,
          userId: recipient.id,
          notificationId: notification.id,
          to: recipient.email,
          displayName: recipient.displayName,
          title: input.title,
          message: input.message,
          targetUrl: input.targetUrl
        });
      }

      return 1;
    } catch (error) {
      if (!isPrismaUniqueConstraintError(error)) throw error;
      return 0;
    }
  }

  // Multi-recipient calls (campaign assignment, admin announcements, platform
  // content availability): batch the insert into one round trip instead of one
  // INSERT per recipient, and use an O(1) Map lookup instead of Array.find()
  // inside the email-sending loop below (was O(n) per iteration, O(n^2) overall
  // for a large recipient list).
  const recipientsById = new Map(activeRecipients.map((recipient) => [recipient.id, recipient]));
  const notificationRows: Prisma.NotificationCreateManyInput[] = activeRecipients.map((recipient) => ({
    tenantId: input.tenantId,
    userId: recipient.id,
    type: input.type,
    title: input.title,
    message: input.message,
    targetUrl: input.targetUrl ?? null,
    dedupeKey: input.dedupeKeyPrefix ? `${input.dedupeKeyPrefix}:${recipient.id}` : null,
    ...(input.metadata ? { metadata: input.metadata } : {})
  }));

  // skipDuplicates replicates the previous per-row try/catch-and-skip behavior on
  // a dedupeKey collision, without needing N round trips to discover it.
  const { count: created } = await prisma.notification.createMany({
    data: notificationRows,
    skipDuplicates: true
  });

  if (created === 0) return 0;

  const dedupeKeys = notificationRows
    .map((row) => row.dedupeKey)
    .filter((key): key is string => typeof key === "string");

  // Fetch back only the rows this call just inserted, in one query, so we know
  // their ids for email-delivery tracking instead of relying on N individual
  // create() return values.
  const createdNotifications = await prisma.notification.findMany({
    where:
      dedupeKeys.length === notificationRows.length
        ? { tenantId: input.tenantId, dedupeKey: { in: dedupeKeys } }
        : {
            tenantId: input.tenantId,
            userId: { in: activeRecipients.map((recipient) => recipient.id) },
            type: input.type,
            title: input.title
          },
    orderBy: { createdAt: "desc" },
    take: notificationRows.length
  });

  let localEmailsSent = 0;
  for (const notification of createdNotifications) {
    if (!notification.userId) continue;
    const recipient = recipientsById.get(notification.userId);
    if (!recipient || recipient.preferences?.notificationsEmail === false) continue;
    if (!shouldSendLocalEmail(localEmailsSent)) continue;

    await sendNotificationEmailSafely({
      tenantId: input.tenantId,
      userId: recipient.id,
      notificationId: notification.id,
      to: recipient.email,
      displayName: recipient.displayName,
      title: input.title,
      message: input.message,
      targetUrl: input.targetUrl
    });
    localEmailsSent += 1;
  }

  return created;
}

function shouldSendLocalEmail(alreadySent: number) {
  if (env.isProduction) return true;
  return alreadySent < env.emailLocalMaxRecipients;
}

async function sendNotificationEmailSafely(
  input: Parameters<typeof sendNotificationEmail>[0] & {
    tenantId: string;
    userId: string;
    notificationId: string;
  }
) {
  if (!isEmailDeliveryEnabled()) return;

  try {
    const result = await sendNotificationEmail(input);
    await recordEmailDelivery({
      tenantId: input.tenantId,
      userId: input.userId,
      notificationId: input.notificationId,
      recipientEmail: input.to,
      subject: input.title,
      status: EmailDeliveryStatus.SENT,
      providerMessageId: result ? result.messageId : null,
      sentAt: new Date()
    });
  } catch (error) {
    await recordEmailDelivery({
      tenantId: input.tenantId,
      userId: input.userId,
      notificationId: input.notificationId,
      recipientEmail: input.to,
      subject: input.title,
      status: EmailDeliveryStatus.FAILED,
      errorMessage: error instanceof Error ? error.message : "Email delivery failed.",
      failedAt: new Date()
    });
    console.warn("CyberAw3h email notification could not be sent.", error);
  }
}

async function recordEmailDelivery(input: {
  tenantId: string;
  userId: string;
  notificationId: string;
  recipientEmail: string;
  subject: string;
  status: EmailDeliveryStatus;
  providerMessageId?: string | null;
  errorMessage?: string | null;
  sentAt?: Date;
  failedAt?: Date;
}) {
  try {
    await prisma.emailDeliveryLog.create({
      data: {
        tenantId: input.tenantId,
        userId: input.userId,
        notificationId: input.notificationId,
        recipientEmail: input.recipientEmail,
        subject: input.subject,
        status: input.status,
        provider: "brevo",
        providerMessageId: input.providerMessageId ?? null,
        errorMessage: input.errorMessage ?? null,
        sentAt: input.sentAt,
        failedAt: input.failedAt
      }
    });
  } catch (error) {
    if (isMissingEmailDeliveryLogTableError(error)) return;
    throw error;
  }
}

function isPrismaUniqueConstraintError(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

function isMissingEmailDeliveryLogTableError(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2021" &&
    String(error.meta?.modelName ?? "") === "EmailDeliveryLog"
  );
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

export async function sendAdminAnnouncement(tenantId: string, actorUserId: string, input: AnnouncementInput) {
  const recipients = await resolveAnnouncementRecipients(tenantId, input);

  if (recipients.length === 0) {
    return {
      ok: false as const,
      status: 400,
      reason: "No active users match this announcement audience."
    };
  }

  const created = await createNotificationsForUsers({
    tenantId,
    userIds: recipients.map((recipient) => recipient.id),
    type: NotificationType.SYSTEM,
    title: input.subject,
    message: input.message,
    targetUrl: input.targetUrl || "/app/notifications",
    dedupeKeyPrefix: `admin-announcement:${actorUserId}:${Date.now()}`,
    metadata: {
      sentBy: actorUserId,
      audience: input.audience,
      departmentId: input.departmentId ?? "",
      role: input.role ?? "",
      campaignId: input.campaignId ?? ""
    }
  });

  return {
    ok: true as const,
    matchedUsers: recipients.length,
    notificationCount: created
  };
}

export async function getTenantEmailDeliveryLogs(tenantId: string, paginationInput: PaginationInput = { page: 1, pageSize: 20 }) {
  const pagination = getPagination(paginationInput);
  const where = { tenantId };

  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  try {
    const [logs, total, sent, failed, recentRecipients] = await Promise.all([
      prisma.emailDeliveryLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: pagination.skip,
        take: pagination.take,
        include: {
          user: {
            select: {
              displayName: true,
              email: true
            }
          }
        }
      }),
      prisma.emailDeliveryLog.count({ where }),
      prisma.emailDeliveryLog.count({ where: { ...where, status: EmailDeliveryStatus.SENT, createdAt: { gte: since } } }),
      prisma.emailDeliveryLog.count({ where: { ...where, status: EmailDeliveryStatus.FAILED, createdAt: { gte: since } } }),
      prisma.emailDeliveryLog.findMany({
        where: { ...where, createdAt: { gte: since } },
        distinct: ["recipientEmail"],
        select: { recipientEmail: true }
      })
    ]);

    return {
      logs,
      summary: {
        total,
        sentLast30Days: sent,
        failedLast30Days: failed,
        uniqueRecipientsLast30Days: recentRecipients.length,
        failureRateLast30Days: sent + failed === 0 ? 0 : Math.round((failed / (sent + failed)) * 100)
      },
      pagination: buildPaginationMeta(total, paginationInput)
    };
  } catch (error) {
    if (!isMissingEmailDeliveryLogTableError(error)) throw error;

    return {
      logs: [],
      summary: {
        total: 0,
        sentLast30Days: 0,
        failedLast30Days: 0,
        uniqueRecipientsLast30Days: 0,
        failureRateLast30Days: 0
      },
      pagination: buildPaginationMeta(0, paginationInput)
    };
  }
}

export async function sendWeeklyDigest(tenantId: string, actorUserId: string, input: WeeklyDigestInput) {
  const recipients = await resolveDigestRecipients(tenantId, input);

  if (recipients.length === 0) {
    return {
      ok: false as const,
      status: 400,
      reason: "No active users match this digest audience."
    };
  }

  const dueBefore = new Date(Date.now() + DUE_REMINDER_WINDOW_MS);
  const recipientIds = recipients.map((recipient) => recipient.id);
  const recentSince = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  // Batch all four per-recipient metrics into one groupBy query each instead of
  // 4 count() queries per recipient - a tenant-wide digest previously issued up
  // to 4 * recipients sequential round trips before sending a single notification.
  const [pendingRows, dueRows, simulationRows, quizRows] = await Promise.all([
    prisma.campaignAssignment.groupBy({
      by: ["userId"],
      where: { tenantId, userId: { in: recipientIds }, completedAt: null },
      _count: { _all: true }
    }),
    prisma.campaignAssignment.groupBy({
      by: ["userId"],
      where: {
        tenantId,
        userId: { in: recipientIds },
        completedAt: null,
        campaign: { dueDate: { not: null, lte: dueBefore } }
      },
      _count: { _all: true }
    }),
    prisma.simulationAttempt.groupBy({
      by: ["userId"],
      where: { tenantId, userId: { in: recipientIds }, completedAt: null },
      _count: { _all: true }
    }),
    prisma.quizAttempt.groupBy({
      by: ["userId"],
      where: { tenantId, userId: { in: recipientIds }, createdAt: { gte: recentSince } },
      _count: { _all: true }
    })
  ]);

  const pendingByUser = new Map(pendingRows.map((row) => [row.userId, row._count._all]));
  const dueByUser = new Map(dueRows.map((row) => [row.userId, row._count._all]));
  const simulationsByUser = new Map(simulationRows.map((row) => [row.userId, row._count._all]));
  const quizByUser = new Map(quizRows.map((row) => [row.userId, row._count._all]));

  let created = 0;

  for (const recipient of recipients) {
    const pendingAssignments = pendingByUser.get(recipient.id) ?? 0;
    const dueAssignments = dueByUser.get(recipient.id) ?? 0;
    const assignedSimulations = simulationsByUser.get(recipient.id) ?? 0;
    const recentQuizAttempts = quizByUser.get(recipient.id) ?? 0;

    const message = [
      `Hi ${recipient.displayName}, here is your CyberAw3h weekly summary.`,
      `${pendingAssignments} training item(s) are still open.`,
      `${dueAssignments} item(s) are due within the next 7 days.`,
      `${assignedSimulations} simulation(s) are available for practice.`,
      `${recentQuizAttempts} quiz attempt(s) were recorded this week.`
    ].join(" ");

    created += await createNotificationsForUsers({
      tenantId,
      userIds: [recipient.id],
      type: NotificationType.SYSTEM,
      title: "Your weekly CyberAw3h summary",
      message,
      targetUrl: "/app/dashboard",
      dedupeKeyPrefix: `weekly-digest:${getWeeklySimulationDedupePeriod()}:${actorUserId}`,
      metadata: {
        sentBy: actorUserId,
        audience: input.audience,
        departmentId: input.departmentId ?? "",
        role: input.role ?? "",
        pendingAssignments,
        dueAssignments,
        assignedSimulations,
        recentQuizAttempts
      }
    });
  }

  return {
    ok: true as const,
    matchedUsers: recipients.length,
    notificationCount: created
  };
}

async function resolveAnnouncementRecipients(tenantId: string, input: AnnouncementInput) {
  const baseWhere: Prisma.UserWhereInput = {
    tenantId,
    status: UserStatus.ACTIVE
  };

  if (input.audience === "department") {
    if (!input.departmentId) return [];
    baseWhere.departmentId = input.departmentId;
  }

  if (input.audience === "role") {
    if (!input.role) return [];
    baseWhere.roleAssignments = {
      some: {
        tenantId,
        role: input.role
      }
    };
  }

  if (input.audience === "campaign" || input.audience === "overdue") {
    if (!input.campaignId) return [];
    const now = new Date();
    const assignments = await prisma.campaignAssignment.findMany({
      where: {
        tenantId,
        campaignId: input.campaignId,
        ...(input.audience === "overdue"
          ? {
              completedAt: null,
              campaign: {
                dueDate: {
                  not: null,
                  lt: now
                }
              }
            }
          : {})
      },
      select: {
        userId: true
      }
    });

    const userIds = assignments.map((assignment) => assignment.userId);
    if (userIds.length === 0) return [];
    baseWhere.id = { in: userIds };
  }

  return prisma.user.findMany({
    where: baseWhere,
    select: {
      id: true
    }
  });
}

async function resolveDigestRecipients(tenantId: string, input: WeeklyDigestInput) {
  const where: Prisma.UserWhereInput = {
    tenantId,
    status: UserStatus.ACTIVE
  };

  if (input.audience === "department") {
    if (!input.departmentId) return [];
    where.departmentId = input.departmentId;
  }

  if (input.audience === "role") {
    if (!input.role) return [];
    where.roleAssignments = {
      some: {
        tenantId,
        role: input.role
      }
    };
  }

  return prisma.user.findMany({
    where,
    select: {
      id: true,
      displayName: true
    }
  });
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
