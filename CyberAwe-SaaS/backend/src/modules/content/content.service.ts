import { ContentStatus, ContentType, InstitutionCategory } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";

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

export async function getPlatformModules() {
  return prisma.contentModule.findMany({
    where: { isPlatform: true },
    orderBy: { updatedAt: "desc" }
  });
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
