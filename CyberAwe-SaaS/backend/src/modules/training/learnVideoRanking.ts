// Same threshold the baseline assessment uses for recommendedTopics
// (assessments.service.ts: risk.score >= 45). Keeping them equal means the
// "recommended" badge on the Learn page never disagrees with what the learner
// was told on their baseline result screen.
export const RECOMMENDED_RISK_THRESHOLD = 45;

type RiskInput = { topic: string; score: number };

function normalizeTopic(topic: string) {
  return topic.trim().toLowerCase();
}

// A video topic matches a risk topic when they're equal, or one contains the
// other ("Phishing" video for a "Spear Phishing" risk). Containment needs a
// minimum length so a 2-letter topic can't match everything.
function topicsMatch(videoTopic: string, riskTopic: string) {
  const a = normalizeTopic(videoTopic);
  const b = normalizeTopic(riskTopic);
  if (!a || !b) return false;
  if (a === b) return true;
  const [shorter, longer] = a.length <= b.length ? [a, b] : [b, a];
  return shorter.length >= 4 && longer.includes(shorter);
}

export function rankLearnVideos<T extends { topic: string; title: string }>(
  videos: T[],
  risks: RiskInput[]
): Array<T & { recommended: boolean; riskScore: number | null }> {
  const ranked = videos.map((video) => {
    const matching = risks.filter((risk) => topicsMatch(video.topic, risk.topic));
    const riskScore = matching.length ? Math.max(...matching.map((risk) => risk.score)) : null;
    return {
      ...video,
      riskScore,
      recommended: riskScore !== null && riskScore >= RECOMMENDED_RISK_THRESHOLD
    };
  });

  // Recommended first, highest risk first; everything else alphabetical by
  // topic then title so the list is stable between visits.
  return ranked.sort((left, right) => {
    if (left.recommended !== right.recommended) return left.recommended ? -1 : 1;
    if (left.recommended && right.recommended) {
      return (right.riskScore ?? 0) - (left.riskScore ?? 0) || left.title.localeCompare(right.title);
    }
    return left.topic.localeCompare(right.topic) || left.title.localeCompare(right.title);
  });
}

export type LearnFolderInfo = {
  id: string;
  name: string;
  description: string | null;
  // Documents, slides and links in the folder. A folder that has these but no
  // video is still worth showing.
  resources?: unknown[];
};

// Learners see folders as the primary structure. A folder with any recommended
// video is listed first (highest risk topic first), the rest alphabetically;
// videos inside a folder keep the order rankLearnVideos gave them. Folders with
// no visible video or material are omitted, and videos with no (or an unknown) folder land
// in `ungrouped`.
export function groupLearnVideos<
  V extends { learnFolderId: string | null; recommended: boolean; riskScore: number | null },
  F extends LearnFolderInfo
>(videos: V[], folders: F[]) {
  const videosByFolder = new Map<string, V[]>();
  const ungrouped: V[] = [];
  const knownFolderIds = new Set(folders.map((folder) => folder.id));

  for (const video of videos) {
    if (video.learnFolderId && knownFolderIds.has(video.learnFolderId)) {
      videosByFolder.set(video.learnFolderId, [...(videosByFolder.get(video.learnFolderId) ?? []), video]);
    } else {
      ungrouped.push(video);
    }
  }

  const groups = folders
    .filter((folder) => videosByFolder.has(folder.id) || (folder.resources?.length ?? 0) > 0)
    .map((folder) => {
      const folderVideos = videosByFolder.get(folder.id) ?? [];
      const topRisk = Math.max(-1, ...folderVideos.map((video) => video.riskScore ?? -1));
      return {
        ...folder,
        recommended: folderVideos.some((video) => video.recommended),
        topRisk,
        videos: folderVideos
      };
    })
    .sort((left, right) => {
      if (left.recommended !== right.recommended) return left.recommended ? -1 : 1;
      if (left.recommended) return right.topRisk - left.topRisk || left.name.localeCompare(right.name);
      return left.name.localeCompare(right.name);
    });

  return { folders: groups, ungrouped };
}
