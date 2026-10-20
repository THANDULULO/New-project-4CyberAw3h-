import { createHash, randomBytes, randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { Role } from "@prisma/client";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { env } from "../../config/env.js";
import { prisma } from "../../config/prisma.js";
import { getEffectivePermissions } from "../security/authorization.js";

export const refreshTokenCookieName = "cyberaw3h_refresh";
const refreshTokenRaceGraceMs = 30_000;

// Bump this whenever the privacy notice changes materially: every user whose
// accepted version differs is shown the notice again on their next sign-in.
export const PRIVACY_POLICY_VERSION = "2026-10-20";

export function needsPrivacyAcceptance(acceptedVersion: string | null | undefined) {
  return acceptedVersion !== PRIVACY_POLICY_VERSION;
}

const authUserInclude = {
  roleAssignments: true,
  department: true,
  preferences: true,
  tenant: {
    include: {
      branding: true
    }
  }
} satisfies Prisma.UserInclude;

type AuthUser = Prisma.UserGetPayload<{ include: typeof authUserInclude }>;
type RoleAssignmentLike = {
  tenantId: string | null;
  role: Role;
};
type SessionIssueContext = {
  sourceIp?: string | null;
  userAgent?: string | null;
};

export const loginSchema = z
  .object({
    tenantSlug: z.string().trim().min(2).max(80).optional(),
    institutionId: z.string().trim().min(2).max(80).optional(),
    email: z.string().trim().email().max(180),
    password: z.string().min(8)
  })
  .strict()
  .refine((input) => input.tenantSlug || input.institutionId, {
    message: "Workspace ID is required.",
    path: ["institutionId"]
  });

export type LoginInput = z.infer<typeof loginSchema>;

export async function login(input: LoginInput, context: SessionIssueContext = {}) {
  const institutionId = (input.institutionId ?? input.tenantSlug)?.trim().toLowerCase();

  if (!institutionId) {
    return { ok: false as const, reason: "Workspace ID is required." };
  }

  const tenant = await prisma.tenant.findUnique({
    where: { slug: institutionId },
    select: { id: true }
  });

  if (!tenant) {
    return { ok: false as const, reason: "Invalid workspace ID, email, or password." };
  }

  const user = await prisma.user.findUnique({
    where: {
      tenantId_email: {
        tenantId: tenant.id,
        email: input.email.toLowerCase()
      }
    },
    include: authUserInclude
  });

  if (!user || user.status !== "ACTIVE" || !user.passwordHash) {
    return { ok: false as const, reason: "Invalid workspace ID, email, or password." };
  }

  const passwordMatches = await bcrypt.compare(input.password, user.passwordHash);

  if (!passwordMatches) {
    return { ok: false as const, reason: "Invalid workspace ID, email, or password." };
  }

  const session = await createSession(user, context);
  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() }
  });

  return {
    ok: true as const,
    ...(await buildAuthResponse({
      user,
      sessionId: session.id,
      refreshToken: session.refreshToken,
      refreshTokenExpiresAt: session.expiresAt
    }))
  };
}

