import { AiDraftStatus, AiDraftType, ContentStatus, ContentType, InstitutionCategory, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import {
  createAdaptiveQuizDraftOutput,
  createSimulationDraftOutput,
  createTailoredDraftOutput,
  ingestTextToModule
} from "./aiTailoring.service.js";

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

export const createTenantModuleSchema = z.object({
  title: z.string().min(3).max(160),
  topic: z.string().min(2).max(80),
  summary: z.string().min(10).max(900),
  contentType: z.nativeEnum(ContentType).default(ContentType.MODULE),
  difficulty: z.string().min(3).max(40).default("FOUNDATIONAL"),
  estimatedMinutes: z.coerce.number().int().min(1).max(240).optional(),
  targetCategories: z.array(z.nativeEnum(InstitutionCategory)).default([]),
  riskTags: riskTagSchema.default([])
});

export type CreateTenantModuleInput = z.infer<typeof createTenantModuleSchema>;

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

export const createAiIngestSchema = z.object({
  rawText: z.string().min(50).max(8000),
  topicHint: z.string().max(80).optional().default("")
});

export type CreateAiIngestInput = z.infer<typeof createAiIngestSchema>;

export const createAiSimulationDraftSchema = z.object({
  prompt: z
    .string()
    .min(10)
    .max(1200)
    .optional()
    .default("Create a human-reviewed social engineering simulation draft from this module."),
  scenarioType: z.string().min(3).max(80).default("Phishing email"),
  difficulty: z.string().min(3).max(40).default("FOUNDATIONAL")
});

export const reviewAiDraftSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  reviewNotes: z.string().max(1200).optional().default("")
});

const quizQuestionOptionSchema = z.object({
  id: z.string().min(1).max(24),
  text: z.string().min(2).max(300)
});

const quizQuestionSchema = z.object({
  id: z.string().optional(),
  topic: z.string().min(2).max(80),
  riskTag: z.string().min(2).max(80),
  prompt: z.string().min(12).max(700),
  options: z.array(quizQuestionOptionSchema).min(2).max(6),
  correctOptionId: z.string().min(1).max(24),
  explanation: z.string().min(12).max(700)
});

export const upsertModuleQuizQuestionsSchema = z.object({
  questions: z.array(quizQuestionSchema).min(3).max(20)
});

export type UpdateTenantModuleInput = z.infer<typeof updateTenantModuleSchema>;
export type CreateAiTailoringDraftInput = z.infer<typeof createAiTailoringDraftSchema>;
export type CreateAiQuizDraftInput = z.infer<typeof createAiQuizDraftSchema>;
export type CreateAiSimulationDraftInput = z.infer<typeof createAiSimulationDraftSchema>;
export type ReviewAiDraftInput = z.infer<typeof reviewAiDraftSchema>;
export type UpsertModuleQuizQuestionsInput = z.infer<typeof upsertModuleQuizQuestionsSchema>;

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

export async function createTenantModule({
  tenantId,
  createdById,
  input
}: {
  tenantId: string;
  createdById?: string;
  input: CreateTenantModuleInput;
}) {
  const module = await prisma.contentModule.create({
    data: {
      tenantId,
      isPlatform: false,
      title: input.title,
      topic: input.topic,
      summary: input.summary,
      contentType: input.contentType,
      difficulty: input.difficulty,
      estimatedMinutes: input.estimatedMinutes,
      targetCategories: input.targetCategories,
      riskTags: input.riskTags,
      status: ContentStatus.DRAFT,
      createdById: createdById ?? null
    }
  });

  return { ok: true as const, module };
}

export async function createModuleFromIngest({
  tenantId,
  createdById,
  input
}: {
  tenantId: string;
  createdById?: string;
  input: CreateAiIngestInput;
}) {
  const parsed = await ingestTextToModule({
    rawText: input.rawText,
    topicHint: input.topicHint || undefined
  });

  const module = await prisma.contentModule.create({
    data: {
      tenantId,
      isPlatform: false,
      title: parsed.title,
      topic: parsed.topic,
      summary: parsed.summary,
      contentType: ContentType.MODULE,
      difficulty: parsed.difficulty,
      estimatedMinutes: parsed.estimatedMinutes,
      targetCategories: [],
      riskTags: parsed.riskTags,
      status: ContentStatus.DRAFT,
      createdById: createdById ?? null
    }
  });

  await prisma.contentQuizQuestion.createMany({
    data: parsed.questions.map((q, i) => ({
      tenantId,
      moduleId: module.id,
      topic: q.topic,
      riskTag: q.riskTag,
      prompt: q.prompt,
      options: q.options,
      correctOptionId: q.correctOptionId,
      explanation: q.explanation,
      sortOrder: i
    }))
  });

  return { ok: true as const, module, questionCount: parsed.questions.length };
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

export async function getModuleQuizQuestions({
  tenantId,
  moduleId
}: {
  tenantId: string;
  moduleId: string;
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

  const questions = await prisma.contentQuizQuestion.findMany({
    where: { moduleId: existingModule.id },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }]
  });

  return { ok: true as const, questions };
}

