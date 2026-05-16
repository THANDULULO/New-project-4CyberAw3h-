import { AiDraftStatus, AiDraftType, ContentStatus, ContentType, InstitutionCategory } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { createAdaptiveQuizDraftOutput, createTailoredDraftOutput } from "./aiTailoring.service.js";

const riskTagSchema = z
  .string()
  .transform((value) =>
    value
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean)
  )
  .or(z.array(z.string()))
  .transform((value) => (Array.isArray(value) ? value.map((tag) => tag.trim()).filter(Boolean) : value));

export const createPlatformModuleSchema = z.object({
  title: z.string().min(3).max(160),
  topic: z.string().min(2).max(80),
  summary: z.string().min(10).max(600),
  contentType: z.nativeEnum(ContentType).default(ContentType.MODULE),
  difficulty: z.string().min(3).max(40).default("FOUNDATIONAL"),
  estimatedMinutes: z.coerce.number().int().min(1).max(240).optional(),
  targetCategories: z.array(z.nativeEnum(InstitutionCategory)).default([]),
  riskTags: riskTagSchema.default([]),
  sourceName: z.string().min(2).max(120),
  sourceUrl: z.string().url().optional().or(z.literal("")),
  status: z.nativeEnum(ContentStatus).default(ContentStatus.REVIEW)
});

export type CreatePlatformModuleInput = z.infer<typeof createPlatformModuleSchema>;

export const updateTenantModuleSchema = z.object({
  title: z.string().min(3).max(160),
  topic: z.string().min(2).max(80),
  summary: z.string().min(10).max(900),
  difficulty: z.string().min(3).max(40),
  estimatedMinutes: z.coerce.number().int().min(1).max(240).optional(),
  targetCategories: z.array(z.nativeEnum(InstitutionCategory)).default([]),
  riskTags: riskTagSchema.default([]),
  status: z.nativeEnum(ContentStatus).default(ContentStatus.DRAFT)
});

export const createAiTailoringDraftSchema = z.object({
  prompt: z.string().min(10).max(1200),
  tenantRequirements: z.string().min(5).max(1200).optional().default("")
});

export const createAiQuizDraftSchema = z.object({
  prompt: z.string().min(10).max(1200).optional().default("Generate an adaptive quiz draft from this module."),
  weakTopics: riskTagSchema.default([]),
  questionCount: z.coerce.number().int().min(3).max(8).default(5)
});

export type UpdateTenantModuleInput = z.infer<typeof updateTenantModuleSchema>;
export type CreateAiTailoringDraftInput = z.infer<typeof createAiTailoringDraftSchema>;
export type CreateAiQuizDraftInput = z.infer<typeof createAiQuizDraftSchema>;

export async function getPlatformModules() {
  return prisma.contentModule.findMany({
    where: { isPlatform: true },
    orderBy: { updatedAt: "desc" }
  });
}

export async function getPublishedPlatformModulesForTenant(tenantId: string) {
  const [modules, extractions] = await Promise.all([
    prisma.contentModule.findMany({
      where: {
        isPlatform: true,
        status: ContentStatus.PUBLISHED
      },
      orderBy: [{ topic: "asc" }, { title: "asc" }]
    }),
    prisma.contentExtraction.findMany({
      where: { tenantId },
      select: { sourceModuleId: true, tenantModuleId: true }
    })
  ]);

  const extractedBySourceId = new Map(
    extractions.map((extraction) => [extraction.sourceModuleId, extraction.tenantModuleId])
  );

  return modules.map((module) => ({
    ...module,
    isExtracted: extractedBySourceId.has(module.id),
    tenantModuleId: extractedBySourceId.get(module.id) ?? null
  }));
}

export async function getTenantModules(tenantId: string) {
  return prisma.contentModule.findMany({
    where: {
      tenantId,
      isPlatform: false
    },
    orderBy: { updatedAt: "desc" }
  });
}

export async function updateTenantModule({
  tenantId,
  moduleId,
  input
}: {
  tenantId: string;
  moduleId: string;
  input: UpdateTenantModuleInput;
}) {
  const existingModule = await prisma.contentModule.findFirst({
    where: {
      id: moduleId,
      tenantId,
      isPlatform: false
    }
  });

  if (!existingModule) {
    return { ok: false as const, reason: "Institution content module not found." };
  }

  const module = await prisma.contentModule.update({
    where: { id: moduleId },
    data: {
      title: input.title,
      topic: input.topic,
      summary: input.summary,
      difficulty: input.difficulty,
      estimatedMinutes: input.estimatedMinutes,
      targetCategories: input.targetCategories,
      riskTags: input.riskTags,
      status: input.status
    }
  });

  return { ok: true as const, module };
}

