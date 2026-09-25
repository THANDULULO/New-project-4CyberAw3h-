import { ContentStatus } from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import { rankLearnVideos } from "./learnVideoRanking.js";

// Platform-owner videos are visible to every learner in every workspace - they
// deliberately skip the extract-and-assign step that tenant content goes
// through. Only PUBLISHED platform modules that actually have a video appear;
// a module still in REVIEW stays hidden until it's published.
export async function getLearnVideos(tenantId: string, userId: string) {
  const [modules, risks] = await Promise.all([
    prisma.contentModule.findMany({
      where: { isPlatform: true, status: ContentStatus.PUBLISHED, videoUrl: { not: null } },
      select: {
        id: true,
        title: true,
        topic: true,
        summary: true,
        videoUrl: true,
        difficulty: true,
        estimatedMinutes: true
      }
    }),
    prisma.riskScore.findMany({
      where: { tenantId, userId },
      select: { topic: true, score: true }
    })
  ]);

  return rankLearnVideos(modules, risks);
}
