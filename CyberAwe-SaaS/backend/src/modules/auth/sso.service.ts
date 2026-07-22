import { randomBytes } from "node:crypto";
import type { TenantSsoConfig } from "@prisma/client";
import jwt, { type JwtHeader, type SigningKeyCallback } from "jsonwebtoken";
import jwksClient from "jwks-rsa";
import { prisma } from "../../config/prisma.js";
import { logger } from "../../config/logger.js";

// CyberAw3h uses a single, shared, multi-tenant Entra ID App Registration for
// every customer -- not a "bring your own app registration" per tenant. A
// tenant admin connects their organization via Microsoft's admin-consent flow
// (see createAdminConsentUrl/completeAdminConsent below); we then only need to
// remember which Azure tenant they consented from. The app's own client
// id/secret are ours, not the customer's, so they live in env vars rather than
// per-tenant DB rows.
const ADMIN_CONSENT_STATE_PREFIX = "consent:";

function getMicrosoftSsoClientCredentials(): { clientId: string; clientSecret: string } | null {
  const clientId = process.env.MICROSOFT_SSO_CLIENT_ID;
  const clientSecret = process.env.MICROSOFT_SSO_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

const jwksClientCache = new Map<string, ReturnType<typeof jwksClient>>();

function getJwksClientForTenant(azureTenantId: string) {
  const existing = jwksClientCache.get(azureTenantId);
  if (existing) return existing;

  const client = jwksClient({
    jwksUri: `https://login.microsoftonline.com/${azureTenantId}/discovery/v2.0/keys`,
    cache: true,
    cacheMaxAge: 60 * 60 * 1000,
    rateLimit: true
  });

  jwksClientCache.set(azureTenantId, client);
  return client;
}

function verifyMicrosoftIdToken(
  idToken: string,
  opts: { azureTenantId: string; azureClientId: string }
): Promise<{ email?: string; preferred_username?: string; oid?: string }> {
  const client = getJwksClientForTenant(opts.azureTenantId);

  function getSigningKey(header: JwtHeader, callback: SigningKeyCallback) {
    client.getSigningKey(header.kid, (error, key) => {
      if (error || !key) {
        callback(error ?? new Error("Unable to resolve Microsoft signing key."));
        return;
      }
      callback(null, key.getPublicKey());
    });
  }

  return new Promise((resolve, reject) => {
    jwt.verify(
      idToken,
      getSigningKey,
      {
        algorithms: ["RS256"],
        audience: opts.azureClientId,
        issuer: [
          `https://login.microsoftonline.com/${opts.azureTenantId}/v2.0`,
          `https://sts.windows.net/${opts.azureTenantId}/`
        ]
      },
      (error, decoded) => {
        if (error || !decoded) {
          reject(error ?? new Error("Microsoft identity token failed verification."));
          return;
        }
        resolve(decoded as { email?: string; preferred_username?: string; oid?: string });
      }
    );
  });
}

export type SsoCheckResult =
  | { type: "password"; tenantName: string; branding: TenantBranding | null }
  | { type: "microsoft"; tenantName: string; branding: TenantBranding | null; authUrl: string; state: string }
  | { type: "not_found" };

type TenantBranding = {
  productName: string;
  logoUrl: string | null;
  primaryColor: string;
  accentColor: string;
};

const SSO_STATE_TTL_MINUTES = 10;

export async function checkSsoProvider(institutionId: string, email: string): Promise<SsoCheckResult> {
  const slug = institutionId.trim().toLowerCase();
  const normalizedEmail = email.toLowerCase();

  const tenant = await prisma.tenant.findUnique({
    where: { slug },
    select: {
      id: true,
      name: true,
      branding: {
        select: {
          productName: true,
          logoUrl: true,
          primaryColor: true,
          accentColor: true
        }
      },
      ssoConfig: {
        select: {
          enabled: true,
          provider: true,
          azureTenantId: true
        }
      }
    }
  });

  if (!tenant) {
    return { type: "not_found" };
  }

  const user = await prisma.user.findUnique({
    where: {
      tenantId_email: {
        tenantId: tenant.id,
        email: normalizedEmail
      }
    },
    select: { id: true, authProvider: true, status: true }
  });

  if (!user || user.status === "DEACTIVATED") {
    return { type: "not_found" };
  }

  const branding = tenant.branding ?? null;

  if (user.authProvider === "MICROSOFT_ENTRA" && tenant.ssoConfig?.enabled) {
    const credentials = getMicrosoftSsoClientCredentials();

    if (!credentials) {
      logger.error({ tenantSlug: slug }, "SSO check: workspace has SSO enabled but the app is not configured");
      return { type: "password", tenantName: tenant.name, branding };
    }

    const { azureTenantId } = tenant.ssoConfig;
    const state = randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + SSO_STATE_TTL_MINUTES * 60 * 1000);

    await prisma.ssoState.create({
      data: {
        state,
        tenantId: tenant.id,
        email: normalizedEmail,
        expiresAt
      }
    });

    const authUrl = buildMicrosoftAuthUrl({
      azureTenantId,
      azureClientId: credentials.clientId,
      state,
      email: normalizedEmail
    });

    logger.info({ tenantSlug: slug, provider: "MICROSOFT_ENTRA" }, "SSO check: redirecting to Microsoft");

    return { type: "microsoft", tenantName: tenant.name, branding, authUrl, state };
  }

  return { type: "password", tenantName: tenant.name, branding };
}

