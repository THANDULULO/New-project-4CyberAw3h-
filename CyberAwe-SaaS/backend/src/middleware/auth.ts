import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { Role } from "@prisma/client";
import { z } from "zod";
import { env } from "../config/env.js";
import { prisma } from "../config/prisma.js";

const tokenPayloadSchema = z.object({
  sub: z.string(),
  sid: z.string(),
  tenantId: z.string(),
  tenantSlug: z.string(),
  roles: z.array(z.nativeEnum(Role)).optional()
});

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: {
        userId: string;
        sessionId: string;
        tenantId: string;
        tenantSlug: string;
        email: string;
        departmentId: string | null;
        roles: Role[];
      };
    }
  }
}

export async function requireAuth(request: Request, response: Response, next: NextFunction) {
  const header = request.header("authorization");
  const token = header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : null;

  if (!token) {
    response.status(401).json({ message: "Authentication required." });
    return;
  }

  try {
    const payload = tokenPayloadSchema.parse(jwt.verify(token, env.jwtSecret, { algorithms: ["HS256"] }));
    const activeSession = await prisma.userSession.findFirst({
      where: {
        id: payload.sid,
        userId: payload.sub,
        tenantId: payload.tenantId,
        revokedAt: null,
        expiresAt: {
          gt: new Date()
        }
      },
      select: {
        id: true
      }
    });

    if (!activeSession) {
      response.status(401).json({ message: "Invalid or expired token." });
      return;
    }

    const user = await prisma.user.findFirst({
      where: {
        id: payload.sub,
        tenantId: payload.tenantId,
        status: "ACTIVE"
      },
      include: {
        tenant: true,
        roleAssignments: true
      }
    });

    if (!user) {
      response.status(401).json({ message: "Invalid or expired token." });
      return;
    }

    const roles = user.roleAssignments
      .filter((assignment) => assignment.tenantId === user.tenantId || assignment.tenantId === null)
      .map((assignment) => assignment.role);

    request.auth = {
      userId: user.id,
      sessionId: activeSession.id,
      tenantId: user.tenantId,
      tenantSlug: user.tenant.slug,
      email: user.email,
      departmentId: user.departmentId,
      roles
    };

    request.tenant = {
      id: user.tenantId,
      slug: user.tenant.slug
    };

    next();
  } catch {
    response.status(401).json({ message: "Invalid or expired token." });
  }
}

export function requireRoles(...allowedRoles: Array<Role | string>) {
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
