import { ContentStatus, ContentType, LearnResourceKind, Prisma } from "@prisma/client";
import { Router, type Request } from "express";
import { z, ZodError } from "zod";
import { prisma } from "../../config/prisma.js";
import { requireAuth } from "../../middleware/auth.js";
import { writeAuditLog } from "../audit/audit.service.js";
import { requirePermission } from "../security/authorization.js";
import {
  buildLearnResourceUrl,
  deleteLearnResourceFile,
  deleteUploadedResourceTempFile,
  learnResourceUpload,
  readableFileName,
  resourceKindForFileName
} from "./learnResourceUpload.service.js";
import { buildModuleVideoUrl, deleteUploadedTempFile, moduleVideoUpload } from "./videoUpload.service.js";

// Folders group related lesson videos (all the phishing ones together, all the
// password ones together) on the learner Learn page. Platform-owner only.
// Mounted under /platform by content.routes.ts.
export const learnFoldersRouter = Router();

const folderSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).optional()
});

const addVideoFieldsSchema = z.object({
  title: z.string().trim().min(3).max(160),
  topic: z.string().trim().min(2).max(80).optional(),
  summary: z.string().trim().min(10).max(600).optional()
});

const moveModuleSchema = z.object({ folderId: z.string().uuid().nullable() });

const linkResourceSchema = z.object({
  title: z.string().trim().min(3).max(160),
  // Only http(s): a stored javascript: URL would run script when a learner clicks it.
  url: z
    .string()
    .trim()
    .max(2000)
    .url()
    .refine((value) => /^https?:\/\//i.test(value), "Links must start with http:// or https://"),
  description: z.string().trim().max(300).optional()
});

const fileResourceFieldsSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(300).optional()
});

const resourceSelect = {
  id: true,
  folderId: true,
  kind: true,
  title: true,
  description: true,
  url: true,
  fileName: true,
  fileSize: true,
  createdAt: true
} satisfies Prisma.LearnResourceSelect;

const folderModuleSelect = {
  id: true,
  title: true,
  topic: true,
  summary: true,
  videoUrl: true,
  status: true,
  learnFolderId: true
} satisfies Prisma.ContentModuleSelect;

function isPrismaError(error: unknown, code: string) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}

function audit(request: Request, action: string, targetId: string, metadata: Record<string, unknown>) {
  return writeAuditLog({
    request,
    tenantId: request.auth?.tenantId,
    actorUserId: request.auth?.userId,
    actorEmail: request.auth?.email,
    actorRoles: request.auth?.roles,
    action,
    targetType: "LearnFolder",
    targetId,
    metadata
  });
}

learnFoldersRouter.get(
  "/learn-folders",
  requireAuth,
  requirePermission("platform.content.read"),
  async (_request, response, next) => {
    try {
      const [folders, unfiled] = await Promise.all([
        prisma.learnFolder.findMany({
          orderBy: { name: "asc" },
          include: {
            modules: { where: { isPlatform: true }, select: folderModuleSelect, orderBy: { createdAt: "asc" } },
            resources: { select: resourceSelect, orderBy: { createdAt: "asc" } }
          }
        }),
        // Platform modules that already have an uploaded video but aren't in any
        // folder yet (uploaded before folders existed) - so they can be filed.
        prisma.contentModule.findMany({
          where: { isPlatform: true, learnFolderId: null, videoUrl: { not: null } },
          select: folderModuleSelect,
          orderBy: { title: "asc" }
        })
      ]);

      response.json({ folders, unfiled });
    } catch (error) {
      next(error);
    }
  }
);

learnFoldersRouter.post(
  "/learn-folders",
  requireAuth,
  requirePermission("platform.content.write"),
  async (request, response, next) => {
    try {
      const input = folderSchema.parse(request.body);
      const folder = await prisma.learnFolder.create({
        data: { name: input.name, description: input.description || null }
      });

      await audit(request, "LEARN_FOLDER_CREATED", folder.id, { name: folder.name });
      response.status(201).json({ folder: { ...folder, modules: [] } });
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({ message: "Enter a folder name of at least 2 characters.", issues: error.issues });
        return;
      }
      if (isPrismaError(error, "P2002")) {
        response.status(409).json({ message: "A folder with that name already exists." });
        return;
      }
      next(error);
    }
  }
);

