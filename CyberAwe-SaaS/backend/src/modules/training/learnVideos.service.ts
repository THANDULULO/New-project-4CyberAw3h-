import { ContentStatus } from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import { CORE_TOPICS, resolveCoreTopicKey } from "../learning/coreTopics.js";
import { groupLearnVideos, rankLearnVideos } from "./learnVideoRanking.js";

// Platform-owner videos are visible to every learner in every workspace - they
// deliberately skip the extract-and-assign step that tenant content goes
// through. Only PUBLISHED platform modules that actually have a video appear;
// a module still in REVIEW stays hidden until it's published.
//
// Documents, slides and links in each folder come along with it.
// Returned grouped by the folders the platform owner created, so related
// videos (all the phishing ones, all the password ones) sit together.
export async function getLearnLibrary(tenantId: string, userId: string) {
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
      select: {
        id: true,
        name: true,
        description: true,
        topicKey: true,
        resources: {
          select: { id: true, kind: true, title: true, description: true, url: true, fileName: true, fileSize: true },
          orderBy: { createdAt: "asc" }
        }
      },
      orderBy: { name: "asc" }
    })
  ]);

  const grouped = groupLearnVideos(rankLearnVideos(modules, risks), folders);
  const folderTopicKeyById = new Map(folders.map((folder) => [folder.id, folder.topicKey]));

  // Tag every video with the core topic it teaches: its own topic text first,
  // then the core folder it was filed in. Lets the Learn page (and the
  // journey's "review this topic" links) pull in videos that live in a
  // differently named folder.
  const withTopicKey = <V extends { topic: string; learnFolderId: string | null }>(video: V) => ({
    ...video,
    topicKey: resolveCoreTopicKey(video.topic) ?? (video.learnFolderId ? folderTopicKeyById.get(video.learnFolderId) ?? null : null)
  });

  const filledGroups = grouped.folders.map((folder) => ({ ...folder, videos: folder.videos.map(withTopicKey) }));

  // The five core-topic folders always show for learners, even before anyone
  // has uploaded to them, so each topic has a visible home. Other empty
  // folders stay hidden, as before.
  const filledIds = new Set(filledGroups.map((folder) => folder.id));
  const emptyCoreGroups = folders
    .filter((folder) => folder.topicKey && !filledIds.has(folder.id))
    .map((folder) => ({
      ...folder,
      recommended: false,
      topRisk: -1,
      videos: [] as typeof filledGroups[number]["videos"]
    }));
  const coreOrder = (topicKey: string | null) => {
    const index = CORE_TOPICS.findIndex((topic) => topic.key === topicKey);
    return index === -1 ? CORE_TOPICS.length : index;
  };
  // Recommended first (as before), then the core topics in their fixed order,
  // then any other folders alphabetically.
  const folderGroups = [...filledGroups, ...emptyCoreGroups].sort((left, right) => {
    if (left.recommended !== right.recommended) return left.recommended ? -1 : 1;
    if (left.recommended) return right.topRisk - left.topRisk || left.name.localeCompare(right.name);
    return coreOrder(left.topicKey ?? null) - coreOrder(right.topicKey ?? null) || left.name.localeCompare(right.name);
  });
  const ungrouped = grouped.ungrouped.map(withTopicKey);

  // One entry per core topic, always, so the page can say "nothing here yet"
  // for a topic instead of the folder silently not existing.
  const topics = CORE_TOPICS.map((topic) => {
    const folder = folderGroups.find((candidate) => candidate.topicKey === topic.key);
    const elsewhere = [...folderGroups.filter((candidate) => candidate.topicKey !== topic.key).flatMap((candidate) => candidate.videos), ...ungrouped]
      .filter((video) => video.topicKey === topic.key);
    return {
      key: topic.key,
      label: topic.label,
      description: topic.description,
      folderId: folder?.id ?? null,
      lessonCount: (folder ? folder.videos.length + folder.resources.length : 0) + elsewhere.length
    };
  });

  return { folders: folderGroups, ungrouped, topics };
}
