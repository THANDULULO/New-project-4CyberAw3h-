import { useEffect, useMemo, useState } from "react";
import {
  Award,
  BadgeCheck,
  CalendarClock,
  Gamepad2,
  GraduationCap,
  IdCard,
  LockKeyhole,
  ShieldCheck,
  Sparkles,
  Trophy,
  UsersRound
} from "lucide-react";
import {
  type AdaptiveFeed,
  type GameProfile,
  type LoginResponse,
  type TrainingAssignment,
  getAdaptiveFeed,
  getGameProfile,
  getMyTrainingAssignments
} from "../../lib/api";
import { formatCategory, formatRole } from "../routeUtils";
import { MetricCard } from "../shared/MetricCard";
import { PageHeader } from "../shared/PageHeader";

export function ProfilePage({ session }: { session: LoginResponse }) {
  const [feed, setFeed] = useState<AdaptiveFeed | null>(null);
  const [gameProfile, setGameProfile] = useState<GameProfile | null>(null);
  const [assignments, setAssignments] = useState<TrainingAssignment[]>([]);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    Promise.all([
      getAdaptiveFeed(session.accessToken),
      getGameProfile(session.accessToken),
      getMyTrainingAssignments(session.accessToken)
    ])
      .then(([feedResponse, gameResponse, trainingResponse]) => {
        setFeed(feedResponse);
        setGameProfile(gameResponse.profile);
        setAssignments(trainingResponse.assignments);
      })
      .catch((error: Error) => setNotice(error.message));
  }, [session.accessToken]);

  const completedAssignments = useMemo(
    () => assignments.filter((assignment) => assignment.completedAt).length,
    [assignments]
  );
  const completionRate = assignments.length
    ? Math.round((completedAssignments / assignments.length) * 100)
    : 0;
  const roleSummary = session.user.roles.map(formatRole).join(", ");
  const badges = buildBadges({
    completionRate,
    overallRisk: feed?.profile.overallRisk ?? null,
    completedSessions: gameProfile?.completedSessions ?? 0,
    reportReady: Boolean(feed?.simulationPlan)
  });

  return (
    <>
      <PageHeader
        eyebrow="Profile"
        title={session.user.displayName}
        description="Your CyberAw3h profile connects institutional identity, awareness progress, badges, and personal risk history."
      />

      {notice ? <div className="notice">{notice}</div> : null}

      <section className="metric-grid">
        <MetricCard
          label="Personal Risk"
          value={feed?.profile.overallRisk === null ? "Baseline" : `${feed?.profile.overallRisk ?? 0}/100`}
          icon={ShieldCheck}
          tone="cyan"
        />
        <MetricCard label="Training" value={`${completionRate}%`} icon={GraduationCap} tone="green" />
        <MetricCard label="XP" value={`${feed?.profile.xp ?? gameProfile?.xp ?? 0}`} icon={Trophy} tone="violet" />
        <MetricCard
          label="Cyber Chips"
          value={`${feed?.profile.cyberChips ?? gameProfile?.chips ?? 0}/${feed?.profile.maxCyberChips ?? gameProfile?.maxChips ?? 0}`}
          icon={Gamepad2}
          tone="blue"
        />
      </section>

      <section className="content-grid">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Identity and Access</span>
              <h2>{formatCategory(session.user.institutionCategory)}</h2>
            </div>
            <UsersRound size={22} />
          </div>
          <div className="profile-identity-grid">
            <div>
              <IdCard size={18} />
              <span>Email</span>
              <strong>{session.user.email}</strong>
            </div>
            <div>
              <UsersRound size={18} />
              <span>Department</span>
              <strong>{session.user.department ?? "Unassigned"}</strong>
            </div>
            <div>
              <BadgeCheck size={18} />
              <span>Role access</span>
              <strong>{roleSummary}</strong>
            </div>
            <div>
              <CalendarClock size={18} />
              <span>Session expires</span>
              <strong>{new Date(session.session.expiresAt).toLocaleString()}</strong>
            </div>
          </div>
        </article>

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Security Posture</span>
              <h2>{feed?.profile.highestRisk?.topic ?? "Baseline pending"}</h2>
            </div>
            <LockKeyhole size={22} />
          </div>
          <div className="risk-list">
            <div className="risk-item">
              <span>Risk confidence</span>
              <strong>{feed?.profile.riskModel?.confidence ?? "None"}</strong>
            </div>
            <div className="risk-item">
              <span>Signals observed</span>
              <strong>{feed?.profile.riskModel?.signalCount ?? 0}</strong>
            </div>
            <div className="risk-item">
              <span>Next simulation</span>
              <strong>{feed?.simulationPlan.difficulty ?? "Adaptive"}</strong>
            </div>
          </div>
        </article>
      </section>

      <section className="content-grid stack-section">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Progress Identity</span>
              <h2>Earned capability badges</h2>
            </div>
            <Award size={22} />
          </div>
          <div className="badge-gallery">
            {badges.map((badge) => (
              <div className={badge.earned ? "badge-tile is-earned" : "badge-tile"} key={badge.title}>
                <badge.icon size={20} />
                <strong>{badge.title}</strong>
                <span>{badge.detail}</span>
              </div>
            ))}
          </div>
        </article>

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Activity Trail</span>
              <h2>Learning movement</h2>
            </div>
            <Sparkles size={22} />
          </div>
          <div className="timeline-list">
            <div className="timeline-item">
              <strong>{completedAssignments} training item(s) completed</strong>
              <span>{assignments.length - completedAssignments} still open</span>
            </div>
            <div className="timeline-item">
              <strong>{gameProfile?.completedSessions ?? 0} game session(s) completed</strong>
              <span>{gameProfile?.nextRegenerationAt ? "Chip regeneration scheduled" : "Game energy available"}</span>
            </div>
            <div className="timeline-item">
              <strong>{feed?.profile.highestRisk?.topic ?? "No dominant risk yet"}</strong>
              <span>{feed?.profile.highestRisk ? "Top remediation topic" : "Complete a signal event to personalize"}</span>
            </div>
          </div>
        </article>
      </section>
    </>
  );
}

function buildBadges({
  completionRate,
  overallRisk,
  completedSessions,
  reportReady
}: {
  completionRate: number;
  overallRisk: number | null;
  completedSessions: number;
  reportReady: boolean;
}) {
  return [
    {
      title: "MFA Starter",
      detail: "Account enrolled in the institution awareness program.",
      icon: LockKeyhole,
      earned: true
    },
    {
      title: "Training Momentum",
      detail: "Reach 50% training completion.",
      icon: GraduationCap,
      earned: completionRate >= 50
    },
    {
      title: "Risk Reducer",
      detail: "Keep personal risk at or below 30.",
      icon: ShieldCheck,
      earned: overallRisk !== null && overallRisk <= 30
    },
    {
      title: "Game Operator",
      detail: "Complete at least one practice stage.",
      icon: Gamepad2,
      earned: completedSessions > 0
    },
    {
      title: "Phishing Watch",
      detail: "Simulation plan activated for behavior signals.",
      icon: BadgeCheck,
      earned: reportReady
    }
  ];
}