learnFoldersRouter.patch(
  "/learn-folders/:folderId",
  requireAuth,
  requirePermission("platform.content.write"),
  async (request, response, next) => {
    try {
      const input = folderSchema.partial().parse(request.body);
      // The five core-topic folders are what the learner journey links to, so
      // their names are fixed; their description and content stay editable.
      const existing = await prisma.learnFolder.findUnique({
        where: { id: request.params.folderId },
        select: { name: true, topicKey: true }
      });
      if (existing?.topicKey && input.name !== undefined && input.name !== existing.name) {
        response.status(409).json({ message: "This is a core topic folder and can't be renamed." });
        return;
      }
      const folder = await prisma.learnFolder.update({
        where: { id: request.params.folderId },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined ? { description: input.description || null } : {})
        }
      });

      await audit(request, "LEARN_FOLDER_UPDATED", folder.id, { name: folder.name });
      response.json({ folder });
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({ message: "Invalid folder details.", issues: error.issues });
        return;
      }
      if (isPrismaError(error, "P2025")) {
        response.status(404).json({ message: "Folder not found." });
        return;
      }
      if (isPrismaError(error, "P2002")) {
        response.status(409).json({ message: "A folder with that name already exists." });
        return;
      }
      next(error);
    }
  }
);

// Deleting a folder does NOT delete its videos: the FK is ON DELETE SET NULL,
// so they simply become unfiled (and still show on the Learn page under
// "Other videos"). Its documents, slides and links belong to the folder and are
// deleted with it (ON DELETE CASCADE), including their stored files.
learnFoldersRouter.delete(
  "/learn-folders/:folderId",
  requireAuth,
  requirePermission("platform.content.write"),
  async (request, response, next) => {
    try {
      const core = await prisma.learnFolder.findUnique({
        where: { id: request.params.folderId },
        select: { topicKey: true }
      });
      if (core?.topicKey) {
        response.status(409).json({ message: "This is a core topic folder and can't be deleted." });
        return;
      }
      const storedFiles = await prisma.learnResource.findMany({
        where: { folderId: request.params.folderId, kind: { not: LearnResourceKind.LINK } },
        select: { url: true }
      });
      const folder = await prisma.learnFolder.delete({ where: { id: request.params.folderId } });
      await Promise.all(storedFiles.map((file) => deleteLearnResourceFile(file.url)));

      await audit(request, "LEARN_FOLDER_DELETED", folder.id, {
        name: folder.name,
        resourcesDeleted: storedFiles.length
      });
      response.json({ ok: true });
    } catch (error) {
      if (isPrismaError(error, "P2025")) {
        response.status(404).json({ message: "Folder not found." });
        return;
      }
      next(error);
    }
  }
);

// Create a lesson video directly inside a folder: one upload creates the
// (published) platform module and attaches the file, so the platform owner
// doesn't fill in the full module form for every video.
learnFoldersRouter.post(
  "/learn-folders/:folderId/videos",
  requireAuth,
  requirePermission("platform.content.write"),
  moduleVideoUpload.single("video"),
  async (request, response, next) => {
    let moduleCreated = false;

    try {
      const folder = await prisma.learnFolder.findUnique({ where: { id: request.params.folderId } });

      if (!folder) {
        response.status(404).json({ message: "Folder not found." });
        return;
      }

      if (!request.file) {
        response.status(400).json({ message: "Choose a video file to upload." });
        return;
      }

      const fields = addVideoFieldsSchema.parse(request.body);
      const module = await prisma.contentModule.create({
        data: {
          title: fields.title,
          topic: fields.topic ?? folder.name,
          summary: fields.summary ?? `${fields.title} - a short lesson video.`,
          videoUrl: buildModuleVideoUrl(request.file.filename),
          learnFolderId: folder.id,
          contentType: ContentType.MODULE,
          difficulty: "FOUNDATIONAL",
          riskTags: ["source:CyberAw3h Learn"],
          targetCategories: [],
          status: ContentStatus.PUBLISHED,
          isPlatform: true,
          createdById: request.auth?.userId
        },
        select: folderModuleSelect
      });
      moduleCreated = true;

      await audit(request, "LEARN_FOLDER_VIDEO_ADDED", folder.id, {
        folder: folder.name,
        moduleId: module.id,
        title: module.title,
        fileSize: request.file.size
      });

      response.status(201).json({ module });
    } catch (error) {
      // The file is already on disk by now; if no module points at it, remove it.
      if (!moduleCreated) await deleteUploadedTempFile(request.file?.path);

      if (error instanceof ZodError) {
        response.status(400).json({
          message: "Enter a title of at least 3 characters (a description, if given, needs 10+).",
          issues: error.issues
        });
        return;
      }
      next(error);
    }
  }
);

