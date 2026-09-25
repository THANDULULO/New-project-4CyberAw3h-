import { SubscriptionStatus, UserStatus } from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import { buildErasedEmail, isErasedEmail } from "../users/users.service.js";

// Tenant-scale version of eraseUser() (see users.service.ts for the full
// rationale). Same philosophy, scaled up: anonymize every user's identifying
// fields, revoke every session, and mark the Tenant itself erased - but never
// hard-delete the Tenant row or its children. RiskScore, QuizAttempt,
// GameSession, CampaignAssignment, EmailDeliveryLog, and AuditLog all
// reference this tenant (directly or via its users) and a compliance/report
// export needs those joins to keep resolving even after an institution is
// gone. AuditLog.tenantId is nullable specifically so audit history survives
// this; the audit write itself happens by the caller (the route), which
// snapshots the tenant name/slug into the audit metadata since the live
// values become less meaningful once anonymized.
//
// Login is blocked as a side effect of the same per-user anonymization
// eraseUser() already performs (status becomes DEACTIVATED, passwordHash is
// nulled) - no separate tenant-status check is needed in the login path.
export async function eraseTenant({
  tenantId,
  reason
}: {
  tenantId: string;
  reason: string;
}) {
  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });

  if (!tenant) {
    return { ok: false as const, status: 404, reason: "Organization not found." };
  }

  if (tenant.erasedAt) {
    return { ok: false as const, status: 409, reason: "This organization has already been erased." };
  }

  const now = new Date();

  const result = await prisma.$transaction(async (transaction) => {
    const allUsers = await transaction.user.findMany({
      where: { tenantId },
      select: { id: true, email: true }
    });
    const users = allUsers.filter((user) => !isErasedEmail(user.email));

    for (const user of users) {
      await transaction.user.update({
        where: { id: user.id },
        data: {
          displayName: "Erased user",
          email: buildErasedEmail(user.id),
          externalId: null,
          passwordHash: null,
          status: UserStatus.DEACTIVATED
        }
      });
    }

    await transaction.refreshToken.updateMany({
      where: { revokedAt: null, session: { is: { tenantId } } },
      data: { revokedAt: now }
    });
    await transaction.userSession.updateMany({
      where: { tenantId, revokedAt: null },
      data: { revokedAt: now, revokedReason: "tenant_erased" }
    });

    const erasedTenant = await transaction.tenant.update({
      where: { id: tenantId },
      data: {
        erasedAt: now,
        erasedReason: reason,
        subscriptionStatus: SubscriptionStatus.CANCELLED
      }
    });

    return { erasedTenant, erasedUserCount: users.length };
  });

  return { ok: true as const, tenant: result.erasedTenant, erasedUserCount: result.erasedUserCount };
}

export function isErasedTenant(tenant: { erasedAt: Date | null }) {
  return tenant.erasedAt !== null;
}
