import { prisma } from "../../config/prisma.js";
import { revokeSession } from "../auth/auth.service.js";
import { buildPaginationMeta, getPagination, type PaginationInput } from "../shared/pagination.js";

export type TenantSessionStatus = "ACTIVE" | "EXPIRED" | "REVOKED";

export function getSessionStatus(session: { expiresAt: Date; revokedAt: Date | null }, now = new Date()): TenantSessionStatus {
  if (session.revokedAt) return "REVOKED";
  if (session.expiresAt.getTime() <= now.getTime()) return "EXPIRED";
  return "ACTIVE";
}

export async function getTenantSessions(
  tenantId: string,
  currentSessionId: string,
  paginationInput: PaginationInput = { page: 1, pageSize: 50 }
) {
  const now = new Date();
  const pagination = getPagination(paginationInput);
  const where = { tenantId };
  const [sessions, totalSessions] = await Promise.all([
    prisma.userSession.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            displayName: true,
            email: true,
            roleAssignments: {
              where: {
                OR: [{ tenantId }, { tenantId: null }]
              },
              select: {
                role: true
              }
            },
          }
        }
      },
      orderBy: [{ lastSeenAt: "desc" }, { createdAt: "desc" }],
      skip: pagination.skip,
      take: pagination.take
    }),
    prisma.userSession.count({ where })
  ]);

  return {
    sessions: sessions.map((session) => ({
      id: session.id,
      sourceIp: session.sourceIp,
      userAgent: session.userAgent,
      createdAt: session.createdAt,
      lastSeenAt: session.lastSeenAt,
      expiresAt: session.expiresAt,
      revokedAt: session.revokedAt,
      revokedReason: session.revokedReason,
      status: getSessionStatus(session, now),
      isCurrentSession: session.id === currentSessionId,
      user: {
        id: session.user.id,
        displayName: session.user.displayName,
        email: session.user.email,
        roles: session.user.roleAssignments.map((assignment) => assignment.role)
      }
    })),
    pagination: buildPaginationMeta(totalSessions, paginationInput)
  };
}

export async function revokeTenantSession({
  tenantId,
  sessionId,
  currentSessionId
}: {
  tenantId: string;
  sessionId: string;
  currentSessionId: string;
}) {
  if (sessionId === currentSessionId) {
    return { ok: false as const, status: 409, reason: "You cannot revoke your current admin session from here." };
  }

  const session = await prisma.userSession.findFirst({
    where: {
      id: sessionId,
      tenantId
    },
    select: {
      id: true,
      expiresAt: true,
      revokedAt: true,
      userId: true,
      user: {
        select: {
          email: true
        }
      }
    }
  });

  if (!session) {
    return { ok: false as const, status: 404, reason: "Session not found for this institution." };
  }

  const status = getSessionStatus(session);
  if (status !== "ACTIVE") {
    return { ok: false as const, status: 409, reason: "Only active sessions can be revoked." };
  }

  await revokeSession(session.id, "tenant_admin_revoked_session");

  return {
    ok: true as const,
    session: {
      id: session.id,
      userId: session.userId,
      userEmail: session.user.email
    }
  };
}