// Move a video between folders, or out of any folder (folderId: null).
learnFoldersRouter.patch(
  "/modules/:moduleId/folder",
  requireAuth,
  requirePermission("platform.content.write"),
  async (request, response, next) => {
    try {
      const { folderId } = moveModuleSchema.parse(request.body);
      const existing = await prisma.contentModule.findFirst({
        where: { id: request.params.moduleId, isPlatform: true },
        select: { id: true, title: true }
      });

      if (!existing) {
        response.status(404).json({ message: "Platform module not found." });
        return;
      }

      if (folderId) {
        const folder = await prisma.learnFolder.findUnique({ where: { id: folderId }, select: { id: true } });
        if (!folder) {
          response.status(404).json({ message: "Folder not found." });
          return;
        }
      }

      const module = await prisma.contentModule.update({
        where: { id: existing.id },
        data: { learnFolderId: folderId },
        select: folderModuleSelect
      });

      await audit(request, "LEARN_FOLDER_VIDEO_MOVED", folderId ?? existing.id, {
        moduleId: existing.id,
        title: existing.title,
        folderId
      });
      response.json({ module });
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({ message: "Invalid folder.", issues: error.issues });
        return;
      }
      next(error);
    }
  }
);

// ---- Documents, slides and links inside a folder ----

learnFoldersRouter.post(
  "/learn-folders/:folderId/resources/link",
  requireAuth,
  requirePermission("platform.content.write"),
  async (request, response, next) => {
    try {
      const input = linkResourceSchema.parse(request.body);
      const folder = await prisma.learnFolder.findUnique({
        where: { id: request.params.folderId },
        select: { id: true, name: true }
      });

      if (!folder) {
        response.status(404).json({ message: "Folder not found." });
        return;
      }

      const resource = await prisma.learnResource.create({
        data: {
          folderId: folder.id,
          kind: LearnResourceKind.LINK,
          title: input.title,
          description: input.description || null,
          url: input.url,
          createdById: request.auth?.userId
        },
        select: resourceSelect
      });

      await audit(request, "LEARN_RESOURCE_ADDED", folder.id, { folder: folder.name, kind: "LINK", title: input.title });
      response.status(201).json({ resource });
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({
          message: "Enter a title (3+ characters) and a full link starting with http:// or https://.",
          issues: error.issues
        });
        return;
      }
      next(error);
    }
  }
);

learnFoldersRouter.post(
  "/learn-folders/:folderId/resources/file",
  requireAuth,
  requirePermission("platform.content.write"),
  learnResourceUpload.single("file"),
  async (request, response, next) => {
    let resourceCreated = false;

    try {
      const folder = await prisma.learnFolder.findUnique({
        where: { id: request.params.folderId },
        select: { id: true, name: true }
      });

      if (!folder) {
        response.status(404).json({ message: "Folder not found." });
        return;
      }

      if (!request.file) {
        response.status(400).json({ message: "Choose a PDF or slide file to upload." });
        return;
      }

      const fields = fileResourceFieldsSchema.parse(request.body);
      const displayName = readableFileName(request.file.originalname);
      const kind = resourceKindForFileName(displayName);

      if (!kind) {
        response.status(400).json({ message: "Unsupported file. Upload a PDF, PPT or PPTX file." });
        return;
      }

      const resource = await prisma.learnResource.create({
        data: {
          folderId: folder.id,
          kind,
          title: fields.title,
          description: fields.description || null,
          url: buildLearnResourceUrl(request.file.filename),
          fileName: displayName,
          fileSize: request.file.size,
          createdById: request.auth?.userId
        },
        select: resourceSelect
      });
      resourceCreated = true;

      await audit(request, "LEARN_RESOURCE_ADDED", folder.id, {
        folder: folder.name,
        kind,
        title: fields.title,
        fileSize: request.file.size
      });
      response.status(201).json({ resource });
    } catch (error) {
      // The file is on disk before validation runs; if no row points at it, remove it.
      if (!resourceCreated) await deleteUploadedResourceTempFile(request.file?.path);

      if (error instanceof ZodError) {
        response.status(400).json({ message: "Enter a title of at least 3 characters.", issues: error.issues });
        return;
      }
      next(error);
    }
  }
);

learnFoldersRouter.delete(
  "/learn-folders/:folderId/resources/:resourceId",
  requireAuth,
  requirePermission("platform.content.write"),
  async (request, response, next) => {
    try {
      const resource = await prisma.learnResource.findFirst({
        where: { id: request.params.resourceId, folderId: request.params.folderId },
        select: { id: true, title: true, kind: true, url: true }
      });

      if (!resource) {
        response.status(404).json({ message: "Item not found." });
        return;
      }

      await prisma.learnResource.delete({ where: { id: resource.id } });
      if (resource.kind !== LearnResourceKind.LINK) await deleteLearnResourceFile(resource.url);

      await audit(request, "LEARN_RESOURCE_REMOVED", request.params.folderId, {
        title: resource.title,
        kind: resource.kind
      });
      response.json({ ok: true });
    } catch (error) {
      next(error);
    }
  }
);
