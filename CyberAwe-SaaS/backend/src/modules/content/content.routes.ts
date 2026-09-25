import { Router } from "express";
import { ZodError } from "zod";
import { prisma } from "../../config/prisma.js";
import { requireAuth } from "../../middleware/auth.js";
import { writeAuditLog } from "../audit/audit.service.js";
import { notifyTenantAdminsOfPlatformContent } from "../notifications/notifications.service.js";
import { requirePermission } from "../security/authorization.js";
import {
  createAiIngestSchema,
  createAiQuizDraft,
  createAiQuizDraftSchema,
  createAiSimulationDraft,
  createAiSimulationDraftSchema,
  createAiTailoringDraft,
  createAiTailoringDraftSchema,
  createModuleFromIngest,
  createPlatformModule,
  createPlatformModuleSchema,
  createTenantModule,
  createTenantModuleSchema,
  extractPlatformModule,
  getModuleQuizQuestions,
  getTenantAiDrafts,
  getPlatformModules,
  getPublishedPlatformModulesForTenant,
  getTenantModules,
  reviewAiDraft,
  reviewAiDraftSchema,
  upsertModuleQuizQuestions,
  upsertModuleQuizQuestionsSchema,
  updateTenantModule,
  updateTenantModuleSchema
} from "./content.service.js";
import {
  buildModuleVideoUrl,
  deleteModuleVideoFile,
  deleteUploadedTempFile,
  moduleVideoUpload
} from "./videoUpload.service.js";
import { learnFoldersRouter } from "./learnFolders.routes.js";

export const contentRouter = Router();

contentRouter.use("/platform", learnFoldersRouter);

contentRouter.get("/platform/modules", requireAuth, requirePermission("platform.content.read"), async (_request, response, next) => {
  try {
    response.json({ modules: await getPlatformModules() });
  } catch (error) {
    next(error);
  }
});

contentRouter.post("/platform/modules", requireAuth, requirePermission("platform.content.write"), async (request, response, next) => {
  try {
    const module = await createPlatformModule(
      createPlatformModuleSchema.parse(request.body),
      request.auth?.userId
    );

    await writeAuditLog({
      request,
      tenantId: request.auth?.tenantId,
      actorUserId: request.auth?.userId,
      actorEmail: request.auth?.email,
      actorRoles: request.auth?.roles,
      action: "PLATFORM_CONTENT_CREATED",
      targetType: "ContentModule",
      targetId: module.id,
      metadata: {
        title: module.title,
        topic: module.topic,
        status: module.status
      }
    });

    const notificationCount = await notifyTenantAdminsOfPlatformContent(module.id);

    response.status(201).json({ module, notificationCount });
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: "Invalid platform content payload.", issues: error.issues });
      return;
    }

    next(error);
  }
});

// Attach an uploaded video to a platform module. Platform modules are visible
// to every tenant, so the new URL is also propagated to tenant copies that were
// already extracted (extraction copies videoUrl going forward, but copies made
// before this upload would otherwise never show the video).
contentRouter.post(
  "/platform/modules/:moduleId/video",
  requireAuth,
  requirePermission("platform.content.write"),
  moduleVideoUpload.single("video"),
  async (request, response, next) => {
    try {
      const existing = await prisma.contentModule.findFirst({
        where: { id: request.params.moduleId, isPlatform: true }
      });

      if (!existing) {
        await deleteUploadedTempFile(request.file?.path);
        response.status(404).json({ message: "Platform module not found." });
        return;
      }

      if (!request.file) {
        response.status(400).json({ message: "No video file provided." });
        return;
      }

      const videoUrl = buildModuleVideoUrl(request.file.filename);
      const previousUrl = existing.videoUrl;

      const module = await prisma.$transaction(async (tx) => {
        await tx.contentModule.updateMany({
          where: {
            sourceModuleId: existing.id,
            OR: previousUrl ? [{ videoUrl: null }, { videoUrl: previousUrl }] : [{ videoUrl: null }]
          },
          data: { videoUrl }
        });
        return tx.contentModule.update({ where: { id: existing.id }, data: { videoUrl } });
      });

      await deleteModuleVideoFile(previousUrl);

      await writeAuditLog({
        request,
        tenantId: request.auth?.tenantId,
        actorUserId: request.auth?.userId,
        actorEmail: request.auth?.email,
        actorRoles: request.auth?.roles,
        action: "PLATFORM_CONTENT_VIDEO_UPLOADED",
        targetType: "ContentModule",
        targetId: module.id,
        metadata: { title: module.title, fileSize: request.file.size, mimeType: request.file.mimetype }
      });

      response.status(201).json({ module });
    } catch (error) {
      await deleteUploadedTempFile(request.file?.path);
      next(error);
    }
  }
);

