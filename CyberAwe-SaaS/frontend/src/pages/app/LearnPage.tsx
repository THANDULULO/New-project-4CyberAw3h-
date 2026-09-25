import { useEffect, useState } from "react";
import { Clock, FolderOpen, Sparkles, Video } from "lucide-react";
import { type LearnLibrary, type LearnVideo, getLearnVideos } from "../../lib/api";
import { PageHeader } from "../shared/PageHeader";

export function LearnPage({ token }: { token: string }) {
  const [library, setLibrary] = useState<LearnLibrary>({ folders: [], ungrouped: [] });
  const [notice, setNotice] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    getLearnVideos(token)
      .then(setLibrary)
      .catch((error: Error) => setNotice(error.message))
      .finally(() => setIsLoading(false));
  }, [token]);

  const isEmpty = library.folders.length === 0 && library.ungrouped.length === 0;

  return (
    <>
      <PageHeader
        eyebrow="Learn"
        title="Short videos on staying safe online"
        description="Quick lessons on the threats you're most likely to meet, and exactly what to do about them. Topics you're weakest on are listed first."
      />

      {notice ? <div className="notice">{notice}</div> : null}

      {isLoading ? <p className="panel-copy">Loading videos...</p> : null}

      {!isLoading && !notice && isEmpty ? (
        <div className="empty-state compact">
          <Video size={24} />
          <strong>No videos yet</strong>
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
            <span className="learn-folder-count">
              {folder.videos.length} video{folder.videos.length === 1 ? "" : "s"}
            </span>
            {folder.recommended ? (
              <span className="learn-recommended-badge">
                <Sparkles size={11} /> Recommended for you
              </span>
            ) : null}
          </summary>
          {folder.description ? <p className="panel-copy learn-folder-description">{folder.description}</p> : null}
          <div className="learn-video-grid">
            {folder.videos.map((video) => (
              <LearnVideoCard key={video.id} video={video} />
            ))}
          </div>
        </details>
      ))}

      {library.ungrouped.length > 0 ? (
        <details className="learn-folder" open={library.folders.length === 0}>
          <summary className="learn-folder-summary">
            <Video size={18} />
            <span className="learn-folder-name">{library.folders.length > 0 ? "Other videos" : "All videos"}</span>
            <span className="learn-folder-count">
              {library.ungrouped.length} video{library.ungrouped.length === 1 ? "" : "s"}
            </span>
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
