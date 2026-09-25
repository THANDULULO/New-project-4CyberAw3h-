import { useEffect, useState } from "react";
import { Clock, Sparkles, Video } from "lucide-react";
import { type LearnVideo, getLearnVideos } from "../../lib/api";
import { PageHeader } from "../shared/PageHeader";

export function LearnPage({ token }: { token: string }) {
  const [videos, setVideos] = useState<LearnVideo[]>([]);
  const [notice, setNotice] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    getLearnVideos(token)
      .then((response) => setVideos(response.videos))
      .catch((error: Error) => setNotice(error.message))
      .finally(() => setIsLoading(false));
  }, [token]);

  const recommended = videos.filter((video) => video.recommended);
  const others = videos.filter((video) => !video.recommended);

  return (
    <>
      <PageHeader
        eyebrow="Learn"
        title="Short videos on staying safe online"
        description="Quick lessons on the threats you're most likely to meet, and exactly what to do about them. Videos on your weakest topics are listed first."
      />

      {notice ? <div className="notice">{notice}</div> : null}

      {isLoading ? <p className="panel-copy">Loading videos...</p> : null}

      {!isLoading && !notice && videos.length === 0 ? (
        <div className="empty-state compact">
          <Video size={24} />
          <strong>No videos yet</strong>
          <span>New lessons are added regularly. Check back soon.</span>
        </div>
      ) : null}

      {recommended.length > 0 ? (
        <section className="learn-section">
          <div className="learn-section-heading">
            <Sparkles size={16} />
            <h2>Recommended for you</h2>
          </div>
          <p className="panel-copy">Based on your assessment results, these topics are worth watching first.</p>
          <div className="learn-video-grid">
            {recommended.map((video) => (
              <LearnVideoCard key={video.id} video={video} />
            ))}
          </div>
        </section>
      ) : null}

      {others.length > 0 ? (
        <section className="learn-section">
          <div className="learn-section-heading">
            <Video size={16} />
            <h2>{recommended.length > 0 ? "All other videos" : "All videos"}</h2>
          </div>
          <div className="learn-video-grid">
            {others.map((video) => (
              <LearnVideoCard key={video.id} video={video} />
            ))}
          </div>
        </section>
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
