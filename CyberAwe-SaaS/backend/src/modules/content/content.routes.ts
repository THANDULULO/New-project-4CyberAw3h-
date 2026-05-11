import { Router } from "express";
import { ZodError } from "zod";
import { requireAuth, requireRoles } from "../../middleware/auth.js";
import {
  createPlatformModule,
  createPlatformModuleSchema,
  extractPlatformModule,
  getPlatformModules,
  getPublishedPlatformModulesForTenant,
  getTenantModules
} from "./content.service.js";

export const contentRouter = Router();

contentRouter.get("/platform/modules", requireAuth, requireRoles("PLATFORM_OWNER"), async (_request, response, next) => {
  try {
    response.json({ modules: await getPlatformModules() });
  } catch (error) {
    next(error);
  }
});

contentRouter.post("/platform/modules", requireAuth, requireRoles("PLATFORM_OWNER"), async (request, response, next) => {
  try {
    const module = await createPlatformModule(
      createPlatformModuleSchema.parse(request.body),
      request.auth?.userId
    );

    response.status(201).json({ module });
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid platform content payload.", issues: error.issues });
      return;
    }

    next(error);
  }
});

contentRouter.get("/modules", requireAuth, async (request, response) => {
  const tenantId = request.auth?.tenantId;

  if (!tenantId) {
    response.status(401).json({ message: "Authentication required." });
    return;
  }

  response.json({ modules: await getTenantModules(tenantId) });
});

contentRouter.get(
  "/cybermodstore/modules",
  requireAuth,
  requireRoles("TENANT_ADMIN", "PLATFORM_OWNER", "DEPARTMENT_MANAGER", "CONTENT_AUTHOR"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      response.json({ modules: await getPublishedPlatformModulesForTenant(tenantId) });
    } catch (error) {
      next(error);
    }
  }
);

contentRouter.post(
  "/cybermodstore/modules/:moduleId/extract",
  requireAuth,
  requireRoles("TENANT_ADMIN", "PLATFORM_OWNER", "CONTENT_AUTHOR"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const result = await extractPlatformModule({
        tenantId,
        sourceModuleId: request.params.moduleId,
        extractedById: request.auth?.userId
      });

      if (!result.ok) {
        response.status(404).json({ message: result.reason });
        return;
      }

      response.status(result.alreadyExtracted ? 200 : 201).json({
        module: result.module,
        alreadyExtracted: result.alreadyExtracted
      });
    } catch (error) {
      next(error);
    }
  }
);

contentRouter.get("/scaffold", requireAuth, (request, response) => {
  response.json({
    tenant: request.tenant,
    data: [],
    message: "Tenant module library, extraction, quizlets, and AI-assisted drafts endpoint scaffold."
  });
});
