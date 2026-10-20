import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  Gamepad2,
  Gauge,
  MailWarning,
  Radar,
  RefreshCw,
  ShieldAlert,
  Target,
  Trophy
} from "lucide-react";
import { CoachmarkTour, type CoachmarkStep } from "../../components/CoachmarkTour";
import { JourneyBar } from "../../components/JourneyBar";
import { ReviewTopicLink } from "../../components/ReviewTopicLink";
import {
  type AdaptiveFeed,
  type GameProfile,
  type LoginResponse,
  type RemediationStatus,
  type TrainingAssignment,
  getAdaptiveFeed,
  getGameProfile,
  getMyTrainingAssignments,
  getRemediationStatus
} from "../../lib/api";
import { formatCategory } from "../routeUtils";
import { MetricCard } from "../shared/MetricCard";
import { PageHeader } from "../shared/PageHeader";

// Written for a first-time learner who may have never used anything like
// this before — plain words over jargon, and each step says what the
// thing actually DOES for them, not just what it's called.
const DASHBOARD_TOUR_STEPS: CoachmarkStep[] = [
  {
    targetId: "dashboard-metric-risk",
    title: "Your Risk Score",
    text: "How exposed you currently are to common threats like phishing — lower is better. Everything else on this page exists to help bring this number down."
  },
  {
    targetId: "dashboard-metric-chips",
    title: "Cyber Chips",
    text: "Your \"lives\" in the training game. Each level costs one chip to play, and they slowly refill on their own over time."
  },
  {
    targetId: "dashboard-metric-xp",
    title: "XP Earned",
    text: "Your overall progress score — it goes up every time you complete training, pass a quiz, or clear a game level."
  },
  {
    targetId: "dashboard-metric-training",
    title: "Training Progress",
    text: "How much of your currently assigned training you've completed so far."
  },
  {
    targetId: "dashboard-quick-actions",
    title: "Quick Actions",
    text: "Four fast ways in: jump back into training, open the Simulation Lab, play the game, or check Threat Pulse to see what cyber attacks are trending right now."
  },
  {
    targetId: "dashboard-recommended-actions",
    title: "Recommended Next Actions",
    text: "Always your single most useful next step, picked for you based on your own results — not a generic checklist everyone sees."
  },
  {
    targetId: "dashboard-risk-topics",
    title: "Risk Topics",
    text: "The specific topics the system is currently watching you on — the ones it thinks you're weakest in right now."
  },
  {
    targetId: "sidebar-nav-app-learn",
    title: "E-Learn",
    text: "Short lessons and videos on each topic — the easiest way to actually learn something before being tested on it."
  },
  {
    targetId: "sidebar-nav-app-training",
    title: "Training",
    text: "Your assigned modules and their quizzes — this is where you prove what you've learned."
  },
  {
    targetId: "sidebar-nav-app-game",
    title: "Cyber Game",
    text: "A hands-on way to practise spotting real threats, organised into zones matched to your own risk areas."
  },
  {
    targetId: "sidebar-nav-app-simulations",
    title: "Simulations",
    text: "Realistic phishing tests sent straight to your inbox here — a safe way to see how you'd really react to the real thing."
  },
  {
    targetId: "sidebar-nav-app-faq-feedback",
    title: "Help & Feedback",
    text: "Stuck, or found something that isn't working? This is where to tell us."
  }
];

