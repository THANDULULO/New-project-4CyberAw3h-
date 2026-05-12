import { useEffect, useState } from "react";
import { CheckCircle2, Clock, Gamepad2, Gauge, Target, Trophy } from "lucide-react";
import { type AdaptiveFeed, type LoginResponse, getAdaptiveFeed } from "../../lib/api";
import { formatCategory } from "../routeUtils";
import { MetricCard } from "../shared/MetricCard";
import { PageHeader } from "../shared/PageHeader";

export function UserDashboard({ session }: { session: LoginResponse }) {
  const [feed, setFeed] = useState<AdaptiveFeed | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    getAdaptiveFeed(session.accessToken)
      .then(setFeed)
      .catch((error: Error) => setNotice(error.message));
  }, [session.accessToken]);

  const profile = feed?.profile;

  return (
    <>
      <PageHeader
        eyebrow={`${formatCategory(session.user.institutionCategory)} Workspace`}
        title={`Welcome back, ${session.user.displayName}`}
        description="Your personal awareness space keeps training, game progress, simulations, and risk focus separate from admin tools."
      />

      {notice ? <div className="notice">{notice}</div> : null}

      <section className="metric-grid">
        <MetricCard label="Personal Risk" value={profile?.overallRisk === null || profile?.overallRisk === undefined ? "N/A" : `${profile.overallRisk}/100`} icon={Gauge} tone="cyan" />
        <MetricCard label="Cyber Chips" value={profile ? `${profile.cyberChips}/${profile.maxCyberChips}` : "5/5"} icon={Gamepad2} tone="green" />
        <MetricCard label="XP Earned" value={(profile?.xp ?? 0).toLocaleString()} icon={Trophy} tone="violet" />
        <MetricCard label="Streak" value="4 days" icon={Clock} tone="blue" />
      </section>

      <section className="content-grid">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Adaptive Focus</span>
              <h2>Recommended next actions</h2>
            </div>
            <Target size={22} />
          </div>
          <div className="task-list">
            {(feed?.recommendations ?? fallbackRecommendations()).map((recommendation) => (
              <div className="task-row" key={recommendation.id}>
                <CheckCircle2 size={20} />
                <div>
                  <strong>{recommendation.title}</strong>
                  <span>{recommendation.reason}</span>
                </div>
              </div>
            ))}
          </div>
        </article>

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Cyber Chips</span>
              <h2>Life system</h2>
            </div>
            <Gamepad2 size={22} />
          </div>
          <div className="chip-meter">
            <strong>{profile?.cyberChips ?? 5}</strong>
            <span>available chips</span>
          </div>
          <p className="panel-copy">
            Next game focus: {feed?.gamePlan.topic ?? "Password Security"}. Game outcomes now update
            risk scores, Cyber Chips, and recommendations.
          </p>
        </article>
      </section>
    </>
  );
}

function fallbackRecommendations() {
  return [
    {
      id: "fallback-phishing",
      title: "Complete phishing defence refresher",
      reason: "Assigned because phishing is a common awareness risk topic."
    },
    {
      id: "fallback-game",
      title: "Play Password Fortress",
      reason: "Practice MFA and password hygiene through the game loop."
    }
  ];
}