function buildMicrosoftAuthUrl(opts: {
  azureTenantId: string;
  azureClientId: string;
  state: string;
  email: string;
}) {
  const { azureTenantId, azureClientId, state, email } = opts;
  const redirectUri = encodeURIComponent(getMicrosoftRedirectUri());
  const scope = encodeURIComponent("openid profile email");
  const loginHint = encodeURIComponent(email);

  return (
    `https://login.microsoftonline.com/${azureTenantId}/oauth2/v2.0/authorize` +
    `?client_id=${azureClientId}` +
    `&response_type=code` +
    `&redirect_uri=${redirectUri}` +
    `&response_mode=query` +
    `&scope=${scope}` +
    `&state=${state}` +
    `&login_hint=${loginHint}`
  );
}

function getMicrosoftRedirectUri() {
  return process.env.MICROSOFT_REDIRECT_URI ?? "http://localhost:4000/api/auth/sso/microsoft/callback";
}

export type MicrosoftExchangeResult =
  | { ok: true; tenantId: string; userId: string }
  | { ok: false; reason: string };

export async function exchangeMicrosoftCode(code: string, state: string): Promise<MicrosoftExchangeResult> {
  const ssoState = await prisma.ssoState.findUnique({ where: { state } });

  if (!ssoState) {
    return { ok: false, reason: "Sign-in request not recognized. Please try again." };
  }

  await prisma.ssoState.delete({ where: { id: ssoState.id } }).catch(() => undefined);

  if (ssoState.expiresAt <= new Date()) {
    return { ok: false, reason: "Sign-in request expired. Please try again." };
  }

  const ssoConfig = await prisma.tenantSsoConfig.findUnique({ where: { tenantId: ssoState.tenantId } });

  if (!ssoConfig || !ssoConfig.enabled) {
    return { ok: false, reason: "Microsoft sign-in is not enabled for this workspace." };
  }

  const credentials = getMicrosoftSsoClientCredentials();

  if (!credentials) {
    logger.error({ tenantId: ssoState.tenantId }, "Microsoft token exchange: app-wide SSO client is not configured");
    return { ok: false, reason: "Microsoft sign-in is not configured for this deployment." };
  }

  let tokenResponse: { id_token?: string; access_token?: string };

  try {
    const body = new URLSearchParams({
      client_id: credentials.clientId,
      client_secret: credentials.clientSecret,
      grant_type: "authorization_code",
      code,
      redirect_uri: getMicrosoftRedirectUri(),
      scope: "openid profile email"
    });

    const tokenRequest = await fetch(
      `https://login.microsoftonline.com/${ssoConfig.azureTenantId}/oauth2/v2.0/token`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body
      }
    );

    if (!tokenRequest.ok) {
      const errorBody = await tokenRequest.text().catch(() => "");
      logger.warn({ status: tokenRequest.status, errorBody }, "Microsoft token exchange failed");
      return { ok: false, reason: "Microsoft sign-in could not be completed. Please try again." };
    }

    tokenResponse = (await tokenRequest.json()) as { id_token?: string; access_token?: string };
  } catch (error) {
    logger.error({ err: error }, "Microsoft token exchange request failed");
    return { ok: false, reason: "Microsoft sign-in is temporarily unavailable. Please try again." };
  }

  if (!tokenResponse.id_token) {
    return { ok: false, reason: "Microsoft sign-in did not return an identity token." };
  }

  let claims: { email?: string; preferred_username?: string; oid?: string };

  try {
    claims = await verifyMicrosoftIdToken(tokenResponse.id_token, {
      azureTenantId: ssoConfig.azureTenantId,
      azureClientId: credentials.clientId
    });
  } catch (error) {
    logger.warn({ err: error }, "Microsoft identity token failed signature verification");
    return { ok: false, reason: "Microsoft sign-in could not be verified. Please try again." };
  }

  const claimedEmail = (claims.email ?? claims.preferred_username ?? "").toLowerCase();

  if (!claimedEmail || claimedEmail !== ssoState.email) {
    logger.warn({ claimedEmail, expected: ssoState.email }, "Microsoft SSO email mismatch");
    return { ok: false, reason: "The signed-in Microsoft account does not match the requested workspace account." };
  }

  const user = await prisma.user.findUnique({
    where: {
      tenantId_email: {
        tenantId: ssoState.tenantId,
        email: ssoState.email
      }
    },
    select: { id: true, authProvider: true, status: true }
  });

  if (!user || user.status !== "ACTIVE" || user.authProvider !== "MICROSOFT_ENTRA") {
    return { ok: false, reason: "This account is not enabled for Microsoft sign-in." };
  }

  return { ok: true, tenantId: ssoState.tenantId, userId: user.id };
}

