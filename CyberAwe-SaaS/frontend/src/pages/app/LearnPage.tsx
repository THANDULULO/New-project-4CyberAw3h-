import { useEffect, useMemo, useState } from "react";
import { Clock, ExternalLink, FileText, FolderOpen, Presentation, Sparkles, Video } from "lucide-react";
import {
  type Journey,
  type LearnLibrary,
  type LearnResource,
  type LearnVideo,
  getJourney,
  getLearnLibrary,
  recordLearnerEvent
} from "../../lib/api";
import { getCoreTopic } from "../../lib/coreTopics";
import { clearResumePoint, getResumePoint } from "../../lib/resumePoint";
import { PageHeader } from "../shared/PageHeader";

// `topicKey` comes from a "review this topic" link (/app/learn/phishing). The page
// then shows only that topic: its folder, plus lessons on the same topic that live
// in other folders, so the learner lands straight on the content to work through.
// "See all lessons" returns to the full library.
export function LearnPage({
  token,
  topicKey,
  onNavigate
}: {
  token: string;
  topicKey?: string;
  onNavigate?: (path: string) => void;
}) {
  const [library, setLibrary] = useState<LearnLibrary>({ folders: [], ungrouped: [] });
  const [notice, setNotice] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [journey, setJourney] = useState<Journey | null>(null);

  // Only the topic view needs the journey: it is how the learner gets back.
  useEffect(() => {
    if (!topicKey) return;
    getJourney(token)
      .then(setJourney)
      .catch(() => setJourney(null));
  }, [token, topicKey]);

  // Arriving focused on a topic (via "Review lessons" or the journey's
  // eLearning step) is itself the "visited this topic's content" signal the
  // journey's eLearning stage checks for — logged once per arrival, not per
  // video played, since the library's videos are already playable inline
  // without a separate "open" action.
  useEffect(() => {
    const topic = getCoreTopic(topicKey);
    if (!topic) return;
    void recordLearnerEvent(token, {
      eventType: "CONTENT_STARTED",
      targetType: "LearnTopic",
      targetId: topic.key,
      topic: topic.label
    });
  }, [token, topicKey]);

  useEffect(() => {
    getLearnLibrary(token)
      .then(setLibrary)
      .catch((error: Error) => setNotice(error.message))
      .finally(() => setIsLoading(false));
  }, [token]);

  const isEmpty =
    library.ungrouped.length === 0 &&
    library.folders.every((folder) => folder.videos.length === 0 && folder.resources.length === 0);
  const focusTopic = getCoreTopic(topicKey);
  const focusSummary = library.topics?.find((topic) => topic.key === focusTopic?.key) ?? null;

  // Where "Resume" goes: the page the learner followed the review link from, or
  // else the next open step of their journey.
  const resumeStage = journey?.stages.find((stage) => stage.id === journey.nextStage) ?? null;
  const resumePath = focusTopic ? getResumePoint() ?? resumeStage?.path ?? null : null;
  const resumeLabel = getResumePoint() ? "Resume where you left off" : resumeStage ? `Continue: ${resumeStage.label}` : "Back to your path";
  function resume() {
    if (!onNavigate) return;
    const target = resumePath ?? "/app/dashboard";
    clearResumePoint();
    onNavigate(target);
  }

  const folders = useMemo(() => {
    if (!focusTopic) return library.folders;
    return [...library.folders].sort((left, right) => {
      const leftFocus = left.topicKey === focusTopic.key ? 0 : 1;
      const rightFocus = right.topicKey === focusTopic.key ? 0 : 1;
      return leftFocus - rightFocus;
    });
  }, [focusTopic, library.folders]);

  const visibleFolders = useMemo(
    () => (focusTopic ? folders.filter((folder) => folder.topicKey === focusTopic.key) : folders),
    [focusTopic, folders]
  );

  const relatedVideos = useMemo(() => {
    if (!focusTopic) return [];
    return [
      ...library.folders.filter((folder) => folder.topicKey !== focusTopic.key).flatMap((folder) => folder.videos),
      ...library.ungrouped
    ].filter((video) => video.topicKey === focusTopic.key);
  }, [focusTopic, library.folders, library.ungrouped]);

  return (
    <>
      <PageHeader
        eyebrow={focusTopic ? "Review" : "Learn"}
        title={focusTopic ? focusTopic.label : "Short lessons on staying safe online"}
        description={
          focusTopic
            ? focusSummary?.description ?? "Work through these lessons, then head back to where you were."
            : "Quick videos, guides and links on the threats you're most likely to meet, and exactly what to do about them. Topics you're weakest on are listed first."
        }
      />

      {focusTopic ? (
        <div className="learn-topic-banner">
          <div>
            <span className="kicker">Showing only</span>
            <strong>{focusTopic.label}</strong>
          </div>
          {onNavigate ? (
            <div className="learn-topic-actions">
              <button className="gradient-button compact" onClick={resume} type="button">
                {resumeLabel}
              </button>
              <button className="secondary-action compact" onClick={() => onNavigate("/app/learn")} type="button">
                See all lessons
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {focusTopic && !isLoading && !notice && focusSummary && focusSummary.lessonCount === 0 ? (
        <div className="empty-state compact learn-topic-empty">
          <Video size={24} />
          <strong>No {focusTopic.label} lessons yet</strong>
          <span>They haven't been added yet. Check back soon, or browse the rest of the library meanwhile.</span>
        </div>
      ) : null}

      {notice ? <div className="notice">{notice}</div> : null}

      {isLoading ? <p className="panel-copy">Loading lessons...</p> : null}

      {!isLoading && !notice && isEmpty && !focusTopic ? (
        <div className="empty-state compact">
          <Video size={24} />
          <strong>Nothing here yet</strong>
          <span>New lessons are added regularly. Check back soon.</span>
        </div>
      ) : null}

      {visibleFolders.map((folder, index) => (
        // Recommended folders (and the first one, so the page never opens fully
        // collapsed) start expanded; the rest stay collapsed to keep it scannable.
        <details
          className="learn-folder"
          key={folder.id}
          open={focusTopic ? folder.topicKey === focusTopic.key : folder.recommended || index === 0}
        >
          <summary className="learn-folder-summary">
            <FolderOpen size={18} />
            <span className="learn-folder-name">{folder.name}</span>
            <span className="learn-folder-count">
              {describeFolderContents(folder.videos.length, folder.resources.length) || "Coming soon"}
            </span>
            {folder.recommended ? (
              <span className="learn-recommended-badge">
                <Sparkles size={11} /> Recommended for you
              </span>
            ) : null}
          </summary>
          {folder.description ? <p className="panel-copy learn-folder-description">{folder.description}</p> : null}
          {folder.videos.length === 0 && folder.resources.length === 0 ? (
            <p className="panel-copy learn-folder-empty">No lessons here yet. New ones are added regularly.</p>
          ) : null}
          {folder.videos.length > 0 ? (
            <div className="learn-video-grid">
              {folder.videos.map((video) => (
                <LearnVideoCard key={video.id} video={video} />
              ))}
            </div>
          ) : null}
          {folder.resources.length > 0 ? <LearnResourceList resources={folder.resources} /> : null}
        </details>
      ))}

      {relatedVideos.length > 0 && focusTopic ? (
        <details className="learn-folder" open>
          <summary className="learn-folder-summary">
            <Video size={18} />
            <span className="learn-folder-name">More on {focusTopic.label}</span>
            <span className="learn-folder-count">{describeFolderContents(relatedVideos.length, 0)}</span>
          </summary>
          <div className="learn-video-grid">
            {relatedVideos.map((video) => (
              <LearnVideoCard key={video.id} video={video} />
            ))}
          </div>
        </details>
      ) : null}

      {library.ungrouped.length > 0 && !focusTopic ? (
        <details className="learn-folder" open={library.folders.length === 0}>
          <summary className="learn-folder-summary">
            <Video size={18} />
            <span className="learn-folder-name">{library.folders.length > 0 ? "Other videos" : "All videos"}</span>
            <span className="learn-folder-count">{describeFolderContents(library.ungrouped.length, 0)}</span>
          </summary>
          <div className="learn-video-grid">
            {library.ungrouped.map((video) => (
              <LearnVideoCard key={video.id} video={video} />
            ))}
          </div>
        </details>
      ) : null}

      {focusTopic && onNavigate && !isLoading ? (
        <button className="gradient-button full-button learn-resume-bottom" onClick={resume} type="button">
          {resumeLabel}
        </button>
      ) : null}
    </>
  );
}

function describeFolderContents(videoCount: number, materialCount: number) {
  const parts: string[] = [];
  if (videoCount > 0) parts.push(`${videoCount} video${videoCount === 1 ? "" : "s"}`);
  if (materialCount > 0) parts.push(`${materialCount} material${materialCount === 1 ? "" : "s"}`);
  return parts.join(" · ");
}

function formatFileSize(bytes: number | null) {
  if (!bytes) return "";
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function linkHost(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function LearnResourceList({ resources }: { resources: LearnResource[] }) {
  return (
    <div className="learn-resource-section">
      <span className="kicker">Guides &amp; links</span>
      <ul className="learn-resource-list">
        {resources.map((resource) => {
          const Icon = resource.kind === "LINK" ? ExternalLink : resource.kind === "SLIDES" ? Presentation : FileText;
          const isFile = resource.kind !== "LINK";

          return (
            <li key={resource.id}>
              <a
                className="learn-resource-item"
                // Links open in a new tab and never hand the new page a reference
                // back to this one; slide decks download (browsers can't show them).
                href={resource.url}
                rel="noopener noreferrer"
                target="_blank"
                {...(resource.kind === "SLIDES" ? { download: resource.fileName ?? true } : {})}
              >
                <Icon size={18} />
                <span className="learn-resource-text">
                  <strong>{resource.title}</strong>
                  {resource.description ? <span>{resource.description}</span> : null}
                  <span className="learn-resource-meta">
                    {resource.kind === "LINK"
                      ? `Opens ${linkHost(resource.url)}`
                      : `${resource.kind === "PDF" ? "PDF" : "Slides"}${resource.fileSize ? ` · ${formatFileSize(resource.fileSize)}` : ""}${isFile && resource.kind === "SLIDES" ? " · downloads" : ""}`}
                  </span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function LearnVideoCard({ video }: { video: LearnVideo }) {
  return (
    <article className="glass-panel learn-video-card">
      <video className="learn-video-player" controls preload="metadata" src={video.videoUrl} />
      <div className="learn-video-meta">
        <span className="tag-pill">{video.topic}</span>
        {video.recommended ? <span className="learn-recommended-badge">Recommended</span> : null}
        {video.estimatedMinutes ? (
          <span className="learn-video-duration">
            <Clock size={12} /> ~{video.estimatedMinutes} min
          </span>
        ) : null}
      </div>
      <h3>{video.title}</h3>
      {video.summary ? <p className="panel-copy">{video.summary}</p> : null}
    </article>
  );
}
