import { Router } from "express";
import { ZodError } from "zod";
import { requireAuth, requireRoles } from "../../middleware/auth.js";
import {
  createDepartment,
  createDepartmentSchema,
  createUser,
  createUserSchema,
  getTenantPeople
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

    response.json(await getTenantPeople(tenantId));
  } catch (error) {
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

    response.status(201).json({ department });
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid department payload.", issues: error.issues });
      return;
    }

    next(error);
  }
});
