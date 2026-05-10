import { Router } from "express";
import { ZodError } from "zod";
import { requireAuth, requireRoles } from "../../middleware/auth.js";
import {
  createPlatformModule,
  createPlatformModuleSchema,
  getPlatformModules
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
  response.json({
    tenant: request.tenant,
    data: [],
    message: "Tenant module library, extraction, quizlets, and AI-assisted drafts endpoint scaffold."
  });
});
