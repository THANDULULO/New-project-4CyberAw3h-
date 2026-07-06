import { randomBytes } from "node:crypto";
import jwt, { type JwtHeader, type SigningKeyCallback } from "jsonwebtoken";
import jwksClient from "jwks-rsa";
import { prisma } from "../../config/prisma.js";
import { logger } from "../../config/logger.js";
import { decryptField, encryptField } from "../shared/crypto.service.js";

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
          azureTenantId: true,
          azureClientId: true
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
    const { azureTenantId, azureClientId } = tenant.ssoConfig;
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

    const authUrl = buildMicrosoftAuthUrl({ azureTenantId, azureClientId, state, email: normalizedEmail });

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

  let tokenResponse: { id_token?: string; access_token?: string };

  try {
    const body = new URLSearchParams({
      client_id: ssoConfig.azureClientId,
      client_secret: decryptField(ssoConfig.azureClientSecret),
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
      azureClientId: ssoConfig.azureClientId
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

export async function upsertTenantSsoConfig(
  tenantId: string,
  config: { azureTenantId: string; azureClientId: string; azureClientSecret?: string; enabled: boolean }
) {
  const { azureClientSecret, azureTenantId, azureClientId, enabled } = config;

  return prisma.tenantSsoConfig.upsert({
    where: { tenantId },
    update: {
      azureTenantId,
      azureClientId,
      enabled,
      ...(azureClientSecret ? { azureClientSecret: encryptField(azureClientSecret) } : {})
    },
    create: {
      tenantId,
      azureTenantId,
      azureClientId,
      enabled,
      azureClientSecret: azureClientSecret ? encryptField(azureClientSecret) : ""
    }
  });
}
