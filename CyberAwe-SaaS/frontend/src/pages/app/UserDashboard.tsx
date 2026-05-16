import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock, Gamepad2, Gauge, Target, Trophy } from "lucide-react";
import {
  type AdaptiveFeed,
  type GameProfile,
  type LoginResponse,
  type TrainingAssignment,
  getAdaptiveFeed,
  getGameProfile,
  getMyTrainingAssignments
} from "../../lib/api";
import { formatCategory } from "../routeUtils";
import { MetricCard } from "../shared/MetricCard";
import { PageHeader } from "../shared/PageHeader";

export function UserDashboard({ session, token }: { session: LoginResponse; token: string }) {
  const [feed, setFeed] = useState<AdaptiveFeed | null>(null);
  const [gameProfile, setGameProfile] = useState<GameProfile | null>(null);
  const [assignments, setAssignments] = useState<TrainingAssignment[]>([]);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    Promise.all([
      getAdaptiveFeed(token),
      getGameProfile(token),
      getMyTrainingAssignments(token)
    ])
      .then(([feedResponse, gameResponse, trainingResponse]) => {
        setFeed(feedResponse);
        setGameProfile(gameResponse.profile);
        setAssignments(trainingResponse.assignments);
      })
      .catch((error: Error) => setNotice(error.message));
  }, [token]);

  const completedAssignments = useMemo(
    () => assignments.filter((assignment) => assignment.completedAt).length,
    [assignments]
  );
  const completionRate = assignments.length
    ? Math.round((completedAssignments / assignments.length) * 100)
    : 0;
  const recommendations = feed?.recommendations ?? [];

  return (
    <>
      <PageHeader
        eyebrow={`${formatCategory(session.user.institutionCategory)} Workspace`}
        title={`Welcome back, ${session.user.displayName}`}
        description="Your personal awareness space keeps training, game progress, simulations, and risk focus separate from admin tools."
      />

      <section className="metric-grid">
        <MetricCard
          label="Personal Risk"
          value={feed?.profile.overallRisk === null ? "Baseline" : `${feed?.profile.overallRisk ?? 0}/100`}
          icon={Gauge}
          tone="cyan"
        />
        <MetricCard
          label="Cyber Chips"
          value={
            feed
              ? `${feed.profile.cyberChips}/${feed.profile.maxCyberChips}`
              : `${gameProfile?.chips ?? 0}/${gameProfile?.maxChips ?? 0}`
          }
          icon={Gamepad2}
          tone="green"
        />
        <MetricCard label="XP Earned" value={`${feed?.profile.xp ?? gameProfile?.xp ?? 0}`} icon={Trophy} tone="violet" />
        <MetricCard label="Training" value={`${completionRate}%`} icon={Clock} tone="blue" />
      </section>

      {notice ? <div className="notice">{notice}</div> : null}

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
            {(recommendations.length
              ? recommendations
              : [
                  {
                    id: "baseline",
                    title: "Complete your baseline assessment",
                    reason: "CyberAw3h needs your first awareness signal before it can personalize your path."
                  }
                ]
            ).map((recommendation) => (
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
            <strong>{feed?.profile.cyberChips ?? gameProfile?.chips ?? 0}</strong>
            <span>available chips</span>
          </div>
          <p className="panel-copy">
            {gameProfile?.nextRegenerationAt
              ? `Next chip regeneration: ${new Date(gameProfile.nextRegenerationAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit"
                })}.`
              : "Cyber Chips are full. Game outcomes will feed the awareness analytics model."}
          </p>
        </article>
      </section>
    </>
  );
}
