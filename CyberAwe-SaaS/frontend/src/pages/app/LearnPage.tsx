import { useEffect, useState } from "react";
import { Clock, ExternalLink, FileText, FolderOpen, Presentation, Sparkles, Video } from "lucide-react";
import { type LearnLibrary, type LearnResource, type LearnVideo, getLearnLibrary } from "../../lib/api";
import { PageHeader } from "../shared/PageHeader";

export function LearnPage({ token }: { token: string }) {
  const [library, setLibrary] = useState<LearnLibrary>({ folders: [], ungrouped: [] });
  const [notice, setNotice] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    getLearnLibrary(token)
      .then(setLibrary)
      .catch((error: Error) => setNotice(error.message))
      .finally(() => setIsLoading(false));
  }, [token]);

  const isEmpty = library.folders.length === 0 && library.ungrouped.length === 0;

  return (
    <>
      <PageHeader
        eyebrow="Learn"
        title="Short lessons on staying safe online"
        description="Quick videos, guides and links on the threats you're most likely to meet, and exactly what to do about them. Topics you're weakest on are listed first."
      />

      {notice ? <div className="notice">{notice}</div> : null}

      {isLoading ? <p className="panel-copy">Loading lessons...</p> : null}

      {!isLoading && !notice && isEmpty ? (
        <div className="empty-state compact">
          <Video size={24} />
          <strong>Nothing here yet</strong>
          <span>New lessons are added regularly. Check back soon.</span>
        </div>
      ) : null}

      {library.folders.map((folder, index) => (
        // Recommended folders (and the first one, so the page never opens fully
        // collapsed) start expanded; the rest stay collapsed to keep it scannable.
        <details className="learn-folder" key={folder.id} open={folder.recommended || index === 0}>
          <summary className="learn-folder-summary">
            <FolderOpen size={18} />
            <span className="learn-folder-name">{folder.name}</span>
            <span className="learn-folder-count">{describeFolderContents(folder.videos.length, folder.resources.length)}</span>
            {folder.recommended ? (
              <span className="learn-recommended-badge">
                <Sparkles size={11} /> Recommended for you
              </span>
            ) : null}
          </summary>
          {folder.description ? <p className="panel-copy learn-folder-description">{folder.description}</p> : null}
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

      {library.ungrouped.length > 0 ? (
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
