import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronRight,
  Clock,
  Flame,
  Gamepad2,
  Gauge,
  MailWarning,
  Radar,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Target,
  Trophy,
  Volume2
} from "lucide-react";
import {
  type AdaptiveFeed,
  type GameProfile,
  type LoginResponse,
  type RemediationStatus,
  type TrainingAssignment,
  getAdaptiveFeed,
  getGameProfile,
  getMyTrainingAssignments,
  getRemediationStatus,
  recordLearnerEvent
} from "../../lib/api";
import { formatCategory } from "../routeUtils";
import { MetricCard } from "../shared/MetricCard";
import { PageHeader } from "../shared/PageHeader";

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
  const personalizedInsights = feed?.personalizedInsights ?? [];
  const learningPlan = feed?.learningPlan;
  const nextAssignment = assignments.find((a) => !a.completedAt);
  const overdueAssignments = assignments.filter(
    (a) => !a.completedAt && a.campaign.dueDate && new Date(a.campaign.dueDate) < new Date()
  );
  const topRiskTopics = feed?.profile.riskTopics?.slice(0, 4) ?? [];
  const firstName = getPersonalGreetingName(session.user.displayName);
  const audioBriefingReady = Boolean(feed?.audioBriefing);
  const streakDays = getStreakDays(gameProfile);
  const riskLevel = feed?.profile.overallRisk ?? null;
  const riskLabel = riskLevel === null ? "Baseline" : riskLevel < 30 ? "Low" : riskLevel < 60 ? "Medium" : "High";
  const riskTone = riskLevel === null ? "cyan" : riskLevel < 30 ? "green" : riskLevel < 60 ? "blue" : "red";

  function playAudioBriefing() {
    if (!feed?.audioBriefing || !("speechSynthesis" in window)) {
      setNotice("Audio briefing is not available in this browser.");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(feed.audioBriefing.transcript);
    utterance.rate = 0.95;
    window.speechSynthesis.speak(utterance);
    void recordLearnerEvent(token, {
      eventType: "AUDIO_BRIEFING_PLAYED",
      targetType: "AudioBriefing",
      targetId: feed.audioBriefing.title,
      topic: feed.learningPlan?.focusTopic ?? feed.profile.highestRisk?.topic ?? "Adaptive Briefing",
      durationSeconds: feed.audioBriefing.durationSeconds,
      metadata: { surface: "learner_dashboard" }
    }).catch(() => undefined);
  }

  return (
    <>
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

      {/* Pick up where you left off — primary CTA */}
      {!isLoading && nextAssignment ? (
        <div className="dashboard-resume-banner">
          <div className="dashboard-resume-info">
            <span className="kicker">Continue where you left off</span>
            <strong>{nextAssignment.campaign.contentModule?.title ?? "Your next training"}</strong>
            <span>
              {nextAssignment.campaign.contentModule?.topic ?? "Awareness training"}
              {nextAssignment.campaign.dueDate
                ? ` · Due ${new Date(nextAssignment.campaign.dueDate).toLocaleDateString()}`
                : ""}
              {overdueAssignments.length > 0 ? ` · ${overdueAssignments.length} overdue` : ""}
            </span>
          </div>
          <button
            className="gradient-button"
            type="button"
            onClick={() => onNavigate("/app/training")}
          >
            Resume training <ChevronRight size={16} />
          </button>
        </div>
      ) : null}

      {overdueAssignments.length > 0 && !nextAssignment ? (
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
                label={`Risk: ${riskLabel}`}
                value={riskLevel === null ? "Baseline" : `${riskLevel}/100`}
                icon={Gauge}
                tone={riskTone as "cyan" | "green" | "blue"}
              />
              <MetricCard
                label="Cyber Chips"
                value={`${feed?.profile.cyberChips ?? gameProfile?.chips ?? 0}/${feed?.profile.maxCyberChips ?? gameProfile?.maxChips ?? 0}`}
                icon={Gamepad2}
                tone="green"
              />
              <MetricCard label="XP Earned" value={`${feed?.profile.xp ?? gameProfile?.xp ?? 0}`} icon={Trophy} tone="violet" />
              <MetricCard label="Training" value={`${completionRate}%`} icon={Clock} tone="blue" />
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

      {/* Department path + streak */}
      <DepartmentPathBanner
        category={session.user.institutionCategory}
        department={feed?.profile.department ?? session.user.department}
        focusTopic={feed?.learningPlan?.focusTopic ?? feed?.profile.highestRisk?.topic ?? null}
        streakDays={streakDays}
        completionRate={completionRate}
        totalAssignments={assignments.length}
        completedCount={completedAssignments}
      />

      {/* Quick actions */}
      <section className="quick-action-row dashboard-quick-actions" aria-label="Quick actions">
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

      <section className="content-grid">
        {/* Command briefing */}
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Command Briefing</span>
              <h2>{feed?.profile.highestRisk?.topic ?? "Start your baseline"}</h2>
            </div>
            <Brain size={22} />
          </div>
          <div className="briefing-grid">
            <div>
              <span>Risk model</span>
              <strong>{feed?.profile.riskModel?.version ?? "Pending"}</strong>
              <p>{feed?.profile.riskModel?.confidence ?? "No"} confidence · {feed?.profile.riskModel?.signalCount ?? 0} signal(s)</p>
            </div>
            <div>
              <span>Next training</span>
              <strong>{nextAssignment?.campaign.contentModule?.topic ?? "Queue clear"}</strong>
              <p>{nextAssignment?.campaign.contentModule?.title ?? "No active training assignment."}</p>
            </div>
            <div>
              <span>Simulation level</span>
              <strong>{feed?.simulationPlan.difficulty ?? "Adaptive"}</strong>
              <p>{feed?.simulationPlan.reason ?? "Difficulty adapts as your signals improve."}</p>
            </div>
          </div>
        </article>

        {/* Audio briefing */}
        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Audio Briefing</span>
              <h2>{feed?.audioBriefing?.title ?? "Today's briefing"}</h2>
            </div>
            <Volume2 size={22} />
          </div>
          <p className="panel-copy">
            {feed?.audioBriefing?.transcript
              ? feed.audioBriefing.transcript.slice(0, 160) + (feed.audioBriefing.transcript.length > 160 ? "…" : "")
              : "Your adaptive briefing loads once your risk feed is active."}
          </p>
          <button
            className="gradient-button"
            disabled={!audioBriefingReady || isLoading}
            onClick={playAudioBriefing}
            type="button"
          >
            <Volume2 size={16} />
            {audioBriefingReady ? "Play Audio Briefing" : isLoading ? "Loading…" : "Briefing not ready"}
          </button>
        </article>
      </section>

      {/* Personalized insights */}
      <section className="content-grid stack-section">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Personalized Insights</span>
              <h2>What your evidence is saying</h2>
            </div>
            <Sparkles size={22} />
          </div>
          {isLoading
            ? <div className="insight-card-grid">
                {Array.from({ length: 3 }, (_, i) => (
                  <div className="insight-card skeleton-card" key={i} aria-hidden="true">
                    <span className="skeleton skeleton-line short" />
                    <span className="skeleton skeleton-line medium" />
                    <span className="skeleton skeleton-line full" style={{ marginTop: 8 }} />
                  </div>
                ))}
              </div>
            : <div className="insight-card-grid">
                {(personalizedInsights.length
                  ? personalizedInsights
                  : [{
                      id: "evidence-baseline",
                      title: "Start building your evidence trail",
                      detail: "Complete a quiz, simulation, audio briefing, or game mission so CyberAw3h can personalize your path.",
                      signal: "no_learning_events_yet",
                      priority: "high" as const,
                      topic: "Baseline Awareness",
                      actionLabel: "Start first activity"
                    }]
                ).map((insight) => (
                  <div className={`insight-card priority-${insight.priority}`} key={insight.id}>
                    <span>{insight.topic}</span>
                    <strong>{insight.title}</strong>
                    <p>{insight.detail}</p>
                    <small>{insight.actionLabel} · {formatInsightSignal(insight.signal)}</small>
                  </div>
                ))}
              </div>}
        </article>
      </section>

      {/* Recommendations + learning plan */}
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
        </article>

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Adaptive Learning Plan</span>
              <h2>{learningPlan?.focusTopic ?? "Building your path…"}</h2>
            </div>
            <Brain size={22} />
          </div>
          <div className="timeline-list">
            {(learningPlan?.steps ?? []).slice(0, 4).map((step) => (
              <div className="timeline-item" key={step.id}>
                <strong>{step.title}</strong>
                <span>{step.mode} · {step.estimatedMinutes} min · {step.priority}</span>
              </div>
            ))}
            {!learningPlan && !isLoading ? (
              <div className="timeline-item">
                <strong>Complete an activity first</strong>
                <span>Your adaptive plan populates after assessment, quiz, game, or simulation signals.</span>
              </div>
            ) : null}
          </div>
        </article>
      </section>

      {/* Risk topics + threat feed */}
      <section className="content-grid stack-section">
        <article className="glass-panel">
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
                    </div>
                  </div>
                ))}
              </div>
            : <p className="panel-copy">Risk topics appear after an assessment, quiz, game, or simulation event.</p>}
        </article>

        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Threat Pulse</span>
              <h2>Current awareness context</h2>
            </div>
            <Radar size={22} />
          </div>
          <div className="module-list">
            {(feed?.threatFeed ?? []).slice(0, 3).map((item) => (
              <div className="content-module-row" key={item.id}>
                <div>
                  <strong>{item.title}</strong>
                  <span>{item.topic}</span>
                  <p>{item.trainingNudge}</p>
                </div>
                <div className="content-module-meta">
                  <span className={`status-pill ${item.severity === "CRITICAL" || item.severity === "HIGH" ? "danger" : item.severity === "MEDIUM" ? "warning" : "success"}`}>
                    {item.severity}
                  </span>
                </div>
              </div>
            ))}
            {feed && feed.threatFeed.length === 0 ? (
              <div className="empty-state">
                <Radar size={24} />
                <strong>No threat items yet</strong>
                <span>Threat context appears once your adaptive feed receives a topic signal.</span>
              </div>
            ) : null}
            {!feed && !isLoading ? (
              <div className="empty-state">
                <Radar size={24} />
                <strong>Threat feed loading</strong>
                <span>Connect to the internet and retry if this persists.</span>
              </div>
            ) : null}
          </div>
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

