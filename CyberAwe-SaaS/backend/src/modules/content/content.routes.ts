import { Router } from "express";
import { ZodError } from "zod";
import { z } from "zod";
import { AiDraftStatus, AiDraftType, ContentStatus } from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import { requireAuth, requireRoles } from "../../middleware/auth.js";
import { createTailoredDraftOutput } from "./aiTailoring.service.js";
import {
  createPlatformModule,
  createPlatformModuleSchema,
  extractPlatformModule,
  getPlatformModules,
  getPublishedPlatformModulesForTenant,
  getTenantModules
} from "./content.service.js";

export const contentRouter = Router();

const aiDraftSchema = z.object({
  audience: z.string().min(2).max(80),
  riskContext: z.string().min(2).max(120),
  tone: z.string().min(2).max(80).default("clear and supportive")
});

const reviewDraftSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  reviewNotes: z.string().max(600).optional()
});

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

contentRouter.post(
  "/modules/:moduleId/ai-drafts",
  requireAuth,
  requireRoles("TENANT_ADMIN", "PLATFORM_OWNER", "CONTENT_AUTHOR", "DEPARTMENT_MANAGER"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const input = aiDraftSchema.parse(request.body);
      const module = await prisma.contentModule.findFirst({
        where: {
          id: request.params.moduleId,
          OR: [{ tenantId }, { isPlatform: true }]
        }
      });

      if (!module) {
        response.status(404).json({ message: "Content module not found." });
        return;
      }

      const draft = await prisma.aiDraft.create({
        data: {
          tenantId,
          moduleId: module.id,
          createdById: request.auth?.userId,
          draftType: AiDraftType.CONTENT_TAILORING,
          status: "DRAFT",
          prompt: `Tailor ${module.title} for ${input.audience}. Risk context: ${input.riskContext}. Tone: ${input.tone}.`,
          output: createTailoredDraftOutput({ module, ...input })
        }
      });

      response.status(201).json({ draft });
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({ message: "Invalid AI draft payload.", issues: error.issues });
        return;
      }

      next(error);
    }
  }
);

contentRouter.get(
  "/ai-drafts",
  requireAuth,
  requireRoles("TENANT_ADMIN", "PLATFORM_OWNER", "CONTENT_AUTHOR", "DEPARTMENT_MANAGER"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const drafts = await prisma.aiDraft.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        include: {
          module: true,
          createdBy: { select: { displayName: true, email: true } },
          reviewedBy: { select: { displayName: true, email: true } }
        }
      });

      response.json({ drafts });
    } catch (error) {
      next(error);
    }
  }
);

contentRouter.patch(
  "/ai-drafts/:draftId/review",
  requireAuth,
  requireRoles("TENANT_ADMIN", "PLATFORM_OWNER", "CONTENT_AUTHOR"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const input = reviewDraftSchema.parse(request.body);
      const result = await prisma.$transaction(async (tx) => {
        const draft = await tx.aiDraft.update({
          where: { id: request.params.draftId, tenantId },
          data: {
            status: input.status as AiDraftStatus,
            reviewNotes: input.reviewNotes,
            reviewedById: request.auth?.userId
          },
          include: { module: true }
        });

        const output = draft.output as {
          title?: string;
          summary?: string | null;
          riskContext?: string;
          audience?: string;
        };

        const approvedModule =
          input.status === "APPROVED" && draft.module
            ? await tx.contentModule.create({
                data: {
                  tenantId,
                  sourceModuleId: draft.module.id,
                  title: output.title ?? `${draft.module.title} Tailored`,
                  topic: output.riskContext ?? draft.module.topic,
                  summary: output.summary ?? draft.module.summary,
                  contentType: draft.module.contentType,
                  difficulty: draft.module.difficulty,
                  estimatedMinutes: draft.module.estimatedMinutes,
                  targetCategories: draft.module.targetCategories,
                  riskTags: [...draft.module.riskTags, "ai-tailored", `audience:${output.audience ?? "tenant"}`],
                  status: ContentStatus.REVIEW,
                  isPlatform: false,
                  createdById: request.auth?.userId
                }
              })
            : null;

        return { draft, approvedModule };
      });

      response.json(result);
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({ message: "Invalid AI draft review.", issues: error.issues });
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
