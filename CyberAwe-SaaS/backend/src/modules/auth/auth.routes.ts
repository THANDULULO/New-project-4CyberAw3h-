import type { Request, Response } from "express";
import { Router } from "express";
import { z, ZodError } from "zod";
import { getClientIp } from "../../middleware/clientIp.js";
import { createRateLimiter } from "../../middleware/rateLimit.js";
import { writeAuditLog } from "../audit/audit.service.js";
import {
  clearLoginFailures,
  getLoginLockout,
  recordLoginFailure
} from "./authGuards.js";
import {
  getExpiredRefreshTokenCookieOptions,
  getRefreshTokenCookieOptions,
  login,
  loginSchema,
  PRIVACY_POLICY_VERSION,
  refreshSession,
  refreshTokenCookieName,
  revokeSessionByRefreshToken
} from "./auth.service.js";
import {
  forgotPasswordSchema,
  requestPasswordReset,
  resetPassword,
  resetPasswordSchema
} from "./passwordReset.service.js";
import { requireAuth } from "../../middleware/auth.js";

export const authRouter = Router();

const loginRateLimiter = createRateLimiter({
  name: "auth-login",
  windowMs: 60 * 1000,
  maxRequests: 20,
  keyGenerator: (request) => getClientIp(request),
  auditAction: "AUTH_RATE_LIMITED",
  reason: "Too many authentication requests.",
  message: "Too many authentication requests. Please wait before trying again."
});

const refreshRateLimiter = createRateLimiter({
  name: "auth-refresh",
  windowMs: 60 * 1000,
  maxRequests: 60,
  keyGenerator: (request) => getClientIp(request),
  auditAction: "AUTH_RATE_LIMITED",
  reason: "Too many authentication requests.",
  message: "Too many authentication requests. Please wait before trying again."
});

const logoutRateLimiter = createRateLimiter({
  name: "auth-logout",
  windowMs: 60 * 1000,
  maxRequests: 60,
  keyGenerator: (request) => getClientIp(request),
  auditAction: "AUTH_RATE_LIMITED",
  reason: "Too many authentication requests.",
  message: "Too many authentication requests. Please wait before trying again."
});

authRouter.post("/login", loginRateLimiter, async (request, response, next) => {
  try {
    const input = loginSchema.parse({
      tenantSlug: request.body.tenantSlug,
      institutionId: request.body.institutionId,
      email: request.body.email,
      password: request.body.password
    });
    const institutionId = (input.institutionId ?? input.tenantSlug ?? "").trim().toLowerCase();
    const loginGuardInput = {
      institutionId,
      email: input.email,
      sourceIp: getClientIp(request)
    };
    const activeLockout = await getLoginLockout(loginGuardInput);

    if (activeLockout) {
      response.setHeader("Retry-After", activeLockout.retryAfterSeconds.toString());
      await writeAuditLog({
        request,
        action: "AUTH_LOCKED_OUT",
        targetType: "UserSession",
        outcome: "DENIED",
        reason: "Login temporarily locked after repeated failures.",
        metadata: {
          institutionId,
          email: input.email.toLowerCase(),
          scope: activeLockout.scope,
          lockedUntil: activeLockout.lockedUntil.toISOString()
        }
      });
      response.status(423).json({
        message: "Login is temporarily locked. Please wait before trying again.",
        lockedUntil: activeLockout.lockedUntil.toISOString(),
        retryAfterSeconds: activeLockout.retryAfterSeconds
      });
      return;
    }

    const result = await login(input, getRequestIssueContext(request));

    if (!result.ok) {
      const nextLockout = await recordLoginFailure(loginGuardInput);
      await writeAuditLog({
        request,
        action: nextLockout ? "AUTH_LOCKED_OUT" : "AUTH_LOGIN_FAILURE",
        targetType: "UserSession",
        outcome: "FAILURE",
        reason: result.reason,
        metadata: {
          institutionId,
          email: input.email.toLowerCase(),
          lockedUntil: nextLockout?.lockedUntil.toISOString() ?? null
        }
      });

      if (nextLockout) {
        response.setHeader("Retry-After", nextLockout.retryAfterSeconds.toString());
        response.status(423).json({
          message: "Login is temporarily locked. Please wait before trying again.",
          lockedUntil: nextLockout.lockedUntil.toISOString(),
          retryAfterSeconds: nextLockout.retryAfterSeconds
        });
        return;
      }

      response.status(401).json({ message: result.reason });
      return;
    }

    await clearLoginFailures(loginGuardInput);

    await writeAuditLog({
      request,
      tenantId: result.tenant.id,
      actorUserId: result.user.id,
      actorEmail: result.user.email,
      actorRoles: result.user.roles,
      action: "SESSION_CREATED",
      targetType: "UserSession",
      targetId: result.session.id,
      metadata: {
        institutionId: result.tenant.slug,
        defaultRoute: result.user.defaultRoute,
        sessionExpiresAt: result.session.expiresAt
      }
    });

    sendAuthResponse(response, result);
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({
        message: "Invalid login request.",
        issues: error.issues
      });
      return;
    }

    next(error);
  }
});