function getStreakDays(profile: GameProfile | null): number {
  if (!profile?.completedSessions || profile.completedSessions === 0) return 0;
  return Math.min(profile.completedSessions, 30);
}

function DepartmentPathBanner({
  category,
  department,
  focusTopic,
  streakDays,
  completionRate,
  totalAssignments,
  completedCount
}: {
  category: string;
  department: string | null | undefined;
  focusTopic: string | null;
  streakDays: number;
  completionRate: number;
  totalAssignments: number;
  completedCount: number;
}) {
  const pathLabel = getDepartmentPathLabel(department, category);

  return (
    <section className="department-path-banner enhanced">
      <div className="path-banner-main">
        <div>
          <span className="kicker">Assigned Learning Path</span>
          <h2>{pathLabel}</h2>
          <p>{getDepartmentPathCopy(pathLabel)}</p>
        </div>
        <div className="path-banner-stats">
          <div>
            <span>Current focus</span>
            <strong>{focusTopic ?? "Baseline awareness"}</strong>
          </div>
          {totalAssignments > 0 ? (
            <div>
              <span>Progress</span>
              <strong>{completedCount}/{totalAssignments} modules</strong>
              <div className="path-progress-bar">
                <div className="path-progress-fill" style={{ width: `${completionRate}%` }} />
              </div>
            </div>
          ) : null}
          {streakDays > 0 ? (
            <div className="streak-badge">
              <Flame size={14} />
              {streakDays} session{streakDays > 1 ? "s" : ""} completed
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function getDepartmentPathLabel(department: string | null | undefined, category: string) {
  const normalized = `${department ?? ""} ${category}`.toUpperCase();
  if (normalized.includes("ICT") || normalized.includes("IT_STAFF")) return "ICT Identity Reset Path";
  if (normalized.includes("FINANCE")) return "Finance Payment Fraud Path";
  if (normalized.includes("HR") || normalized.includes("HUMAN")) return "HR Personal Data Protection Path";
  if (normalized.includes("EXECUTIVE") || normalized.includes("MANAGEMENT")) return "Executive Pressure Defense Path";
  if (normalized.includes("STUDENT")) return "Student Portal Safety Path";
  return `${department ?? formatCategory(category)} Awareness Path`;
}

function getDepartmentPathCopy(pathLabel: string) {
  if (pathLabel.includes("ICT")) return "Missions and modules cover Multi-Factor Authentication (MFA) resets, helpdesk identity checks, device health, and access control.";
  if (pathLabel.includes("Finance")) return "Your queue prioritizes invoice fraud, payment-change verification, payroll lures, and approval pressure.";
  if (pathLabel.includes("HR")) return "Your path focuses on CV malware, onboarding documents, personal data handling, and staff requests.";
  if (pathLabel.includes("Executive")) return "Your path covers authority pressure, supplier exceptions, confidential requests, and high-value fraud.";
  if (pathLabel.includes("Student")) return "Your path focuses on fake portals, bursary scams, QR code phishing attacks, and account safety.";
  return "CyberAw3h uses your department, role, and behavior evidence to choose the most relevant next activity.";
}

function formatInsightSignal(signal: string) {
  return signal
    .split("_")
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
    .join(" ");
}