contentRouter.delete(
  "/platform/modules/:moduleId/video",
  requireAuth,
  requirePermission("platform.content.write"),
  async (request, response, next) => {
    try {
      const existing = await prisma.contentModule.findFirst({
        where: { id: request.params.moduleId, isPlatform: true }
      });

      if (!existing) {
        response.status(404).json({ message: "Platform module not found." });
        return;
      }

      const previousUrl = existing.videoUrl;

      const module = await prisma.$transaction(async (tx) => {
        if (previousUrl) {
          await tx.contentModule.updateMany({
            where: { sourceModuleId: existing.id, videoUrl: previousUrl },
            data: { videoUrl: null }
          });
        }
        return tx.contentModule.update({ where: { id: existing.id }, data: { videoUrl: null } });
      });

      await deleteModuleVideoFile(previousUrl);

      await writeAuditLog({
        request,
        tenantId: request.auth?.tenantId,
        actorUserId: request.auth?.userId,
        actorEmail: request.auth?.email,
        actorRoles: request.auth?.roles,
        action: "PLATFORM_CONTENT_VIDEO_REMOVED",
        targetType: "ContentModule",
        targetId: module.id,
        metadata: { title: module.title }
      });

      response.json({ module });
    } catch (error) {
      next(error);
    }
  }
);

contentRouter.post(
  "/modules",
  requireAuth,
  requirePermission("content.tenant.write"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const result = await createTenantModule({
        tenantId,
        createdById: request.auth?.userId,
        input: createTenantModuleSchema.parse(request.body)
      });

      await writeAuditLog({
        request,
        tenantId,
        actorUserId: request.auth?.userId,
        actorEmail: request.auth?.email,
        actorRoles: request.auth?.roles,
        action: "TENANT_CONTENT_CREATED",
        targetType: "ContentModule",
        targetId: result.module.id,
        metadata: {
          title: result.module.title,
          topic: result.module.topic,
          status: result.module.status
        }
      });

      response.status(201).json({ module: result.module });
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({ message: "Invalid institution content payload.", issues: error.issues });
        return;
      }

      next(error);
    }
  }
);

contentRouter.get("/modules", requireAuth, requirePermission("content.tenant.read"), async (request, response) => {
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
  requirePermission("content.tenant.write"),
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

      await writeAuditLog({
        request,
        tenantId,
        actorUserId: request.auth?.userId,
        actorEmail: request.auth?.email,
        actorRoles: request.auth?.roles,
        action: "TENANT_CONTENT_UPDATED",
        targetType: "ContentModule",
        targetId: result.module.id,
        metadata: {
          title: result.module.title,
          status: result.module.status
        }
      });

      response.json({ module: result.module });
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({ message: "Invalid institution content payload.", issues: error.issues });
        return;
      }

      next(error);
    }
  }
);

contentRouter.get(
  "/modules/:moduleId/quiz-questions",
  requireAuth,
  requirePermission("content.tenant.read"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const result = await getModuleQuizQuestions({
        tenantId,
        moduleId: request.params.moduleId
      });

      if (!result.ok) {
        response.status(404).json({ message: result.reason });
        return;
      }

      response.json({ questions: result.questions });
    } catch (error) {
      next(error);
    }
  }
);

contentRouter.put(
  "/modules/:moduleId/quiz-questions",
  requireAuth,
  requirePermission("content.tenant.write"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const result = await upsertModuleQuizQuestions({
        tenantId,
        moduleId: request.params.moduleId,
        input: upsertModuleQuizQuestionsSchema.parse(request.body)
      });

      if (!result.ok) {
        response.status(400).json({ message: result.reason });
        return;
      }

      await writeAuditLog({
        request,
        tenantId,
        actorUserId: request.auth?.userId,
        actorEmail: request.auth?.email,
        actorRoles: request.auth?.roles,
        action: "TENANT_QUIZ_QUESTIONS_UPDATED",
        targetType: "ContentModule",
        targetId: request.params.moduleId,
        metadata: {
          questionCount: result.questions.length
        }
      });

      response.json({ questions: result.questions });
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({ message: "Invalid quiz authoring payload.", issues: error.issues });
        return;
      }

      next(error);
    }
  }
);