export async function refreshSession(refreshToken: string | null | undefined, context: SessionIssueContext = {}) {
  if (!refreshToken) {
    return { ok: false as const, reason: "Refresh token is required.", code: "MISSING_REFRESH_TOKEN" };
  }

  const tokenHash = hashRefreshToken(refreshToken);
  const storedToken = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: {
      session: {
        include: {
          user: {
            include: authUserInclude
          }
        }
      }
    }
  });

  if (!storedToken) {
    return { ok: false as const, reason: "Invalid or expired refresh token.", code: "INVALID_REFRESH_TOKEN" };
  }

  const now = new Date();
  const session = storedToken.session;
  const user = session.user;

  if (storedToken.usedAt || storedToken.revokedAt) {
    if (isLikelyRefreshRace(storedToken, session, now)) {
      await prisma.userSession.update({
        where: { id: session.id },
        data: {
          lastSeenAt: now,
          sourceIp: context.sourceIp ?? session.sourceIp,
          userAgent: context.userAgent ?? session.userAgent
        }
      });

      return {
        ok: false as const,
        reason: "Session refresh is already in progress. Please retry.",
        code: "REFRESH_ALREADY_ROTATED",
        sessionId: session.id,
        tenantId: session.tenantId,
        userId: session.userId,
        userEmail: user.email,
        userRoles: getRolesForTenant(user, session.tenantId)
      };
    }

    await revokeSession(session.id, "refresh_token_reuse_detected");
    return {
      ok: false as const,
      reason: "Refresh token reuse detected. Session revoked.",
      code: "TOKEN_REUSE_DETECTED",
      sessionId: session.id,
      tenantId: session.tenantId,
      userId: session.userId,
      userEmail: user.email,
      userRoles: getRolesForTenant(user, session.tenantId)
    };
  }

  if (
    storedToken.expiresAt <= now ||
    session.expiresAt <= now ||
    session.revokedAt ||
    user.status !== "ACTIVE"
  ) {
    return {
      ok: false as const,
      reason: "Invalid or expired refresh token.",
      code: "EXPIRED_OR_REVOKED_REFRESH_TOKEN",
      sessionId: session.id,
      tenantId: session.tenantId,
      userId: session.userId,
      userEmail: user.email,
      userRoles: getRolesForTenant(user, session.tenantId)
    };
  }

  const nextRefreshToken = generateRefreshToken();
  const nextRefreshTokenHash = hashRefreshToken(nextRefreshToken);
  const nextRefreshTokenId = randomUUID();

  const rotated = await prisma.$transaction(async (transaction) => {
    const consumed = await transaction.refreshToken.updateMany({
      where: {
        id: storedToken.id,
        usedAt: null,
        revokedAt: null
      },
      data: {
        usedAt: now,
        replacedByTokenId: nextRefreshTokenId
      }
    });

    if (consumed.count !== 1) return false;

    await transaction.refreshToken.create({
      data: {
        id: nextRefreshTokenId,
        sessionId: session.id,
        tokenHash: nextRefreshTokenHash,
        expiresAt: session.expiresAt
      }
    });

    await transaction.userSession.update({
      where: { id: session.id },
      data: {
        lastSeenAt: now,
        sourceIp: context.sourceIp ?? session.sourceIp,
        userAgent: context.userAgent ?? session.userAgent
      }
    });

    return true;
  });

  if (!rotated) {
    const racedToken = await prisma.refreshToken.findUnique({
      where: { id: storedToken.id },
      select: {
        usedAt: true,
        revokedAt: true,
        replacedByTokenId: true
      }
    });
    const raceCheckedAt = new Date();

    if (racedToken && isLikelyRefreshRace(racedToken, session, raceCheckedAt)) {
      await prisma.userSession.update({
        where: { id: session.id },
        data: {
          lastSeenAt: raceCheckedAt,
          sourceIp: context.sourceIp ?? session.sourceIp,
          userAgent: context.userAgent ?? session.userAgent
        }
      });

      return {
        ok: false as const,
        reason: "Session refresh is already in progress. Please retry.",
        code: "REFRESH_ALREADY_ROTATED",
        sessionId: session.id,
        tenantId: session.tenantId,
        userId: session.userId,
        userEmail: user.email,
        userRoles: getRolesForTenant(user, session.tenantId)
      };
    }

    await revokeSession(session.id, "refresh_token_race_reuse_detected");
    return {
      ok: false as const,
      reason: "Refresh token reuse detected. Session revoked.",
      code: "TOKEN_REUSE_DETECTED",
      sessionId: session.id,
      tenantId: session.tenantId,
      userId: session.userId,
      userEmail: user.email,
      userRoles: getRolesForTenant(user, session.tenantId)
    };
  }

  return {
    ok: true as const,
    ...(await buildAuthResponse({
      user,
      sessionId: session.id,
      refreshToken: nextRefreshToken,
      refreshTokenExpiresAt: session.expiresAt
    }))
  };
}

export async function revokeSession(sessionId: string, reason: string) {
  const now = new Date();

  await prisma.$transaction([
    prisma.userSession.updateMany({
      where: {
        id: sessionId,
        revokedAt: null
      },
      data: {
        revokedAt: now,
        revokedReason: reason
      }
    }),
    prisma.refreshToken.updateMany({
      where: {
        sessionId,
        revokedAt: null
      },
      data: {
        revokedAt: now
      }
    })
  ]);
}

export async function revokeSessionByRefreshToken(refreshToken: string | null | undefined, reason: string) {
  if (!refreshToken) return null;

  const storedToken = await prisma.refreshToken.findUnique({
    where: {
      tokenHash: hashRefreshToken(refreshToken)
    },
    include: {
      session: {
        include: {
          user: {
            include: authUserInclude
          }
        }
      }
    }
  });

  if (!storedToken) return null;

  await revokeSession(storedToken.sessionId, reason);

  return {
    sessionId: storedToken.sessionId,
    tenantId: storedToken.session.tenantId,
    userId: storedToken.session.userId,
    userEmail: storedToken.session.user.email,
    userRoles: getRolesForTenant(storedToken.session.user, storedToken.session.tenantId)
  };
}

export function hashRefreshToken(refreshToken: string) {
  return createHash("sha256").update(refreshToken).digest("hex");
}

export function getRefreshTokenCookieOptions(expiresAt: Date) {
  return {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: "strict" as const,
    path: "/api/auth",
    expires: expiresAt
  };
}

export function getExpiredRefreshTokenCookieOptions() {
  return {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: "strict" as const,
    path: "/api/auth"
  };
}

