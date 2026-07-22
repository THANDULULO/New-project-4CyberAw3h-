import { Router } from "express";
import { ZodError } from "zod";
import { requireAuth } from "../../middleware/auth.js";
import { writeAuditLog } from "../audit/audit.service.js";
import { getDepartmentScope, requirePermission } from "../security/authorization.js";
import { paginationQuerySchema } from "../shared/pagination.js";
import {
  createDepartment,
  createDepartmentSchema,
  createUser,
  createUserSchema,
  deactivateUser,
  eraseUser,
  exportMyData,
  getTenantPeople,
  importUsers,
  importUsersSchema,
  listUserImports,
  resetUserPassword,
  resetUserPasswordSchema,
  updateUser,
  updateUserSchema
} from "./users.service.js";

export const usersRouter = Router();

usersRouter.use(requireAuth);

usersRouter.get("/", requirePermission("users.read"), async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const departmentScopeId = getDepartmentScope(auth, "users.read");

    if (departmentScopeId === undefined) {
      response.status(403).json({ message: "Department manager account is not assigned to a department." });
      return;
    }

    const pagination = paginationQuerySchema.parse(request.query);

    response.json(await getTenantPeople(auth.tenantId, departmentScopeId, pagination));
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid users query.", issues: error.issues });
      return;
    }

    next(error);
  }
});

function formatZodIssues(error: ZodError) {
  return error.issues
    .map((issue) => {
      const path = issue.path.join(".");
      return path ? `${path}: ${issue.message}` : issue.message;
    })
    .join(" ");
}

usersRouter.post("/", requirePermission("users.create"), async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const result = await createUser({
      tenantId: auth.tenantId,
      actor: auth,
      input: createUserSchema.parse(request.body)
    });

    if (!result.ok) {
      await writeAuditLog({
        request,
        tenantId: auth.tenantId,
        actorUserId: auth.userId,
        actorEmail: auth.email,
        actorRoles: auth.roles,
        action: "USER_CREATE_DENIED",
        targetType: "User",
        outcome: result.status === 403 ? "DENIED" : "FAILURE",
        reason: result.reason,
        metadata: {
          email: request.body?.email,
          requestedRole: request.body?.role
        }
      });
      response.status(result.status).json({ message: result.reason });
      return;
    }

    await writeAuditLog({
      request,
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRoles: auth.roles,
      action: "USER_CREATED",
      targetType: "User",
      targetId: result.user.id,
      metadata: {
        email: result.user.email,
        roles: result.user.roleAssignments.map((assignment) => assignment.role),
        departmentId: result.user.departmentId
      }
    });

    response.status(201).json({ user: result.user, temporaryPassword: result.temporaryPassword });
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({
        message: `Invalid user payload. ${formatZodIssues(error)}`,
        issues: error.issues
      });
      return;
    }

    next(error);
  }
});

usersRouter.patch("/:userId", requirePermission("users.update"), async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const result = await updateUser({
      tenantId: auth.tenantId,
      userId: request.params.userId,
      actor: auth,
      input: updateUserSchema.parse(request.body)
    });

    if (!result.ok) {
      response.status(result.status).json({ message: result.reason });
      return;
    }

    await writeAuditLog({
      request,
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRoles: auth.roles,
      action: "USER_UPDATED",
      targetType: "User",
      targetId: result.user.id,
      metadata: {
        email: result.user.email,
        roles: result.user.roles,
        status: result.user.status,
        departmentId: result.user.department?.id ?? null
      }
    });

    response.json({ user: result.user });
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({
        message: `Invalid user update payload. ${formatZodIssues(error)}`,
        issues: error.issues
      });
      return;
    }

    next(error);
  }
});

usersRouter.post("/:userId/password-reset", requirePermission("users.password.reset"), async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const input = resetUserPasswordSchema.parse(request.body);
    const result = await resetUserPassword({
      tenantId: auth.tenantId,
      userId: request.params.userId,
      password: input.password
    });

    if (!result.ok) {
      response.status(result.status).json({ message: result.reason });
      return;
    }

    await writeAuditLog({
      request,
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRoles: auth.roles,
      action: "USER_PASSWORD_RESET",
      targetType: "User",
      targetId: request.params.userId,
      metadata: {
        email: result.user.email
      }
    });

    response.json({ message: "Password reset and active sessions revoked." });
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({
        message: `Invalid password reset payload. ${formatZodIssues(error)}`,
        issues: error.issues
      });
      return;
    }

    next(error);
  }
});