contentRouter.get(
  "/ai-drafts",
  requireAuth,
  requirePermission("content.ai_drafts.read"),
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
  requirePermission("content.ai_drafts.create"),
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

      await writeAuditLog({
        request,
        tenantId,
        actorUserId: request.auth?.userId,
        actorEmail: request.auth?.email,
        actorRoles: request.auth?.roles,
        action: "AI_TAILORING_DRAFT_CREATED",
        targetType: "AiDraft",
        targetId: result.draft.id,
        metadata: {
          moduleId: request.params.moduleId,
          promptLength: request.body?.prompt?.length ?? 0
        }
      });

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

contentRouter.post(
  "/modules/:moduleId/ai-quiz-drafts",
  requireAuth,
  requirePermission("content.ai_drafts.create"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const result = await createAiQuizDraft({
        tenantId,
        moduleId: request.params.moduleId,
        createdById: request.auth?.userId,
        input: createAiQuizDraftSchema.parse(request.body)
      });

      if (!result.ok) {
        response.status(404).json({ message: result.reason });
        return;
      }

      await writeAuditLog({
        request,
        tenantId,
        actorUserId: request.auth?.userId,
        actorEmail: request.auth?.email,
        actorRoles: request.auth?.roles,
        action: "AI_ADAPTIVE_QUIZ_DRAFT_CREATED",
        targetType: "AiDraft",
        targetId: result.draft.id,
        metadata: {
          moduleId: request.params.moduleId,
          questionCount: request.body?.questionCount ?? 5,
          weakTopics: request.body?.weakTopics ?? []
        }
      });

      response.status(201).json({ draft: result.draft });
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({ message: "Invalid AI quiz draft payload.", issues: error.issues });
        return;
      }

      next(error);
    }
  }
);

contentRouter.post(
  "/modules/:moduleId/ai-simulation-drafts",
  requireAuth,
  requirePermission("content.ai_drafts.create"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const result = await createAiSimulationDraft({
        tenantId,
        moduleId: request.params.moduleId,
        createdById: request.auth?.userId,
        input: createAiSimulationDraftSchema.parse(request.body)
      });

      if (!result.ok) {
        response.status(404).json({ message: result.reason });
        return;
      }

      await writeAuditLog({
        request,
        tenantId,
        actorUserId: request.auth?.userId,
        actorEmail: request.auth?.email,
        actorRoles: request.auth?.roles,
        action: "AI_SIMULATION_DRAFT_CREATED",
        targetType: "AiDraft",
        targetId: result.draft.id,
        metadata: {
          moduleId: request.params.moduleId,
          scenarioType: request.body?.scenarioType,
          difficulty: request.body?.difficulty
        }
      });

      response.status(201).json({ draft: result.draft });
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({ message: "Invalid AI simulation draft payload.", issues: error.issues });
        return;
      }

      next(error);
    }
  }
);

contentRouter.post(
  "/ai-drafts/:draftId/review",
  requireAuth,
  requirePermission("content.ai_drafts.review"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const result = await reviewAiDraft({
        tenantId,
        draftId: request.params.draftId,
        reviewedById: request.auth?.userId,
        input: reviewAiDraftSchema.parse(request.body)
      });

      if (!result.ok) {
        response.status(404).json({ message: result.reason });
        return;
      }

      await writeAuditLog({
        request,
        tenantId,
        actorUserId: request.auth?.userId,
        actorEmail: request.auth?.email,
        actorRoles: request.auth?.roles,
        action: "AI_DRAFT_REVIEWED",
        targetType: "AiDraft",
        targetId: result.draft.id,
        metadata: {
          status: result.draft.status,
          draftType: result.draft.draftType,
          simulationTemplateId: result.simulationTemplate?.id ?? null
        }
      });

      response.json({
        draft: result.draft,
        simulationTemplate: result.simulationTemplate
      });
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({ message: "Invalid AI draft review payload.", issues: error.issues });
        return;
      }

      next(error);
    }
  }
);