export async function getTenantAiDrafts(tenantId: string) {
  return prisma.aiDraft.findMany({
    where: { tenantId },
    orderBy: { updatedAt: "desc" },
    include: {
      module: {
        select: {
          id: true,
          title: true,
          topic: true
        }
      }
    }
  });
}

export async function createAiTailoringDraft({
  tenantId,
  moduleId,
  createdById,
  input
}: {
  tenantId: string;
  moduleId: string;
  createdById?: string;
  input: CreateAiTailoringDraftInput;
}) {
  const module = await prisma.contentModule.findFirst({
    where: {
      id: moduleId,
      tenantId,
      isPlatform: false
    }
  });

  if (!module) {
    return { ok: false as const, reason: "Institution content module not found." };
  }

  const draft = await prisma.aiDraft.create({
    data: {
      tenantId,
      moduleId,
      createdById,
      draftType: AiDraftType.CONTENT_TAILORING,
      status: AiDraftStatus.DRAFT,
      prompt: input.prompt,
      output: createTailoredDraftOutput({
        module,
        audience: "institution learners",
        riskContext: input.tenantRequirements || module.topic,
        tone: "clear, supportive, action-oriented",
        prompt: input.prompt,
        tenantRequirements: input.tenantRequirements
      })
    },
    include: {
      module: {
        select: {
          id: true,
          title: true,
          topic: true
        }
      }
    }
  });

  return { ok: true as const, draft };
}

export async function createAiQuizDraft({
  tenantId,
  moduleId,
  createdById,
  input
}: {
  tenantId: string;
  moduleId: string;
  createdById?: string;
  input: CreateAiQuizDraftInput;
}) {
  const module = await prisma.contentModule.findFirst({
    where: {
      id: moduleId,
      tenantId,
      isPlatform: false
    }
  });

  if (!module) {
    return { ok: false as const, reason: "Institution content module not found." };
  }

  const draft = await prisma.aiDraft.create({
    data: {
      tenantId,
      moduleId,
      createdById,
      draftType: AiDraftType.ADAPTIVE_QUIZ,
      status: AiDraftStatus.DRAFT,
      prompt: input.prompt,
      output: createAdaptiveQuizDraftOutput({
        module,
        prompt: input.prompt,
        weakTopics: input.weakTopics,
        questionCount: input.questionCount
      })
    },
    include: {
      module: {
        select: {
          id: true,
          title: true,
          topic: true
        }
      }
    }
  });

  return { ok: true as const, draft };
}

export async function createPlatformModule(input: CreatePlatformModuleInput, createdById?: string) {
  return prisma.contentModule.create({
    data: {
      title: input.title,
      topic: input.topic,
      summary: input.summary,
      contentType: input.contentType,
      difficulty: input.difficulty,
      estimatedMinutes: input.estimatedMinutes,
      targetCategories: input.targetCategories,
      riskTags: [
        ...new Set([
          ...input.riskTags,
          `source:${input.sourceName}`,
          ...(input.sourceUrl ? [`sourceUrl:${input.sourceUrl}`] : [])
        ])
      ],
      status: input.status,
      isPlatform: true,
      createdById
    }
  });
}

export async function extractPlatformModule({
  tenantId,
  sourceModuleId,
  extractedById
}: {
  tenantId: string;
  sourceModuleId: string;
  extractedById?: string;
}) {
  const sourceModule = await prisma.contentModule.findFirst({
    where: {
      id: sourceModuleId,
      isPlatform: true,
      status: ContentStatus.PUBLISHED
    }
  });

  if (!sourceModule) {
    return { ok: false as const, reason: "Published CyberModStore module not found." };
  }

  const existingExtraction = await prisma.contentExtraction.findFirst({
    where: {
      tenantId,
      sourceModuleId
    },
    include: { tenantModule: true }
  });

  if (existingExtraction) {
    return { ok: true as const, module: existingExtraction.tenantModule, alreadyExtracted: true };
  }

  const result = await prisma.$transaction(async (tx) => {
    const tenantModule = await tx.contentModule.create({
      data: {
        tenantId,
        sourceModuleId: sourceModule.id,
        title: sourceModule.title,
        topic: sourceModule.topic,
        summary: sourceModule.summary,
        contentType: sourceModule.contentType,
        difficulty: sourceModule.difficulty,
        estimatedMinutes: sourceModule.estimatedMinutes,
        targetCategories: sourceModule.targetCategories,
        riskTags: sourceModule.riskTags,
        status: ContentStatus.DRAFT,
        isPlatform: false,
        createdById: extractedById
      }
    });

    await tx.contentExtraction.create({
      data: {
        tenantId,
        sourceModuleId: sourceModule.id,
        tenantModuleId: tenantModule.id,
        extractedById,
        extractionNotes: "Extracted from master CyberModStore."
      }
    });

    return tenantModule;
  });

  return { ok: true as const, module: result, alreadyExtracted: false };
}