usersRouter.delete("/:userId", requirePermission("users.delete"), async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const result = await deactivateUser({
      tenantId: auth.tenantId,
      userId: request.params.userId,
      actorUserId: auth.userId
    });

    if (!result.ok) {
      response.status(result.status).json({ message: result.reason });
      return;
    }

    await writeAuditLog({
      request,
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRoles: auth.roles,
      action: "USER_DEACTIVATED",
      targetType: "User",
      targetId: result.user.id,
      metadata: {
        email: result.user.email
      }
    });

    response.json({ user: result.user });
  } catch (error) {
    next(error);
  }
});

// GDPR/POPIA-style erasure request - anonymizes the target user's identifying
// fields rather than hard-deleting the row (see the comment on eraseUser() for
// why). Deliberately a separate permission from users.delete/deactivate so
// this consequential, hard-to-reverse action isn't reachable by anything that
// merely has ordinary user-management access.
usersRouter.post("/:userId/erase", requirePermission("users.erase"), async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const result = await eraseUser({
      tenantId: auth.tenantId,
      userId: request.params.userId,
      actorUserId: auth.userId
    });

    if (!result.ok) {
      response.status(result.status).json({ message: result.reason });
      return;
    }

    await writeAuditLog({
      request,
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRoles: auth.roles,
      action: "USER_DATA_ERASED",
      targetType: "User",
      targetId: result.user.id,
      metadata: {
        previousEmail: result.previousEmail
      }
    });

    response.json({ user: result.user });
  } catch (error) {
    next(error);
  }
});

// Self-service data export (GDPR/POPIA right of access and data portability).
// Any authenticated user can pull their own data - no special permission
// needed beyond being the account in question, matching the existing
// self-service pattern used by /analytics/me/* and /assessments/me/*.
usersRouter.get("/me/export", async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const data = await exportMyData({ tenantId: auth.tenantId, userId: auth.userId });

    if (!data) {
      response.status(404).json({ message: "User not found." });
      return;
    }

    await writeAuditLog({
      request,
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRoles: auth.roles,
      action: "USER_DATA_EXPORTED",
      targetType: "User",
      targetId: auth.userId
    });

    response.setHeader("Content-Disposition", `attachment; filename="cyberaw3h-my-data-${auth.userId}.json"`);
    response.json(data);
  } catch (error) {
    next(error);
  }
});

usersRouter.post("/departments", requirePermission("departments.create"), async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const department = await createDepartment(
      auth.tenantId,
      createDepartmentSchema.parse(request.body)
    );

    await writeAuditLog({
      request,
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRoles: auth.roles,
      action: "DEPARTMENT_CREATED",
      targetType: "Department",
      targetId: department.id,
      metadata: {
        name: department.name
      }
    });

    response.status(201).json({ department });
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid department payload.", issues: error.issues });
      return;
    }

    next(error);
  }
});

usersRouter.get("/imports", requirePermission("users.import"), async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const pagination = paginationQuerySchema.parse(request.query);

    response.json(await listUserImports(auth.tenantId, pagination));
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid import history query.", issues: error.issues });
      return;
    }

    next(error);
  }
});

usersRouter.post("/imports", requirePermission("users.import"), async (request, response, next) => {
  try {
    const auth = request.auth;

    if (!auth) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const result = await importUsers({
      tenantId: auth.tenantId,
      createdById: auth.userId,
      actor: auth,
      input: importUsersSchema.parse(request.body)
    });

    await writeAuditLog({
      request,
      tenantId: auth.tenantId,
      actorUserId: auth.userId,
      actorEmail: auth.email,
      actorRoles: auth.roles,
      action: "USERS_IMPORTED",
      targetType: "UserImport",
      targetId: result.import.id,
      outcome: result.errors.length ? "FAILURE" : "SUCCESS",
      reason: result.errors.length ? "One or more import rows failed validation." : null,
      metadata: {
        fileName: result.import.fileName,
        totalRows: result.import.totalRows,
        importedRows: result.import.importedRows,
        failedRows: result.import.failedRows
      }
    });

    response.status(201).json(result);
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid user import payload.", issues: error.issues });
      return;
    }

    next(error);
  }
});