contentRouter.get(
  "/cybermodstore/modules",
  requireAuth,
  requirePermission("content.cybermodstore.read"),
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
  requirePermission("content.cybermodstore.extract"),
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

      await writeAuditLog({
        request,
        tenantId,
        actorUserId: request.auth?.userId,
        actorEmail: request.auth?.email,
        actorRoles: request.auth?.roles,
        action: result.alreadyExtracted ? "CYBERMODSTORE_EXTRACTION_REUSED" : "CYBERMODSTORE_MODULE_EXTRACTED",
        targetType: "ContentModule",
        targetId: result.module.id,
        metadata: {
          sourceModuleId: request.params.moduleId,
          alreadyExtracted: result.alreadyExtracted
        }
      });

      response.status(result.alreadyExtracted ? 200 : 201).json({
        module: result.module,
        alreadyExtracted: result.alreadyExtracted
      });
    } catch (error) {
      next(error);
    }
  }
);

contentRouter.post(
  "/ai-ingest",
  requireAuth,
  requirePermission("content.tenant.write"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const result = await createModuleFromIngest({
        tenantId,
        createdById: request.auth?.userId,
        input: createAiIngestSchema.parse(request.body)
      });

      await writeAuditLog({
        request,
        tenantId,
        actorUserId: request.auth?.userId,
        actorEmail: request.auth?.email,
        actorRoles: request.auth?.roles,
        action: "AI_INGEST_MODULE_CREATED",
        targetType: "ContentModule",
        targetId: result.module.id,
        metadata: {
          title: result.module.title,
          topic: result.module.topic,
          questionCount: result.questionCount
        }
      });

      response.status(201).json({ module: result.module, questionCount: result.questionCount });
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({ message: "Invalid AI ingestion payload.", issues: error.issues });
        return;
      }
      next(error);
    }
  }
);

contentRouter.get("/workspace-status", requireAuth, (request, response) => {
  response.json({
    tenant: request.tenant,
    data: [],
    message: "Institution module library, extraction, quizlets, and AI-assisted drafts workspace."
  });
});

// Learner: rate a content module (1–5 stars), upserts so re-rating is allowed
contentRouter.post(
  "/modules/:moduleId/rate",
  requireAuth,
  async (request, response, next) => {
    try {
      const { z } = await import("zod");
      const { rating } = z.object({ rating: z.coerce.number().int().min(1).max(5) }).parse(request.body);
      const { moduleId } = request.params;
      const { tenantId, userId } = request.auth!;

      const module = await prisma.contentModule.findFirst({
        where: { id: moduleId, OR: [{ tenantId }, { isPlatform: true }] },
        select: { id: true }
      });
      if (!module) {
        response.status(404).json({ message: "Module not found." });
        return;
      }

      await prisma.contentModuleRating.upsert({
        where: { tenantId_userId_moduleId: { tenantId, userId, moduleId } },
        create: { id: crypto.randomUUID(), tenantId, userId, moduleId, rating },
        update: { rating }
      });

      const agg = await prisma.contentModuleRating.aggregate({
        where: { moduleId },
        _avg: { rating: true },
        _count: { rating: true }
      });

      response.json({
        moduleId,
        userRating: rating,
        averageRating: Math.round((agg._avg.rating ?? 0) * 10) / 10,
        totalRatings: agg._count.rating
      });
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({ message: "Rating must be between 1 and 5." });
        return;
      }
      next(error);
    }
  }
);

// Get rating summary for a module (public within tenant)
contentRouter.get(
  "/modules/:moduleId/rating",
  requireAuth,
  async (request, response, next) => {
    try {
      const { moduleId } = request.params;
      const { tenantId, userId } = request.auth!;

      const [agg, userRating] = await Promise.all([
        prisma.contentModuleRating.aggregate({
          where: { moduleId },
          _avg: { rating: true },
          _count: { rating: true }
        }),
        prisma.contentModuleRating.findUnique({
          where: { tenantId_userId_moduleId: { tenantId, userId, moduleId } },
          select: { rating: true }
        })
      ]);

      response.json({
        moduleId,
        averageRating: Math.round((agg._avg.rating ?? 0) * 10) / 10,
        totalRatings: agg._count.rating,
        userRating: userRating?.rating ?? null
      });
    } catch (error) {
      next(error);
    }
  }
);
