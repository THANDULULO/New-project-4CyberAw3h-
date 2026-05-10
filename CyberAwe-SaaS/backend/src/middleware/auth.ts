import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../config/env.js";

const tokenPayloadSchema = z.object({
  sub: z.string(),
  tenantId: z.string(),
  tenantSlug: z.string(),
  roles: z.array(z.string())
});

declare global {
  namespace Express {
    interface Request {
      auth?: {
        userId: string;
        tenantId: string;
        tenantSlug: string;
        roles: string[];
      };
    }
  }
}

export function requireAuth(request: Request, response: Response, next: NextFunction) {
  const header = request.header("authorization");
  const token = header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : null;

  if (!token) {
    response.status(401).json({ message: "Authentication required." });
    return;
  }

  try {
    const payload = tokenPayloadSchema.parse(jwt.verify(token, env.jwtSecret));

    request.auth = {
      userId: payload.sub,
      tenantId: payload.tenantId,
      tenantSlug: payload.tenantSlug,
      roles: payload.roles
    };

    request.tenant = {
      id: payload.tenantId,
      slug: payload.tenantSlug
    };

    next();
  } catch {
    response.status(401).json({ message: "Invalid or expired token." });
  }
}

export function requireRoles(...allowedRoles: string[]) {
  return (request: Request, response: Response, next: NextFunction) => {
    if (!request.auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const canAccess = request.auth.roles.some((role) => allowedRoles.includes(role));

    if (!canAccess) {
      response.status(403).json({
        message: "You do not have permission to access this CyberAw3h resource.",
        requiredRoles: allowedRoles
      });
      return;
    }

    next();
  };
}