export async function getTenantSsoConfig(tenantId: string) {
  return prisma.tenantSsoConfig.findUnique({ where: { tenantId } });
}

export type UpsertSsoConfigResult = { ok: true; config: TenantSsoConfig } | { ok: false; reason: string };

export async function upsertTenantSsoConfig(
  tenantId: string,
  config: { azureTenantId?: string; enabled: boolean }
): Promise<UpsertSsoConfigResult> {
  const existing = await prisma.tenantSsoConfig.findUnique({ where: { tenantId } });

  if (!existing && !config.azureTenantId) {
    return {
      ok: false,
      reason: "Connect this workspace to Microsoft (admin consent) before enabling Microsoft sign-in."
    };
  }

  // Prisma validates the shape of both the update and create branches of an
  // upsert() up front, even the one that won't run -- so a create branch with
  // an omitted azureTenantId throws even when `existing` guarantees only the
  // update branch executes. Branch explicitly instead.
  const updated = existing
    ? await prisma.tenantSsoConfig.update({
        where: { tenantId },
        data: {
          enabled: config.enabled,
          ...(config.azureTenantId ? { azureTenantId: config.azureTenantId } : {})
        }
      })
    : await prisma.tenantSsoConfig.create({
        data: {
          tenantId,
          azureTenantId: config.azureTenantId!,
          enabled: config.enabled
        }
      });

  return { ok: true, config: updated };
}

const ADMIN_CONSENT_STATE_TTL_MINUTES = 10;

export function isAdminConsentState(state: string) {
  return state.startsWith(ADMIN_CONSENT_STATE_PREFIX);
}

export async function createAdminConsentUrl(tenantId: string): Promise<string | null> {
  const credentials = getMicrosoftSsoClientCredentials();
  if (!credentials) return null;

  const state = `${ADMIN_CONSENT_STATE_PREFIX}${randomBytes(32).toString("hex")}`;
  const expiresAt = new Date(Date.now() + ADMIN_CONSENT_STATE_TTL_MINUTES * 60 * 1000);

  await prisma.ssoAdminConsentState.create({ data: { state, tenantId, expiresAt } });

  const redirectUri = encodeURIComponent(getMicrosoftRedirectUri());
  const scope = encodeURIComponent("https://graph.microsoft.com/.default");

  return (
    `https://login.microsoftonline.com/organizations/v2.0/adminconsent` +
    `?client_id=${credentials.clientId}` +
    `&redirect_uri=${redirectUri}` +
    `&scope=${scope}` +
    `&state=${state}`
  );
}

export type AdminConsentCompletionResult =
  | { ok: true; tenantId: string }
  | { ok: false; tenantId: string | null; reason: string };

export async function completeAdminConsent(opts: {
  state: string;
  adminConsentGranted: boolean;
  azureTenantId: string | null;
  errorDescription: string | null;
}): Promise<AdminConsentCompletionResult> {
  const record = await prisma.ssoAdminConsentState.findUnique({ where: { state: opts.state } });

  if (!record) {
    return { ok: false, tenantId: null, reason: "Microsoft connection request not recognized. Please try again." };
  }

  await prisma.ssoAdminConsentState.delete({ where: { id: record.id } }).catch(() => undefined);

  if (record.expiresAt <= new Date()) {
    return { ok: false, tenantId: record.tenantId, reason: "Microsoft connection request expired. Please try again." };
  }

  if (!opts.adminConsentGranted || !opts.azureTenantId) {
    return {
      ok: false,
      tenantId: record.tenantId,
      reason: opts.errorDescription ?? "Microsoft admin consent was not granted."
    };
  }

  await prisma.tenantSsoConfig.upsert({
    where: { tenantId: record.tenantId },
    update: { azureTenantId: opts.azureTenantId, enabled: true },
    create: { tenantId: record.tenantId, azureTenantId: opts.azureTenantId, enabled: true }
  });

  logger.info({ tenantId: record.tenantId }, "Microsoft admin consent completed; SSO connected and enabled");

  return { ok: true, tenantId: record.tenantId };
}
