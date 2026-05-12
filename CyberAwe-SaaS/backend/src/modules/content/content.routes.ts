import { Router } from "express";
import { ZodError } from "zod";
import { requireAuth, requireRoles } from "../../middleware/auth.js";
import {
  createAiTailoringDraft,
  createAiTailoringDraftSchema,
  createPlatformModule,
  createPlatformModuleSchema,
  extractPlatformModule,
  getTenantAiDrafts,
  getPlatformModules,
  getPublishedPlatformModulesForTenant,
  getTenantModules,
  updateTenantModule,
  updateTenantModuleSchema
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

contentRouter.put(
  "/modules/:moduleId",
  requireAuth,
  requireRoles("TENANT_ADMIN", "PLATFORM_OWNER", "CONTENT_AUTHOR"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const result = await updateTenantModule({
        tenantId,
        moduleId: request.params.moduleId,
        input: updateTenantModuleSchema.parse(request.body)
      });

      if (!result.ok) {
        response.status(404).json({ message: result.reason });
        return;
      }

      response.json({ module: result.module });
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({ message: "Invalid tenant content payload.", issues: error.issues });
        return;
      }

      next(error);
    }
  }
);

contentRouter.get(
  "/ai-drafts",
  requireAuth,
  requireRoles("TENANT_ADMIN", "PLATFORM_OWNER", "CONTENT_AUTHOR"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      response.json({ drafts: await getTenantAiDrafts(tenantId) });
    } catch (error) {
      next(error);
    }
  }
);

contentRouter.post(
  "/modules/:moduleId/ai-tailoring-drafts",
  requireAuth,
  requireRoles("TENANT_ADMIN", "PLATFORM_OWNER", "CONTENT_AUTHOR"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const result = await createAiTailoringDraft({
        tenantId,
        moduleId: request.params.moduleId,
        createdById: request.auth?.userId,
        input: createAiTailoringDraftSchema.parse(request.body)
      });

      if (!result.ok) {
        response.status(404).json({ message: result.reason });
        return;
      }

      response.status(201).json({ draft: result.draft });
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({ message: "Invalid AI tailoring draft payload.", issues: error.issues });
        return;
      }

      next(error);
    }
  }
);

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