export async function upsertModuleQuizQuestions({
  tenantId,
  moduleId,
  input
}: {
  tenantId: string;
  moduleId: string;
  input: UpsertModuleQuizQuestionsInput;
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

  const invalidQuestion = input.questions.find((question) => {
    const optionIds = new Set(question.options.map((option) => option.id));
    return optionIds.size !== question.options.length || !optionIds.has(question.correctOptionId);
  });

  if (invalidQuestion) {
    return {
      ok: false as const,
      reason: `Question "${invalidQuestion.prompt}" must have unique option IDs and a valid correct answer.`
    };
  }

  const questions = await prisma.$transaction(async (tx) => {
    await tx.contentQuizQuestion.deleteMany({
      where: { moduleId: existingModule.id }
    });

    await tx.contentQuizQuestion.createMany({
      data: input.questions.map((question, index) => ({
        tenantId,
        moduleId: existingModule.id,
        topic: question.topic,
        riskTag: question.riskTag,
        prompt: question.prompt,
        options: question.options as Prisma.InputJsonValue,
        correctOptionId: question.correctOptionId,
        explanation: question.explanation,
        sortOrder: index
      }))
    });

    return tx.contentQuizQuestion.findMany({
      where: { moduleId: existingModule.id },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }]
    });
  });

  return { ok: true as const, questions };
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
      status: AiDraftStatus.REVIEW,
      prompt: input.prompt,
      output: await createTailoredDraftOutput({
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
      status: AiDraftStatus.REVIEW,
      prompt: input.prompt,
      output: await createAdaptiveQuizDraftOutput({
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

export async function createAiSimulationDraft({
  tenantId,
  moduleId,
  createdById,
  input
}: {
  tenantId: string;
  moduleId: string;
  createdById?: string;
  input: CreateAiSimulationDraftInput;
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
      draftType: AiDraftType.SIMULATION_SCENARIO,
      status: AiDraftStatus.REVIEW,
      prompt: input.prompt,
      output: await createSimulationDraftOutput({
        module,
        prompt: input.prompt,
        scenarioType: input.scenarioType,
        difficulty: input.difficulty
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

export async function reviewAiDraft({
  tenantId,
  draftId,
  reviewedById,
  input
}: {
  tenantId: string;
  draftId: string;
  reviewedById?: string;
  input: ReviewAiDraftInput;
}) {
  const existingDraft = await prisma.aiDraft.findFirst({
    where: { id: draftId, tenantId },
    include: { module: true }
  });

  if (!existingDraft) {
    return { ok: false as const, reason: "AI draft not found." };
  }

  const nextStatus =
    input.status === "APPROVED" ? AiDraftStatus.APPROVED : AiDraftStatus.REJECTED;
  const shouldPublishSimulation =
    nextStatus === AiDraftStatus.APPROVED &&
    existingDraft.status !== AiDraftStatus.APPROVED &&
    existingDraft.draftType === AiDraftType.SIMULATION_SCENARIO;
  const output = asRecord(existingDraft.output);

  const result = await prisma.$transaction(async (tx) => {
    const simulationTemplate =
      shouldPublishSimulation && existingDraft.module
        ? await tx.simulationTemplate.create({
            data: {
              tenantId,
              title: stringValue(output.title) ?? `${existingDraft.module.title} simulation`,
              topic: stringValue(output.topic) ?? existingDraft.module.topic,
              difficulty: stringValue(output.difficulty) ?? existingDraft.module.difficulty,
              scenario: stringValue(output.scenario) ?? existingDraft.prompt,
              reason:
                stringValue(output.safeResponse) ??
                "Admin-approved simulation scenario generated from a reviewed CyberAw3h draft.",
              riskTags: existingDraft.module.riskTags,
              status: ContentStatus.PUBLISHED,
              isPlatform: false,
              createdById: reviewedById
            }
          })
        : null;
    const draft = await tx.aiDraft.update({
      where: { id: existingDraft.id },
      data: {
        status: nextStatus,
        reviewedById,
        reviewNotes: input.reviewNotes || null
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

    return { draft, simulationTemplate };
  });

  return { ok: true as const, ...result };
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
    },
    include: {
      quizQuestions: {
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }]
      }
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
        videoUrl: sourceModule.videoUrl,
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

    if (sourceModule.quizQuestions.length > 0) {
      await tx.contentQuizQuestion.createMany({
        data: sourceModule.quizQuestions.map((question) => ({
          tenantId,
          moduleId: tenantModule.id,
          topic: question.topic,
          riskTag: question.riskTag,
          prompt: question.prompt,
          options: question.options as Prisma.InputJsonValue,
          correctOptionId: question.correctOptionId,
          explanation: question.explanation,
          sortOrder: question.sortOrder
        }))
      });
    }

    return tenantModule;
  });

  return { ok: true as const, module: result, alreadyExtracted: false };
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function stringValue(value: unknown) {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}
