import { ContentStatus } from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import { groupLearnVideos, rankLearnVideos } from "./learnVideoRanking.js";

// Platform-owner videos are visible to every learner in every workspace - they
// deliberately skip the extract-and-assign step that tenant content goes
// through. Only PUBLISHED platform modules that actually have a video appear;
// a module still in REVIEW stays hidden until it's published.
//
// Returned grouped by the folders the platform owner created, so related
// videos (all the phishing ones, all the password ones) sit together.
export async function getLearnVideos(tenantId: string, userId: string) {
  const [modules, risks, folders] = await Promise.all([
    prisma.contentModule.findMany({
      where: { isPlatform: true, status: ContentStatus.PUBLISHED, videoUrl: { not: null } },
      select: {
        id: true,
        title: true,
        topic: true,
        summary: true,
        videoUrl: true,
        difficulty: true,
        estimatedMinutes: true,
        learnFolderId: true
      }
    }),
    prisma.riskScore.findMany({
      where: { tenantId, userId },
      select: { topic: true, score: true }
    }),
    prisma.learnFolder.findMany({
      select: { id: true, name: true, description: true },
      orderBy: { name: "asc" }
    })
  ]);

  return groupLearnVideos(rankLearnVideos(modules, risks), folders);
}