export async function loginWithSso(
  userId: string,
  tenantId: string,
  context: SessionIssueContext = {}
) {
  const user = await prisma.user.findFirst({
    where: { id: userId, tenantId },
    include: authUserInclude
  });

  if (!user || user.status !== "ACTIVE") {
    return { ok: false as const, reason: "User account not found or inactive." };
  }

  const session = await createSession(user, context);
  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() }
  });

  return {
    ok: true as const,
    ...(await buildAuthResponse({
      user,
      sessionId: session.id,
      refreshToken: session.refreshToken,
      refreshTokenExpiresAt: session.expiresAt
    }))
  };
}

export function getDefaultRoute(roles: Role[], hasCompletedBaseline = true, mustChangePassword = false) {
  if (mustChangePassword) return "/change-password";

  if (roles.includes(Role.PLATFORM_OWNER)) return "/platform/analytics";

  const adminRoles: Role[] = [
    Role.TENANT_ADMIN,
    Role.DEPARTMENT_MANAGER,
    Role.CONTENT_AUTHOR,
    Role.AUDITOR
  ];

  if (roles.some((role) => adminRoles.includes(role))) {
    return "/admin/analytics";
  }

  if (!hasCompletedBaseline) return "/app/baseline";

  return "/app/dashboard";
}

async function createSession(user: AuthUser, context: SessionIssueContext) {
  const refreshToken = generateRefreshToken();
  const expiresAt = addDays(new Date(), env.refreshTokenTtlDays);

  const session = await prisma.userSession.create({
    data: {
      tenantId: user.tenantId,
      userId: user.id,
      sourceIp: context.sourceIp ?? null,
      userAgent: context.userAgent ?? null,
      expiresAt,
      refreshTokens: {
        create: {
          tokenHash: hashRefreshToken(refreshToken),
          expiresAt
        }
      }
    }
  });

  return {
    id: session.id,
    refreshToken,
    expiresAt
  };
}

async function buildAuthResponse(input: {
  user: AuthUser;
  sessionId: string;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
}) {
  const roles = getRolesForTenant(input.user, input.user.tenantId);
  const hasCompletedBaseline = roles.includes(Role.LEARNER)
    ? (await prisma.assessmentResult.count({
        where: { tenantId: input.user.tenantId, userId: input.user.id }
      })) > 0
    : true;
  const defaultRoute = getDefaultRoute(roles, hasCompletedBaseline, input.user.mustChangePassword);
  const accessToken = jwt.sign(
    {
      sub: input.user.id,
      sid: input.sessionId,
      tenantId: input.user.tenantId,
      tenantSlug: input.user.tenant.slug,
      roles,
      departmentId: input.user.departmentId,
      institutionCategory: input.user.institutionCategory,
      defaultRoute
    },
    env.jwtSecret,
    { algorithm: "HS256", expiresIn: env.accessTokenTtlSeconds }
  );

  return {
    accessToken,
    refreshToken: input.refreshToken,
    refreshTokenExpiresAt: input.refreshTokenExpiresAt.toISOString(),
    session: {
      id: input.sessionId,
      expiresAt: input.refreshTokenExpiresAt.toISOString()
    },
    user: {
      id: input.user.id,
      email: input.user.email,
      displayName: input.user.displayName,
      departmentId: input.user.departmentId,
      department: input.user.department?.name ?? null,
      institutionCategory: input.user.institutionCategory,
      roles,
      permissions: getEffectivePermissions({
        userId: input.user.id,
        tenantId: input.user.tenantId,
        tenantSlug: input.user.tenant.slug,
        email: input.user.email,
        departmentId: input.user.departmentId,
        roles
      }),
      preferences: input.user.preferences ?? defaultUserPreferences(),
      defaultRoute,
      mustChangePassword: input.user.mustChangePassword,
      mustAcceptPrivacy: needsPrivacyAcceptance(input.user.privacyPolicyVersion)
    },
    tenant: {
      id: input.user.tenant.id,
      name: input.user.tenant.name,
      slug: input.user.tenant.slug,
      branding: input.user.tenant.branding
    }
  };
}

function defaultUserPreferences() {
  return {
    theme: "system",
    notificationsEmail: true,
    notificationsInApp: true,
    soundEnabled: true,
    musicEnabled: true,
    reducedMotion: false,
    language: "en"
  };
}

function getRolesForTenant(user: { roleAssignments: RoleAssignmentLike[] }, tenantId: string) {
  return user.roleAssignments
    .filter((assignment) => assignment.tenantId === tenantId || assignment.tenantId === null)
    .map((assignment) => assignment.role);
}

function generateRefreshToken() {
  return randomBytes(64).toString("base64url");
}

function isLikelyRefreshRace(
  storedToken: {
    usedAt: Date | null;
    revokedAt: Date | null;
    replacedByTokenId: string | null;
  },
  session: {
    revokedAt: Date | null;
  },
  now: Date
) {
  return Boolean(
    storedToken.usedAt &&
      !storedToken.revokedAt &&
      storedToken.replacedByTokenId &&
      !session.revokedAt &&
      now.getTime() - storedToken.usedAt.getTime() <= refreshTokenRaceGraceMs
  );
}

function addDays(date: Date, days: number) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}
