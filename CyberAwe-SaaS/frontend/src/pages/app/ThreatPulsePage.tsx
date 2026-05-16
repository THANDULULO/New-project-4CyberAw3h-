import { useEffect, useState } from "react";
import { Radar, ShieldAlert } from "lucide-react";
import { type AdaptiveFeed, type LoginResponse, getAdaptiveFeed } from "../../lib/api";
import { PageHeader } from "../shared/PageHeader";

export function ThreatPulsePage({ session }: { session: LoginResponse }) {
  const [feed, setFeed] = useState<AdaptiveFeed | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    getAdaptiveFeed(session.accessToken)
      .then(setFeed)
      .catch((error: Error) => setNotice(error.message));
  }, [session.accessToken]);

  return (
    <>
      <PageHeader
        eyebrow="Threat Pulse"
        title="Threat context mapped to your learning path"
        description="CyberAw3h turns current threat patterns into training nudges, game practice, and simulation priorities."
      />
      {notice ? <div className="notice">{notice}</div> : null}
      <section className="content-grid">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Live Context</span>
              <h2>Training signals</h2>
            </div>
            <Radar size={22} />
          </div>
          <div className="module-list">
            {(feed?.threatFeed ?? []).map((item) => (
              <div className="content-module-row" key={item.id}>
                <div>
                  <strong>{item.title}</strong>
                  <span>{item.topic}</span>
                  <p>{item.trainingNudge}</p>
                </div>
                <div className="content-module-meta">
                  <strong>{item.severity}</strong>
                </div>
              </div>
            ))}
          </div>
        </article>

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Priority</span>
              <h2>{feed?.profile.highestRisk?.topic ?? "Baseline needed"}</h2>
            </div>
            <ShieldAlert size={22} />
          </div>
          <p className="panel-copy">
            {feed?.profile.highestRisk
              ? `Current score: ${feed.profile.highestRisk.score}/100. This topic is moved to the top of your recommendations and simulations.`
              : "Complete a baseline or behavior event to activate threat-personalized nudges."}
          </p>
        </article>
      </section>
    </>
  );
}
