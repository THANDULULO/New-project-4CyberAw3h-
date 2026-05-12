import { useEffect, useState } from "react";
import { BookOpen } from "lucide-react";
import { type AdaptiveFeed, type LoginResponse, getAdaptiveFeed } from "../../lib/api";
import { formatCategory } from "../routeUtils";
import { PageHeader } from "../shared/PageHeader";

export function TrainingPage({ session }: { session: LoginResponse }) {
  const [feed, setFeed] = useState<AdaptiveFeed | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    getAdaptiveFeed(session.accessToken)
      .then(setFeed)
      .catch((error: Error) => setNotice(error.message));
  }, [session.accessToken]);

  const modules = feed?.recommendedModules ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Assigned Training"
        title="Training matched to your role and risk"
        description={`Content can be adapted for ${formatCategory(session.user.institutionCategory).toLowerCase()} users, then assigned by the tenant admin.`}
      />
      {notice ? <div className="notice">{notice}</div> : null}
      <section className="module-grid">
        {modules.length === 0 ? (
          <article className="module-card">
            <BookOpen size={22} />
            <span>Baseline</span>
            <h2>Complete your baseline first</h2>
            <p>CyberAw3h recommends modules after it has enough risk and behavior signals.</p>
            <div>
              <strong>Recommended</strong>
              <button type="button">Open</button>
            </div>
          </article>
        ) : (
          modules.map((module) => (
          <article className="module-card" key={module.id}>
            <BookOpen size={22} />
            <span>{module.topic}</span>
            <h2>{module.title}</h2>
            <p>
              {module.estimatedMinutes ?? 10} min microlearning matched to{" "}
              {feed?.profile.highestRisk?.topic ?? "your current awareness profile"}.
            </p>
            <div>
              <strong>{module.status}</strong>
              <button type="button">Open</button>
            </div>
          </article>
          ))
        )}
      </section>
    </>
  );
}