export function UserDashboard({
  session,
  token,
  onNavigate
}: {
  session: LoginResponse;
  token: string;
  onNavigate: (path: string) => void;
}) {
  const [feed, setFeed] = useState<AdaptiveFeed | null>(null);
  const [gameProfile, setGameProfile] = useState<GameProfile | null>(null);
  const [assignments, setAssignments] = useState<TrainingAssignment[]>([]);
  const [remediation, setRemediation] = useState<RemediationStatus | null>(null);
  const [notice, setNotice] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  async function refreshDashboard() {
    setIsLoading(true);
    setNotice("");
    try {
      const [feedResponse, gameResponse, trainingResponse, remResponse] = await Promise.all([
        getAdaptiveFeed(token),
        getGameProfile(token),
        getMyTrainingAssignments(token),
        getRemediationStatus(token)
      ]);
      setFeed(feedResponse);
      setGameProfile(gameResponse.profile);
      setAssignments(trainingResponse.assignments);
      setRemediation(remResponse);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to load your dashboard.");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => { void refreshDashboard(); }, [token]);

  const completedAssignments = useMemo(
    () => assignments.filter((a) => a.completedAt).length,
    [assignments]
  );
  const completionRate = assignments.length
    ? Math.round((completedAssignments / assignments.length) * 100)
    : 0;
  const recommendations = feed?.recommendations ?? [];
  const learningPlan = feed?.learningPlan;
  const nextAssignment = assignments.find((a) => !a.completedAt);
  const overdueAssignments = assignments.filter(
    (a) => !a.completedAt && a.campaign.dueDate && new Date(a.campaign.dueDate) < new Date()
  );
  const topRiskTopics = feed?.profile.riskTopics?.slice(0, 4) ?? [];
  const firstName = getPersonalGreetingName(session.user.displayName);
  const riskLevel = feed?.profile.overallRisk ?? null;
  const riskLabel = riskLevel === null ? "Baseline" : riskLevel < 30 ? "Low" : riskLevel < 60 ? "Medium" : "High";
  const riskTone = riskLevel === null ? "cyan" : riskLevel < 30 ? "green" : riskLevel < 60 ? "blue" : "red";

  return (
    <>
      <CoachmarkTour
        ariaLabel="Dashboard tour"
        ready={!isLoading}
        steps={DASHBOARD_TOUR_STEPS}
        storageKey={`cyberaw3h-dashboard-tour-seen:${session.user.id}`}
      />
      <PageHeader
        eyebrow={`${formatCategory(session.user.institutionCategory)} Workspace`}
        title={firstName ? `Welcome back, ${firstName}` : "Welcome back"}
        description="Your adaptive cybersecurity workspace — training, game, simulations, and risk profile in one place."
      />

      {/* Mandatory remediation training — highest priority alert */}
      {!isLoading && remediation?.hasPendingRemediation ? (
        <div className="remediation-alert-banner">
          <div className="remediation-alert-icon">
            <MailWarning size={22} />
          </div>
          <div className="remediation-alert-body">
            <strong>Mandatory training required</strong>
            <span>
              You clicked a simulated phishing link. Complete {remediation.pendingStagesLeft} mandatory scenario{remediation.pendingStagesLeft !== 1 ? "s" : ""} to strengthen your awareness.
            </span>
          </div>
          <button
            className="gradient-button danger"
            type="button"
            onClick={() => onNavigate("/app/simulations")}
          >
            Start training <ChevronRight size={16} />
          </button>
        </div>
      ) : null}

      {/* Guided path: baseline > quiz > game > simulation */}
      <JourneyBar onNavigate={onNavigate} refreshKey={completedAssignments} token={token} variant="full" />

      {overdueAssignments.length > 0 ? (
        <div className="notice warning">
          <ShieldAlert size={16} />
          {overdueAssignments.length} training assignment{overdueAssignments.length > 1 ? "s are" : " is"} overdue.
          <button className="link-button inline" type="button" onClick={() => onNavigate("/app/training")}>
            View training →
          </button>
        </div>
      ) : null}

      <section className="metric-grid">
        {isLoading
          ? Array.from({ length: 4 }, (_, i) => (
              <div className="metric-card skeleton-card" key={i} aria-hidden="true">
                <span className="skeleton skeleton-line short" />
                <span className="skeleton skeleton-line medium" />
              </div>
            ))
          : <>
              <MetricCard
                id="dashboard-metric-risk"
                label={`Risk: ${riskLabel}`}
                value={riskLevel === null ? "Baseline" : `${riskLevel}%`}
                icon={Gauge}
                tone={riskTone as "cyan" | "green" | "blue"}
              />
              <MetricCard
                id="dashboard-metric-chips"
                label="Cyber Chips"
                value={`${feed?.profile.cyberChips ?? gameProfile?.chips ?? 0}/${feed?.profile.maxCyberChips ?? gameProfile?.maxChips ?? 0}`}
                icon={Gamepad2}
                tone="green"
              />
              <MetricCard
                id="dashboard-metric-xp"
                label="XP Earned"
                value={`${feed?.profile.xp ?? gameProfile?.xp ?? 0}`}
                icon={Trophy}
                tone="violet"
              />
              <MetricCard
                id="dashboard-metric-training"
                label="Training"
                value={`${completionRate}%`}
                icon={Clock}
                tone="blue"
              />
            </>}
      </section>

      {notice ? (
        <div className="notice error">
          {notice}
          <button className="secondary-action compact" type="button" onClick={() => void refreshDashboard()}>
            <RefreshCw size={14} /> Retry
          </button>
        </div>
      ) : null}
      {isLoading ? <div className="notice">Loading your learning evidence and adaptive feed…</div> : null}

      {/* Quick actions */}
      <section className="quick-action-row dashboard-quick-actions" aria-label="Quick actions" id="dashboard-quick-actions">
        <button type="button" onClick={() => onNavigate("/app/training")}>
          <BookOpen size={18} />
          <span>{nextAssignment ? "Continue Training" : "View Training"}</span>
        </button>
        <button type="button" onClick={() => onNavigate("/app/simulations")}>
          <MailWarning size={18} />
          <span>Simulation Lab</span>
        </button>
        <button type="button" onClick={() => onNavigate("/app/game")}>
          <Gamepad2 size={18} />
          <span>Play Game</span>
        </button>
        <button type="button" onClick={() => onNavigate("/app/threat-pulse")}>
          <Radar size={18} />
          <span>Threat Pulse</span>
        </button>
      </section>

      {/* Recommendations + learning plan */}
      <section className="content-grid">
        <article className="glass-panel wide-panel" id="dashboard-recommended-actions">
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
              : [{
                  id: "baseline",
                  title: "Complete your baseline assessment",
                  reason: "CyberAw3h needs your first awareness signal before it can personalize your path.",
                  source: "assessment",
                  priority: "high",
                  topic: "Baseline"
                }]
            ).map((rec) => {
              const isBaselineNudge = rec.source === "assessment";
              return (
                <div
                  className={isBaselineNudge ? "task-row is-actionable" : "task-row"}
                  key={rec.id}
                  onClick={isBaselineNudge ? () => onNavigate("/app/baseline") : undefined}
                  onKeyDown={
                    isBaselineNudge
                      ? (event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            onNavigate("/app/baseline");
                          }
                        }
                      : undefined
                  }
                  role={isBaselineNudge ? "button" : undefined}
                  tabIndex={isBaselineNudge ? 0 : undefined}
                >
                  {rec.priority === "high" ? <ShieldAlert size={20} /> : <CheckCircle2 size={20} />}
                  <div>
                    <strong>{rec.title}</strong>
                    <span>{rec.reason}</span>
                    {"topic" in rec ? <small>{rec.topic} / {rec.source}</small> : null}
                  </div>
                </div>
              );
            })}
          </div>
          {learningPlan?.steps?.some((step) => step.mode !== "audio") ? (
            <div className="timeline-list overview-plan-list">
              <span className="kicker">Your plan{learningPlan.focusTopic ? ` · ${learningPlan.focusTopic}` : ""}</span>
              {learningPlan.steps.filter((step) => step.mode !== "audio").slice(0, 3).map((step) => (
                <div className="timeline-item" key={step.id}>
                  <strong>{step.title}</strong>
                  <span>{step.mode} · {step.estimatedMinutes} min</span>
                </div>
              ))}
            </div>
          ) : null}
        </article>

        <article className="glass-panel wide-panel full-panel" id="dashboard-risk-topics">
          <div className="panel-heading">
            <div>
              <span className="kicker">Risk Topics</span>
              <h2>What the engine is watching</h2>
            </div>
            <ShieldAlert size={22} />
          </div>
          {topRiskTopics.length > 0
            ? <div className="risk-list">
                {topRiskTopics.map((risk) => (
                  <div className="risk-item" key={risk.topic}>
                    <span>{risk.topic}</span>
                    <div className="risk-item-right">
                      <div
                        className="risk-bar"
                        style={{ width: `${Math.min(risk.score, 100)}%` }}
                        data-level={risk.score > 60 ? "high" : risk.score > 30 ? "medium" : "low"}
                      />
                      <strong>{risk.score}</strong>
                      <ReviewTopicLink label="Review" onNavigate={onNavigate} topic={risk.topic} variant="inline" />
                    </div>
                  </div>
                ))}
              </div>
            : <p className="panel-copy">Risk topics appear after an assessment, quiz, game, or simulation event.</p>}
        </article>
      </section>
    </>
  );
}

function getPersonalGreetingName(displayName: string) {
  const cleaned = displayName
    .replace(/\bUMP\b/gi, "")
    .replace(/\bStudent\b/gi, "")
    .replace(/\bDemo\b/gi, "")
    .trim();
  return cleaned.split(/\s+/).filter(Boolean)[0] ?? "";
}

