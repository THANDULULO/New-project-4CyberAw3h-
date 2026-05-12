import { Router } from "express";
import { ZodError } from "zod";
import { prisma } from "../../config/prisma.js";
import { requireAuth, requireRoles } from "../../middleware/auth.js";
import { writeAuditLog } from "../audit/audit.service.js";
import {
  createDepartment,
  createDepartmentSchema,
  createUser,
  createUserSchema,
  getTenantPeople,
  importUsers,
  importUsersSchema,
  resetPasswordSchema,
  resetUserPassword,
  updateUser,
  updateUserSchema
} from "./users.service.js";

export const usersRouter = Router();

usersRouter.use(requireAuth);
usersRouter.use(requireRoles("TENANT_ADMIN", "PLATFORM_OWNER", "DEPARTMENT_MANAGER"));

usersRouter.get("/", async (request, response, next) => {
  try {
    const tenantId = request.auth?.tenantId;

    if (!tenantId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const isDepartmentOnly =
      request.auth?.roles.includes("DEPARTMENT_MANAGER") &&
      !request.auth.roles.some((role) => ["TENANT_ADMIN", "PLATFORM_OWNER"].includes(role));
    const actor = isDepartmentOnly
      ? await prisma.user.findUnique({ where: { id: request.auth?.userId }, select: { departmentId: true } })
      : null;

    response.json(await getTenantPeople(tenantId, actor?.departmentId));
  } catch (error) {
    next(error);
  }
});

usersRouter.patch("/:userId", async (request, response, next) => {
  try {
    const tenantId = request.auth?.tenantId;

    if (!tenantId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const user = await updateUser(tenantId, request.params.userId, updateUserSchema.parse(request.body));
    await writeAuditLog({
      tenantId,
      actorUserId: request.auth?.userId,
      action: "USER_UPDATED",
      targetType: "User",
      targetId: request.params.userId,
      metadata: request.body
    });
    response.json({ user });
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid user update.", issues: error.issues });
      return;
    }

    next(error);
  }
});

usersRouter.post("/:userId/reset-password", async (request, response, next) => {
  try {
    const tenantId = request.auth?.tenantId;

    if (!tenantId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const user = await resetUserPassword(
      tenantId,
      request.params.userId,
      resetPasswordSchema.parse(request.body)
    );
    await writeAuditLog({
      tenantId,
      actorUserId: request.auth?.userId,
      action: "USER_PASSWORD_RESET",
      targetType: "User",
      targetId: request.params.userId
    });
    response.json({ user });
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid password reset.", issues: error.issues });
      return;
    }

    next(error);
  }
});

usersRouter.post("/imports", async (request, response, next) => {
  try {
    const tenantId = request.auth?.tenantId;

    if (!tenantId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const result = await importUsers(
      tenantId,
      request.auth?.userId,
      importUsersSchema.parse(request.body)
    );
    await writeAuditLog({
      tenantId,
      actorUserId: request.auth?.userId,
      action: "USER_IMPORT",
      targetType: "UserImport",
      targetId: result.import.id,
      metadata: { importedRows: result.import.importedRows, failedRows: result.import.failedRows }
    });

    response.status(201).json(result);
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid user import.", issues: error.issues });
      return;
    }

    next(error);
  }
});

usersRouter.post("/", async (request, response, next) => {
  try {
    const tenantId = request.auth?.tenantId;

    if (!tenantId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const user = await createUser(tenantId, createUserSchema.parse(request.body));
    await writeAuditLog({
      tenantId,
      actorUserId: request.auth?.userId,
      action: "USER_CREATED",
      targetType: "User",
      targetId: user.id,
      metadata: { email: user.email }
    });
    response.status(201).json({ user });
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid user payload.", issues: error.issues });
      return;
    }

    next(error);
  }
});

usersRouter.post("/departments", async (request, response, next) => {
  try {
    const tenantId = request.auth?.tenantId;

    if (!tenantId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const department = await createDepartment(
      tenantId,
      createDepartmentSchema.parse(request.body)
    );
    await writeAuditLog({
      tenantId,
      actorUserId: request.auth?.userId,
      action: "DEPARTMENT_CREATED",
      targetType: "Department",
      targetId: department.id,
      metadata: { name: department.name }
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
