import { CampaignStatus, Role, UserStatus } from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import { env } from "../../config/env.js";
import { buildNotificationEmail, getEmailDeliveries, sendEmail } from "../notifications/email.service.js";
import { getThreatFeed } from "../threats/threats.service.js";
import type { PaginationInput } from "../shared/pagination.js";

export type AnnouncementAudience = "all" | "admins" | "learners";

const AUDIENCE_ROLES: Partial<Record<AnnouncementAudience, Role[]>> = {
  admins: [Role.TENANT_ADMIN, Role.DEPARTMENT_MANAGER],
  learners: [Role.LEARNER]
};

const DIGEST_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

async function getEmailableRecipients(tenantId: string, roles?: Role[]) {
  const recipients = await prisma.user.findMany({
    where: {
      tenantId,
      status: UserStatus.ACTIVE,
      ...(roles ? { roleAssignments: { some: { role: { in: roles } } } } : {})
    },
    select: {
      id: true,
      email: true,
      displayName: true,
      preferences: { select: { notificationsEmail: true } }
    }
  });

  return recipients.filter((recipient) => recipient.preferences?.notificationsEmail !== false);
}

async function dispatchToRecipients(
  recipients: Awaited<ReturnType<typeof getEmailableRecipients>>,
  build: (recipient: { displayName: string }) => { subject: string; tenantId: string; template: string } & Pick<
    Parameters<typeof sendEmail>[0],
    "html" | "text"
  >
) {
  const results = await Promise.allSettled(
    recipients.map((recipient) =>
      sendEmail({
        to: recipient.email,
        ...build(recipient)
      })
    )
  );

  return results.filter((result) => result.status === "fulfilled" && result.value).length;
}

export async function sendTenantAnnouncement(input: {
  tenantId: string;
  subject: string;
  heading: string;
  body: string;
  ctaLabel?: string;
  ctaUrl?: string;
  audience: AnnouncementAudience;
}) {
  const recipients = await getEmailableRecipients(input.tenantId, AUDIENCE_ROLES[input.audience]);

  const sentCount = await dispatchToRecipients(recipients, (recipient) => ({
    subject: input.subject,
    tenantId: input.tenantId,
    template: "announcement",
    ...buildNotificationEmail({
      recipientName: recipient.displayName.split(" ")[0] ?? recipient.displayName,
      subject: input.subject,
      heading: input.heading,
      body: input.body,
      ctaLabel: input.ctaLabel,
      ctaUrl: input.ctaUrl
    })
  }));

  return { audience: input.audience, recipientCount: recipients.length, sentCount };
}

export async function sendWeeklyDigest(tenantId: string) {
  const now = new Date();
  const windowStart = new Date(now.getTime() - DIGEST_WINDOW_MS);

  const [tenant, activeCampaigns, completedThisWeek, overdueAssignments] = await Promise.all([
    prisma.tenant.findUnique({ where: { id: tenantId }, select: { name: true } }),
    prisma.campaign.count({ where: { tenantId, status: CampaignStatus.ACTIVE } }),
    prisma.campaignAssignment.count({ where: { tenantId, completedAt: { gte: windowStart } } }),
    prisma.campaignAssignment.count({
      where: {
        tenantId,
        completedAt: null,
        campaign: {
          dueDate: { lt: now },
          status: { in: [CampaignStatus.ACTIVE, CampaignStatus.SCHEDULED] }
        }
      }
    })
  ]);

  const topThreat = getThreatFeed()[0];
  const heading = `Weekly digest for ${tenant?.name ?? "your organization"}`;
  const body = [
    `Active campaigns: ${activeCampaigns}`,
    `Training completions in the last 7 days: ${completedThisWeek}`,
    `Overdue assignments needing attention: ${overdueAssignments}`,
    topThreat ? `Top threat to brief your teams on: ${topThreat.title}` : null
  ]
    .filter((line): line is string => Boolean(line))
    .join("<br />");

  const recipients = await getEmailableRecipients(tenantId, [Role.TENANT_ADMIN, Role.DEPARTMENT_MANAGER]);

  const sentCount = await dispatchToRecipients(recipients, (recipient) => ({
    subject: heading,
    tenantId,
    template: "weekly_digest",
    ...buildNotificationEmail({
      recipientName: recipient.displayName.split(" ")[0] ?? recipient.displayName,
      subject: heading,
      heading,
      body,
      ctaLabel: "Open admin dashboard",
      ctaUrl: `${env.frontendUrl}/admin`
    })
  }));

  return {
    recipientCount: recipients.length,
    sentCount,
    stats: { activeCampaigns, completedThisWeek, overdueAssignments }
  };
}

export async function listEmailDeliveries(tenantId: string, pagination: PaginationInput) {
  return getEmailDeliveries(tenantId, pagination);
}
