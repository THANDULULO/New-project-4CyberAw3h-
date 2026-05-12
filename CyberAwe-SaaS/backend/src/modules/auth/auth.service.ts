import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { Role } from "@prisma/client";
import { z } from "zod";
import { env } from "../../config/env.js";
import { prisma } from "../../config/prisma.js";

export const loginSchema = z.object({
  tenantSlug: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(8)
});

export type LoginInput = z.infer<typeof loginSchema>;

export async function login(input: LoginInput) {
  const tenant = await prisma.tenant.findUnique({
    where: { slug: input.tenantSlug },
    include: { branding: true }
  });

  if (!tenant) {
    return { ok: false as const, reason: "Invalid tenant, email, or password." };
  }

  const user = await prisma.user.findUnique({
    where: {
      tenantId_email: {
        tenantId: tenant.id,
        email: input.email.toLowerCase()
      }
    },
    include: {
      roleAssignments: true,
      department: true
    }
  });

  if (!user || user.status !== "ACTIVE" || !user.passwordHash) {
    return { ok: false as const, reason: "Invalid tenant, email, or password." };
  }

  const passwordMatches = await bcrypt.compare(input.password, user.passwordHash);

  if (!passwordMatches) {
    return { ok: false as const, reason: "Invalid tenant, email, or password." };
  }

  const roles = user.roleAssignments.map((assignment) => assignment.role);
  const defaultRoute = getDefaultRoute(roles);
  const accessToken = jwt.sign(
    {
      sub: user.id,
      tenantId: tenant.id,
      tenantSlug: tenant.slug,
      roles,
      institutionCategory: user.institutionCategory,
      defaultRoute
    },
    env.jwtSecret,
    { expiresIn: "1h" }
  );
  const refreshToken = jwt.sign(
    {
      sub: user.id,
      tenantId: tenant.id,
      tenantSlug: tenant.slug,
      tokenType: "refresh"
    },
    env.jwtSecret,
    { expiresIn: "7d" }
  );

  return {
    ok: true as const,
    accessToken,
    refreshToken,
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
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      branding: tenant.branding
    }
  };
}

export function getDefaultRoute(roles: Role[]) {
  if (roles.includes(Role.PLATFORM_OWNER)) return "/platform";

  const adminRoles: Role[] = [
    Role.TENANT_ADMIN,
    Role.DEPARTMENT_MANAGER,
    Role.CONTENT_AUTHOR,
    Role.AUDITOR
  ];

  if (roles.some((role) => adminRoles.includes(role))) {
    return "/admin";
  }

  return "/app";
}
