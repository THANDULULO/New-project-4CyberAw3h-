import type { Request } from "express";
import { Router } from "express";
import { z, ZodError } from "zod";
import { logger } from "../../config/logger.js";
import { getClientIp } from "../../middleware/clientIp.js";
import { requireAuth } from "../../middleware/auth.js";
import { requirePermission } from "../security/authorization.js";
import { writeAuditLog } from "../audit/audit.service.js";
import {
  getExpiredRefreshTokenCookieOptions,
  getRefreshTokenCookieOptions,
  loginWithSso,
  refreshTokenCookieName
} from "./auth.service.js";
import {
  checkSsoProvider,
  completeAdminConsent,
  createAdminConsentUrl,
  exchangeMicrosoftCode,
  getTenantSsoConfig,
  isAdminConsentState,
  upsertTenantSsoConfig
} from "./sso.service.js";

export const ssoRouter = Router();

const ssoCheckSchema = z.object({
  institutionId: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(180)
});

const ssoConfigSchema = z.object({
  azureTenantId: z.string().trim().min(8).max(120).optional(),
  enabled: z.boolean().default(true)
});

function getRequestIssueContext(request: Request) {
  return {
    sourceIp: getClientIp(request),
    userAgent: request.header("user-agent") ?? null
  };
}

ssoRouter.post("/check", async (request, response, next) => {
  try {
    const input = ssoCheckSchema.parse(request.body);
    const result = await checkSsoProvider(input.institutionId, input.email);

    if (result.type === "not_found") {
      response.json({ type: "not_found" });
      return;
    }

    if (result.type === "microsoft") {
      response.json({
        type: "microsoft",
        tenantName: result.tenantName,
        branding: result.branding,
        authUrl: result.authUrl,
        state: result.state
      });
      return;
    }

    response.json({
      type: "password",
      tenantName: result.tenantName,
      branding: result.branding
    });
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid SSO check request.", issues: error.issues });
      return;
    }

    next(error);
  }
});

ssoRouter.get("/microsoft/callback", async (request, response, next) => {
  const frontendUrl = process.env.FRONTEND_URL ?? "http://localhost:5173";
  const { code, state, error: oauthError, error_description, admin_consent, tenant } = request.query;

  function redirectWithError(reason: string) {
    response.redirect(`${frontendUrl}/login?error=sso_failed&reason=${encodeURIComponent(reason)}`);
  }

  // Microsoft's admin-consent flow and the normal sign-in flow both land on
  // this same redirect_uri (the app only has one registered). They're told
  // apart by the "consent:" prefix on the state we generated when kicking off
  // the admin-consent request -- see sso.service.ts createAdminConsentUrl.
  if (typeof state === "string" && isAdminConsentState(state)) {
    try {
      const result = await completeAdminConsent({
        state,
        adminConsentGranted: admin_consent === "True",
        azureTenantId: typeof tenant === "string" ? tenant : null,
        errorDescription: typeof error_description === "string" ? error_description : null
      });

      await writeAuditLog({
        request,
        tenantId: result.tenantId,
        actorUserId: null,
        actorEmail: null,
        actorRoles: [],
        action: result.ok ? "SSO_ADMIN_CONSENT_COMPLETED" : "SSO_ADMIN_CONSENT_FAILED",
        targetType: "TenantSsoConfig",
        targetId: null,
        outcome: result.ok ? "SUCCESS" : "FAILURE",
        reason: result.ok ? null : result.reason,
        metadata: { provider: "MICROSOFT_ENTRA" }
      });

      if (!result.ok) {
        response.redirect(`${frontendUrl}/admin/settings?ssoConsent=failed&reason=${encodeURIComponent(result.reason)}`);
        return;
      }

      response.redirect(`${frontendUrl}/admin/settings?ssoConsent=success`);
      return;
    } catch (error) {
      next(error);
      return;
    }
  }

  if (oauthError) {
    logger.warn({ oauthError, error_description }, "Microsoft SSO callback received error");
    redirectWithError(typeof error_description === "string" ? error_description : String(oauthError));
    return;
  }

  if (typeof code !== "string" || typeof state !== "string") {
    redirectWithError("Microsoft sign-in response was missing required parameters.");
    return;
  }

  try {
    const exchange = await exchangeMicrosoftCode(code, state);

    if (!exchange.ok) {
      await writeAuditLog({
        request,
        tenantId: null,
        actorUserId: null,
        actorEmail: null,
        actorRoles: [],
        action: "SSO_LOGIN_FAILED",
        targetType: "TenantSsoConfig",
        targetId: null,
        outcome: "FAILURE",
        reason: exchange.reason,
        metadata: { provider: "MICROSOFT_ENTRA" }
      });
      redirectWithError(exchange.reason);
      return;
    }

    const result = await loginWithSso(exchange.userId, exchange.tenantId, getRequestIssueContext(request));

    if (!result.ok) {
      await writeAuditLog({
        request,
        tenantId: exchange.tenantId,
        actorUserId: exchange.userId,
        actorEmail: null,
        actorRoles: [],
        action: "SSO_LOGIN_FAILED",
        targetType: "User",
        targetId: exchange.userId,
        outcome: "FAILURE",
        reason: result.reason,
        metadata: { provider: "MICROSOFT_ENTRA" }
      });
      redirectWithError(result.reason);
      return;
    }

    await writeAuditLog({
      request,
      tenantId: result.tenant.id,
      actorUserId: result.user.id,
      actorEmail: result.user.email,
      actorRoles: result.user.roles,
      action: "SSO_LOGIN_SUCCESS",
      targetType: "UserSession",
      targetId: result.session.id,
      metadata: { provider: "MICROSOFT_ENTRA" }
    });

    response.cookie(
      refreshTokenCookieName,
      result.refreshToken,
      getRefreshTokenCookieOptions(new Date(result.refreshTokenExpiresAt))
    );

    response.redirect(`${frontendUrl}/login?sso=complete`);
  } catch (error) {
    response.clearCookie(refreshTokenCookieName, getExpiredRefreshTokenCookieOptions());
    next(error);
  }
});

