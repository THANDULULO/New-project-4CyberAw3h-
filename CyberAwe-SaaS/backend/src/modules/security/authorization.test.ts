import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Role } from "@prisma/client";
import {
  type AuthContext,
  canAssignTenantRole,
  getDepartmentScope,
  hasPermission
} from "./authorization.js";

function actor(roles: Role[], departmentId: string | null = "dept-1"): AuthContext {
  return {
    userId: "user-1",
    tenantId: "tenant-1",
    tenantSlug: "tenant",
    email: "user@example.test",
    departmentId,
    roles
  };
}

describe("authorization", () => {
  it("blocks platform owner assignment through tenant user provisioning", () => {
    assert.equal(canAssignTenantRole(actor([Role.TENANT_ADMIN]), Role.PLATFORM_OWNER), false);
    assert.equal(canAssignTenantRole(actor([Role.PLATFORM_OWNER]), Role.PLATFORM_OWNER), false);
  });

  it("allows tenant admins to assign tenant-scoped roles", () => {
    assert.equal(canAssignTenantRole(actor([Role.TENANT_ADMIN]), Role.AUDITOR), true);
    assert.equal(canAssignTenantRole(actor([Role.TENANT_ADMIN]), Role.DEPARTMENT_MANAGER), true);
  });

  it("does not let department managers create users", () => {
    const departmentManager = actor([Role.DEPARTMENT_MANAGER]);

    assert.equal(hasPermission(departmentManager, "users.create"), false);
    assert.equal(hasPermission(departmentManager, "sessions.revoke"), false);
    assert.equal(canAssignTenantRole(departmentManager, Role.LEARNER), false);
  });

  it("allows tenant admins to manage institution sessions", () => {
    const tenantAdmin = actor([Role.TENANT_ADMIN]);

    assert.equal(hasPermission(tenantAdmin, "sessions.read"), true);
    assert.equal(hasPermission(tenantAdmin, "sessions.revoke"), true);
  });

  it("scopes department managers to their department for tenant-wide resources", () => {
    assert.equal(getDepartmentScope(actor([Role.DEPARTMENT_MANAGER], "dept-42"), "users.read"), "dept-42");
    assert.equal(getDepartmentScope(actor([Role.DEPARTMENT_MANAGER], null), "users.read"), undefined);
    assert.equal(getDepartmentScope(actor([Role.TENANT_ADMIN], null), "users.read"), null);
  });
});