authRouter.post("/refresh", refreshRateLimiter, async (request, response, next) => {
  try {
    const refreshToken = getRefreshTokenFromRequest(request);
    const result = await refreshSession(refreshToken, getRequestIssueContext(request));

    if (!result.ok) {
      if (result.code === "REFRESH_ALREADY_ROTATED") {
        await writeAuditLog({
          request,
          tenantId: result.tenantId,
          actorUserId: result.userId,
          actorEmail: result.userEmail,
          actorRoles: result.userRoles,
          action: "REFRESH_RACE_RETRY",
          targetType: "UserSession",
          targetId: result.sessionId,
          outcome: "FAILURE",
          reason: result.reason,
          metadata: {
            code: result.code
          }
        });
        response.status(409).json({ message: result.reason });
        return;
      }

      const action = result.code === "TOKEN_REUSE_DETECTED" ? "TOKEN_REUSE_DETECTED" : "AUTH_REFRESH_FAILURE";
      await writeAuditLog({
        request,
        tenantId: "tenantId" in result ? result.tenantId : null,
        actorUserId: "userId" in result ? result.userId : null,
        actorEmail: "userEmail" in result ? result.userEmail : null,
        actorRoles: "userRoles" in result ? result.userRoles : [],
        action,
        targetType: "UserSession",
        targetId: "sessionId" in result ? result.sessionId : null,
        outcome: result.code === "TOKEN_REUSE_DETECTED" ? "DENIED" : "FAILURE",
        reason: result.reason,
        metadata: {
          code: result.code
        }
      });
      response.clearCookie(refreshTokenCookieName, getExpiredRefreshTokenCookieOptions());
      response.status(401).json({ message: "Session expired. Please sign in again." });
      return;
    }

    await writeAuditLog({
      request,
      tenantId: result.tenant.id,
      actorUserId: result.user.id,
      actorEmail: result.user.email,
      actorRoles: result.user.roles,
      action: "REFRESH_ROTATED",
      targetType: "UserSession",
      targetId: result.session.id,
      metadata: {
        sessionExpiresAt: result.session.expiresAt
      }
    });

    sendAuthResponse(response, result);
  } catch (error) {
    next(error);
  }
});

authRouter.post("/logout", logoutRateLimiter, async (request, response, next) => {
  try {
    const revoked = await revokeSessionByRefreshToken(getRefreshTokenFromRequest(request), "logout");
    await writeAuditLog({
      request,
      tenantId: revoked?.tenantId ?? null,
      actorUserId: revoked?.userId ?? null,
      actorEmail: revoked?.userEmail ?? null,
      actorRoles: revoked?.userRoles ?? [],
      action: "SESSION_REVOKED",
      targetType: "UserSession",
      targetId: revoked?.sessionId ?? null,
      outcome: revoked ? "SUCCESS" : "FAILURE",
      reason: revoked ? null : "No refresh-token session was available to revoke.",
      metadata: {
        reason: "logout"
      }
    });

    response.clearCookie(refreshTokenCookieName, getExpiredRefreshTokenCookieOptions());
    response.json({ message: "Session revoked." });
  } catch (error) {
    next(error);
  }
});

const passwordResetRateLimiter = createRateLimiter({
  name: "auth-password-reset",
  windowMs: 15 * 60 * 1000,
  maxRequests: 5,
  keyGenerator: (request) => getClientIp(request),
  auditAction: "AUTH_RATE_LIMITED",
  reason: "Too many password reset requests.",
  message: "Too many password reset requests. Please wait before trying again."
});

authRouter.post("/forgot-password", passwordResetRateLimiter, async (request, response, next) => {
  try {
    const { institutionId, email } = forgotPasswordSchema.parse(request.body);
    await requestPasswordReset(institutionId, email);
    // Always return success to prevent email enumeration
    response.json({ message: "If that account exists, a reset link has been sent." });
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid request.", issues: error.issues });
      return;
    }
    next(error);
  }
});

authRouter.post("/reset-password", passwordResetRateLimiter, async (request, response, next) => {
  try {
    const { token, newPassword } = resetPasswordSchema.parse(request.body);
    const result = await resetPassword(token, newPassword);

    if (!result.ok) {
      response.status(400).json({ message: result.reason });
      return;
    }

    await writeAuditLog({
      request,
      action: "PASSWORD_RESET",
      targetType: "User",
      outcome: "SUCCESS"
    });

    response.json({ message: "Password updated. You can now sign in with your new password." });
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid request.", issues: error.issues });
      return;
    }
    next(error);
  }
});