ssoRouter.get("/config", requireAuth, requirePermission("settings.sso.read"), async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const config = await getTenantSsoConfig(auth.tenantId);
    response.json({
      config: config
        ? {
            azureTenantId: config.azureTenantId,
            enabled: config.enabled,
            provider: config.provider
          }
        : null
    });
  } catch (error) {
    next(error);
  }
});

ssoRouter.put("/config", requireAuth, requirePermission("settings.sso.update"), async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const input = ssoConfigSchema.parse(request.body);
    const result = await upsertTenantSsoConfig(auth.tenantId, input);

    if (!result.ok) {
      response.status(400).json({ message: result.reason });
      return;
    }

    const { config } = result;

    await writeAuditLog({
      request,
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRoles: auth.roles,
      action: "SSO_CONFIG_UPDATED",
      targetType: "TenantSsoConfig",
      targetId: config.id,
      metadata: {
        enabled: config.enabled,
        provider: config.provider
      }
    });

    response.json({
      config: {
        azureTenantId: config.azureTenantId,
        enabled: config.enabled,
        provider: config.provider
      }
    });
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid SSO configuration.", issues: error.issues });
      return;
    }

    next(error);
  }
});

ssoRouter.get(
  "/microsoft/admin-consent-url",
  requireAuth,
  requirePermission("settings.sso.update"),
  async (request, response, next) => {
    try {
      const auth = request.auth;

      if (!auth) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const url = await createAdminConsentUrl(auth.tenantId);

      if (!url) {
        response.status(503).json({ message: "Microsoft sign-in is not configured for this deployment yet." });
        return;
      }

      await writeAuditLog({
        request,
        tenantId: auth.tenantId,
        actorUserId: auth.userId,
        actorEmail: auth.email,
        actorRoles: auth.roles,
        action: "SSO_ADMIN_CONSENT_INITIATED",
        targetType: "TenantSsoConfig",
        targetId: null,
        metadata: { provider: "MICROSOFT_ENTRA" }
      });

      response.json({ url });
    } catch (error) {
      next(error);
    }
  }
);
