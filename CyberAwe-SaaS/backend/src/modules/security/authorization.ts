import type { NextFunction, Request, Response } from "express";
import { Role } from "@prisma/client";
import { writeAuditLog } from "../audit/audit.service.js";

export const permissions = [
  "platform.tenants.read",
  "platform.tenants.create",
  "platform.tenants.admin.create",
  "platform.tenants.erase",
  "platform.audit.read",
  "platform.content.read",
  "platform.content.write",
  "tenant.settings.read",
  "tenant.settings.update",
  "users.read",
  "users.create",
  "users.update",
  "users.delete",
  "users.erase",
  "users.password.reset",
  "users.import",
  "departments.create",
  "sessions.read",
  "sessions.revoke",
  "analytics.read",
  "campaigns.read",
  "campaigns.create",
  "content.tenant.read",
  "content.tenant.write",
  "content.ai_drafts.read",
  "content.ai_drafts.create",
  "content.ai_drafts.review",
  "content.cybermodstore.read",
  "content.cybermodstore.extract",
  "threats.read",
  "threats.controls.update",
  "compliance.reports.read",
  "compliance.reports.export",
  "audit.read",
  "audit.export",
  "settings.sso.read",
  "settings.sso.update",
  "communications.read",
  "communications.send",
  "billing.read",
  "billing.manage",
  "certificates.read",
  "certificates.issue"
] as const;

export type Permission = (typeof permissions)[number];

export type AuthContext = {
  userId: string;
  tenantId: string;
  tenantSlug: string;
  email: string;
  departmentId: string | null;
  roles: Role[];
};

const tenantAdminPermissions: Permission[] = [
  "tenant.settings.read",
  "tenant.settings.update",
  "users.read",
  "users.create",
  "users.update",
  "users.delete",
  "users.erase",
  "users.password.reset",
  "users.import",
  "departments.create",
  "sessions.read",
  "sessions.revoke",
  "analytics.read",
  "campaigns.read",
  "campaigns.create",
  "content.tenant.read",
  "content.tenant.write",
  "content.ai_drafts.read",
  "content.ai_drafts.create",
  "content.ai_drafts.review",
  "content.cybermodstore.read",
  "content.cybermodstore.extract",
  "threats.read",
  "threats.controls.update",
  "compliance.reports.read",
  "compliance.reports.export",
  "audit.read",
  "audit.export",
  "settings.sso.read",
  "settings.sso.update",
  "communications.read",
  "communications.send",
  "billing.read",
  "billing.manage",
  "certificates.read",
  "certificates.issue"
];

const departmentManagerPermissions: Permission[] = [
  "users.read",
  "analytics.read",
  "campaigns.read",
  "campaigns.create",
  "content.tenant.read",
  "content.cybermodstore.read",
  "threats.read"
];

const contentAuthorPermissions: Permission[] = [
  "campaigns.read",
  "campaigns.create",
  "content.tenant.read",
  "content.tenant.write",
  "content.ai_drafts.read",
  "content.ai_drafts.create",
  "content.ai_drafts.review",
  "content.cybermodstore.read",
  "content.cybermodstore.extract",
  "threats.read",
  "threats.controls.update"
];

const auditorPermissions: Permission[] = [
  "analytics.read",
  "compliance.reports.read",
  "compliance.reports.export",
  "audit.read",
  "audit.export",
  "threats.read"
];

const learnerPermissions: Permission[] = ["threats.read"];

export const rolePermissions: Record<Role, ReadonlySet<Permission>> = {
  [Role.PLATFORM_OWNER]: new Set(permissions),
  [Role.TENANT_ADMIN]: new Set(tenantAdminPermissions),
  [Role.DEPARTMENT_MANAGER]: new Set(departmentManagerPermissions),
  [Role.CONTENT_AUTHOR]: new Set(contentAuthorPermissions),
  [Role.AUDITOR]: new Set(auditorPermissions),
  [Role.LEARNER]: new Set(learnerPermissions)
};

const tenantWideRolesByPermission: Partial<Record<Permission, Role[]>> = {
  "users.read": [Role.PLATFORM_OWNER, Role.TENANT_ADMIN],
  "users.update": [Role.PLATFORM_OWNER, Role.TENANT_ADMIN],
  "users.delete": [Role.PLATFORM_OWNER, Role.TENANT_ADMIN],
  "users.erase": [Role.PLATFORM_OWNER, Role.TENANT_ADMIN],
  "users.password.reset": [Role.PLATFORM_OWNER, Role.TENANT_ADMIN],
  "analytics.read": [Role.PLATFORM_OWNER, Role.TENANT_ADMIN, Role.AUDITOR],
  "campaigns.read": [Role.PLATFORM_OWNER, Role.TENANT_ADMIN, Role.CONTENT_AUTHOR],
  "campaigns.create": [Role.PLATFORM_OWNER, Role.TENANT_ADMIN, Role.CONTENT_AUTHOR],
  "sessions.read": [Role.PLATFORM_OWNER, Role.TENANT_ADMIN],
  "sessions.revoke": [Role.PLATFORM_OWNER, Role.TENANT_ADMIN]
};

export function hasPermission(auth: AuthContext | undefined, permission: Permission) {
  if (!auth) return false;
  return auth.roles.some((role) => rolePermissions[role]?.has(permission));
}

export function hasRole(auth: AuthContext | undefined, role: Role) {
  return Boolean(auth?.roles.includes(role));
}

export function hasAnyRole(auth: AuthContext | undefined, roles: Role[]) {
  return Boolean(auth?.roles.some((role) => roles.includes(role)));
}

export function requirePermission(permission: Permission) {
  return async (request: Request, response: Response, next: NextFunction) => {
    if (!request.auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    if (!hasPermission(request.auth, permission)) {
      await writeAuditLog({
        request,
        tenantId: request.auth.tenantId,
        actorUserId: request.auth.userId,
        actorEmail: request.auth.email,
        actorRoles: request.auth.roles,
        action: "ACCESS_DENIED",
        targetType: "Permission",
        targetId: permission,
        outcome: "DENIED",
        reason: `Missing permission: ${permission}`,
        metadata: {
          path: request.originalUrl,
          method: request.method
        }
      });

      response.status(403).json({
        message: "You do not have permission to access this CyberAw3h resource.",
        requiredPermission: permission
      });
      return;
    }

    next();
  };
}

export function getDepartmentScope(auth: AuthContext, permission: Permission) {
  const tenantWideRoles = tenantWideRolesByPermission[permission] ?? [
    Role.PLATFORM_OWNER,
    Role.TENANT_ADMIN,
    Role.AUDITOR
  ];

  if (hasAnyRole(auth, tenantWideRoles)) {
    return null;
  }

  if (hasRole(auth, Role.DEPARTMENT_MANAGER)) {
    return auth.departmentId ?? undefined;
  }

  return null;
}

export function canAssignTenantRole(auth: AuthContext, role: Role) {
  if (role === Role.PLATFORM_OWNER) {
    return false;
  }

  if (hasRole(auth, Role.PLATFORM_OWNER)) {
    return true;
  }

  if (hasRole(auth, Role.TENANT_ADMIN)) {
    return [
      Role.TENANT_ADMIN,
      Role.DEPARTMENT_MANAGER,
      Role.CONTENT_AUTHOR,
      Role.AUDITOR,
      Role.LEARNER
    ].includes(role);
  }

  return false;
}

export function getEffectivePermissions(auth: AuthContext) {
  return Array.from(new Set(auth.roles.flatMap((role) => Array.from(rolePermissions[role] ?? [])))).sort();
}