authRouter.post("/change-password", requireAuth, async (request, response, next) => {
  try {
    const { z } = await import("zod");
    const { newPasswordSchema } = await import("./passwordReset.service.js");
    const schema = z.object({
      currentPassword: z.string().min(1),
      newPassword: newPasswordSchema
    });
    const { currentPassword, newPassword } = schema.parse(request.body);
    const { prisma } = await import("../../config/prisma.js");
    const bcrypt = (await import("bcryptjs")).default;
    const { sendNotificationEmail } = await import("../notifications/email.service.js");
    const { logger } = await import("../../config/logger.js");

    const user = await prisma.user.findUnique({ where: { id: request.auth!.userId } });
    if (!user?.passwordHash) {
      response.status(400).json({ message: "Password change is not available for SSO accounts." });
      return;
    }

    const matches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!matches) {
      response.status(400).json({ message: "Current password is incorrect." });
      return;
    }

    const newHash = await bcrypt.hash(newPassword, 12);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: newHash, mustChangePassword: false }
    });

    await writeAuditLog({
      request,
      tenantId: user.tenantId,
      actorUserId: user.id,
      actorEmail: user.email,
      actorRoles: request.auth?.roles ?? [],
      action: "PASSWORD_CHANGED",
      targetType: "User",
      targetId: user.id,
      outcome: "SUCCESS"
    });

    // Best-effort: the password change already succeeded regardless of this notification.
    sendNotificationEmail({
      to: user.email,
      displayName: user.displayName,
      title: "Your CyberAw3h password was changed",
      message:
        "Your CyberAw3h password was just changed. If this was you, no action is needed. If you didn't make this change, contact your institution's administrator right away."
    }).catch((error: unknown) => {
      logger.warn({ err: error, userId: user.id }, "Failed to send password-changed confirmation email");
    });

    response.json({ message: "Password updated successfully." });
  } catch (error) {
    next(error);
  }
});

const acceptPrivacySchema = z.object({ version: z.string().trim().min(1).max(40) }).strict();

authRouter.post("/accept-privacy", requireAuth, async (request, response, next) => {
  try {
    const { version } = acceptPrivacySchema.parse(request.body);
    if (version !== PRIVACY_POLICY_VERSION) {
      // The client showed an outdated notice; make it reload the current one.
      response.status(409).json({ message: "The privacy notice has been updated. Please reload and review it again." });
      return;
    }

    const { prisma } = await import("../../config/prisma.js");
    const user = await prisma.user.update({
      where: { id: request.auth!.userId },
      data: { privacyAcceptedAt: new Date(), privacyPolicyVersion: PRIVACY_POLICY_VERSION }
    });

    await writeAuditLog({
      request,
      tenantId: user.tenantId,
      actorUserId: user.id,
      actorEmail: user.email,
      actorRoles: request.auth?.roles ?? [],
      action: "PRIVACY_POLICY_ACCEPTED",
      targetType: "User",
      targetId: user.id,
      outcome: "SUCCESS",
      metadata: { version: PRIVACY_POLICY_VERSION }
    });

    response.json({ message: "Privacy notice accepted.", version: PRIVACY_POLICY_VERSION });
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid request.", issues: error.issues });
      return;
    }
    next(error);
  }
});

function sendAuthResponse(
  response: Response,
  result: {
    refreshToken: string;
    refreshTokenExpiresAt: string;
  } & Record<string, unknown>
) {
  response.cookie(
    refreshTokenCookieName,
    result.refreshToken,
    getRefreshTokenCookieOptions(new Date(result.refreshTokenExpiresAt))
  );

  const body = Object.fromEntries(Object.entries(result).filter(([key]) => key !== "refreshToken"));
  response.json(body);
}

function getRefreshTokenFromRequest(request: Request) {
  return getCookie(request, refreshTokenCookieName);
}

function getCookie(request: Request, name: string) {
  const cookieHeader = request.header("cookie");
  if (!cookieHeader) return null;

  const cookies = cookieHeader.split(";").map((cookie) => cookie.trim());
  const prefix = `${name}=`;
  const match = cookies.find((cookie) => cookie.startsWith(prefix));
  if (!match) return null;

  return decodeURIComponent(match.slice(prefix.length));
}

function getRequestIssueContext(request: Request) {
  return {
    sourceIp: getClientIp(request),
    userAgent: request.header("user-agent") ?? null
  };
}
