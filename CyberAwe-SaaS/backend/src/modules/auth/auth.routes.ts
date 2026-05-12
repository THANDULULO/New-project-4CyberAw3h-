import { Router } from "express";
import jwt from "jsonwebtoken";
import { ZodError } from "zod";
import { z } from "zod";
import { env } from "../../config/env.js";
import { prisma } from "../../config/prisma.js";
import { getDefaultRoute, login, loginSchema } from "./auth.service.js";

export const authRouter = Router();
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function canAttemptLogin(key: string) {
  const now = Date.now();
  const current = loginAttempts.get(key);

  if (!current || current.resetAt <= now) {
    loginAttempts.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return true;
  }

  if (current.count >= 8) {
    return false;
  }

  current.count += 1;
  return true;
}

function clearLoginAttempts(key: string) {
  loginAttempts.delete(key);
}

const refreshPayloadSchema = z.object({
  sub: z.string(),
  tenantId: z.string(),
  tenantSlug: z.string(),
  tokenType: z.literal("refresh")
});

function getCookie(request: { headers: { cookie?: string } }, name: string) {
  const cookies = request.headers.cookie?.split(";").map((cookie) => cookie.trim()) ?? [];
  const match = cookies.find((cookie) => cookie.startsWith(`${name}=`));

  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

authRouter.post("/login", async (request, response, next) => {
  try {
    const rateLimitKey = `${request.ip}:${request.body.tenantSlug ?? request.tenant?.slug ?? "unknown"}:${request.body.email ?? "unknown"}`.toLowerCase();

    if (!canAttemptLogin(rateLimitKey)) {
      response.status(429).json({ message: "Too many login attempts. Try again in 15 minutes." });
      return;
    }

    const input = loginSchema.parse({
      tenantSlug: request.body.tenantSlug ?? request.tenant?.slug,
      email: request.body.email,
      password: request.body.password
    });

    const result = await login(input);

    if (!result.ok) {
      response.status(401).json({ message: result.reason });
      return;
    }

    clearLoginAttempts(rateLimitKey);
    response.cookie("cyberaw3h_refresh", result.refreshToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 7 * 24 * 60 * 60 * 1000
    });

    const { refreshToken: _refreshToken, ...publicResult } = result;
    response.json(publicResult);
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

authRouter.post("/logout", (_request, response) => {
  response.clearCookie("cyberaw3h_refresh");
  response.json({ message: "Client token discarded." });
});

authRouter.post("/refresh", async (request, response) => {
  const refreshToken = getCookie(request, "cyberaw3h_refresh");

  if (!refreshToken) {
    response.status(401).json({ message: "Refresh token required." });
    return;
  }

  try {
    const payload = refreshPayloadSchema.parse(jwt.verify(refreshToken, env.jwtSecret));
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        tenant: { include: { branding: true } },
        department: true,
        roleAssignments: true
      }
    });

    if (!user || user.status !== "ACTIVE" || user.tenantId !== payload.tenantId) {
      response.status(401).json({ message: "Invalid refresh token." });
      return;
    }

    const roles = user.roleAssignments.map((assignment) => assignment.role);
    const defaultRoute = getDefaultRoute(roles);
    const accessToken = jwt.sign(
      {
        sub: user.id,
        tenantId: user.tenantId,
        tenantSlug: user.tenant.slug,
        roles,
        institutionCategory: user.institutionCategory,
        defaultRoute
      },
      env.jwtSecret,
      { expiresIn: "1h" }
    );

    response.json({
      ok: true,
      accessToken,
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        department: user.department?.name ?? null,
        institutionCategory: user.institutionCategory,
        roles,
        defaultRoute
      },
      tenant: {
        id: user.tenant.id,
        name: user.tenant.name,
        slug: user.tenant.slug,
        branding: user.tenant.branding
      }
    });
  } catch {
    response.status(401).json({ message: "Invalid or expired refresh token." });
  }
});
