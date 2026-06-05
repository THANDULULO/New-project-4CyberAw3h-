import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Brain,
  Clock,
  Gamepad2,
  Gauge,
  MailWarning,
  Radar,
  RefreshCw,
  Trophy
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
  const [notice, setNotice] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  async function refreshDashboard() {
    setIsLoading(true);
    setNotice("");
    try {
      const [feedResponse, gameResponse, trainingResponse] = await Promise.all([
      getAdaptiveFeed(token),
      getGameProfile(token),
      getMyTrainingAssignments(token)
      ]);
      setFeed(feedResponse);
      setGameProfile(gameResponse.profile);
      setAssignments(trainingResponse.assignments);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to load your dashboard.");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void refreshDashboard();
  }, [token]);

  const completedAssignments = useMemo(
    () => assignments.filter((assignment) => assignment.completedAt).length,
    [assignments]
  );
  const completionRate = assignments.length
    ? Math.round((completedAssignments / assignments.length) * 100)
    : 0;
  const nextAssignment = assignments.find((assignment) => !assignment.completedAt);
  const firstName = getPersonalGreetingName(session.user.displayName);

  return (
    <>
      <PageHeader
        eyebrow={`${formatCategory(session.user.institutionCategory)} Workspace`}
        title={firstName ? `Welcome back, ${firstName}` : "Welcome back"}
        description="Your personal awareness space keeps training, game progress, simulations, and risk focus separate from management tools."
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
      {isLoading ? <div className="notice">Loading your department path and learning evidence...</div> : null}
      {notice ? (
        <button className="secondary-action retry-action" type="button" onClick={() => void refreshDashboard()}>
          <RefreshCw size={16} /> Retry
        </button>
      ) : null}

      <DepartmentPathBanner
        category={session.user.institutionCategory}
        department={feed?.profile.department ?? session.user.department}
        focusTopic={feed?.learningPlan?.focusTopic ?? feed?.profile.highestRisk?.topic ?? null}
      />

      <section className="quick-action-row dashboard-quick-actions" aria-label="Workspace quick actions">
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
          <span>Practice Game</span>
        </button>
        <button type="button" onClick={() => onNavigate("/app/threat-pulse")}>
          <Radar size={18} />
          <span>Threat Pulse</span>
        </button>
      </section>

      <section className="content-grid">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Command Briefing</span>
              <h2>{feed?.profile.highestRisk?.topic ?? "Baseline signal needed"}</h2>
            </div>
            <Brain size={22} />
          </div>
          <div className="briefing-grid">
            <div>
              <span>Risk model</span>
              <strong>{feed?.profile.riskModel?.version ?? "Pending"}</strong>
              <p>{feed?.profile.riskModel?.confidence ?? "No"} confidence / {feed?.profile.riskModel?.signalCount ?? 0} signal(s)</p>
            </div>
            <div>
              <span>Next training</span>
              <strong>{nextAssignment?.campaign.contentModule?.topic ?? "Queue clear"}</strong>
              <p>{nextAssignment?.campaign.contentModule?.title ?? "Your workspace team has not assigned another module yet."}</p>
            </div>
            <div>
              <span>Simulation</span>
              <strong>{feed?.simulationPlan.difficulty ?? "Adaptive"}</strong>
              <p>{feed?.simulationPlan.reason ?? "Simulation difficulty adjusts as your behavior signals improve."}</p>
            </div>
          </div>
        </article>

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Next Action</span>
              <h2>{nextAssignment ? "Training due" : "Queue clear"}</h2>
            </div>
            <Brain size={22} />
          </div>
          <div className="timeline-list">
            <div className="timeline-item">
              <strong>{nextAssignment?.campaign.contentModule?.title ?? "No assigned training waiting"}</strong>
              <span>{nextAssignment?.campaign.contentModule?.topic ?? "Check simulations or practice game next."}</span>
            </div>
          </div>
        </article>
      </section>

      <section className="content-grid stack-section">
        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Today</span>
              <h2>Operating window</h2>
            </div>
            <Clock size={22} />
          </div>
          <div className="timeline-list">
            <div className="timeline-item">
              <strong>{feed?.gamePlan.stageTitle ?? "Practice stage"}</strong>
              <span><Gamepad2 size={14} /> {feed?.gamePlan.topic ?? "Password Security"}</span>
            </div>
            <div className="timeline-item">
              <strong>{nextAssignment ? "Training open" : "No open training"}</strong>
              <span><BookOpen size={14} /> {nextAssignment?.campaign.dueDate ? new Date(nextAssignment.campaign.dueDate).toLocaleDateString() : "No due date"}</span>
            </div>
            <div className="timeline-item">
              <strong>{feed?.simulationPlan.topic ?? "Phishing Awareness"}</strong>
              <span><MailWarning size={14} /> Simulation focus</span>
            </div>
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

function getPersonalGreetingName(displayName: string) {
  const cleaned = displayName
    .replace(/\bUMP\b/gi, "")
    .replace(/\bStudent\b/gi, "")
    .replace(/\bDemo\b/gi, "")
    .trim();

  return cleaned.split(/\s+/).filter(Boolean)[0] ?? "";
}

function DepartmentPathBanner({
  category,
  department,
  focusTopic
}: {
  category: string;
  department: string | null | undefined;
  focusTopic: string | null;
}) {
  const pathLabel = getDepartmentPathLabel(department, category);

  return (
    <section className="department-path-banner">
      <div>
        <span className="kicker">Assigned Learning Path</span>
        <h2>{pathLabel}</h2>
        <p>{getDepartmentPathCopy(pathLabel)}</p>
      </div>
      <div>
        <span>Current focus</span>
        <strong>{focusTopic ?? "Baseline awareness"}</strong>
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
  if (pathLabel.includes("ICT")) return "Missions and modules emphasize MFA resets, helpdesk proofing, device health, and access control.";
  if (pathLabel.includes("Finance")) return "Your queue prioritizes invoice fraud, payment-change verification, payroll lures, and approval pressure.";
  if (pathLabel.includes("HR")) return "Your path focuses on CV malware, onboarding documents, personal data handling, and staff requests.";
  if (pathLabel.includes("Executive")) return "Your path covers authority pressure, supplier exceptions, confidential requests, and high-value fraud.";
  if (pathLabel.includes("Student")) return "Your path focuses on fake portals, bursary scams, QR phishing, and account safety.";
  return "CyberAw3h uses your department, role, and behavior evidence to choose the most relevant next activity.";
}

