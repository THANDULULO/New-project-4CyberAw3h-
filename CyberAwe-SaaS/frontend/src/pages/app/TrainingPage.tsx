import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Brain,
  CalendarClock,
  CheckCircle2,
  GraduationCap,
  ListChecks,
  RefreshCw,
  Sparkles,
  Target
} from "lucide-react";
import { JourneyBar } from "../../components/JourneyBar";
import { ModuleArtwork } from "../../components/ModuleArtwork";
import {
  type AdaptiveFeed,
  type LoginResponse,
  type TrainingAssignment,
  getAdaptiveFeed,
  getMyTrainingAssignments,
} from "../../lib/api";
import { formatCategory } from "../routeUtils";
import { MetricCard } from "../shared/MetricCard";
import { PageHeader } from "../shared/PageHeader";

type TrainingFilter = "all" | "priority" | "due-soon" | "completed";

export function TrainingPage({
  session,
  token,
  onNavigate
}: {
  session: LoginResponse;
  token: string;
  onNavigate: (path: string) => void;
}) {
  const [assignments, setAssignments] = useState<TrainingAssignment[]>([]);
  const [feed, setFeed] = useState<AdaptiveFeed | null>(null);
  const [filter, setFilter] = useState<TrainingFilter>("all");
  const [notice, setNotice] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  const completedCount = useMemo(
    () => assignments.filter((assignment) => assignment.completedAt).length,
    [assignments]
  );
  const pendingAssignments = useMemo(
    () => assignments.filter((assignment) => !assignment.completedAt),
    [assignments]
  );
  const dueSoonAssignments = useMemo(
    () =>
      pendingAssignments.filter((assignment) => {
        if (!assignment.campaign.dueDate) return false;
        const dueAt = new Date(assignment.campaign.dueDate).getTime();
        const daysUntilDue = (dueAt - Date.now()) / (1000 * 60 * 60 * 24);
        return daysUntilDue <= 7;
      }),
    [pendingAssignments]
  );
  const priorityAssignment = useMemo(
    () =>
      [...pendingAssignments].sort((left, right) => {
        const leftDue = left.campaign.dueDate ? new Date(left.campaign.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        const rightDue = right.campaign.dueDate ? new Date(right.campaign.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
        return leftDue - rightDue;
      })[0],
    [pendingAssignments]
  );
  const visibleAssignments = useMemo(() => {
    if (filter === "completed") return assignments.filter((assignment) => assignment.completedAt);
    if (filter === "due-soon") return dueSoonAssignments;
    if (filter === "priority") return priorityAssignment ? [priorityAssignment] : [];
    return assignments;
  }, [assignments, dueSoonAssignments, filter, priorityAssignment]);
  const personalizedInsights = feed?.personalizedInsights ?? [];
  const priorityMicroLesson = priorityAssignment
    ? buildModuleMicroLesson({
        title: priorityAssignment.campaign.contentModule?.title ?? priorityAssignment.campaign.name,
        topic: priorityAssignment.campaign.contentModule?.topic ?? priorityAssignment.campaign.name,
        summary: priorityAssignment.campaign.contentModule?.summary ?? priorityAssignment.campaign.description,
        departmentPath: getDepartmentPathLabel(feed?.profile.department ?? session.user.department, session.user.institutionCategory)
      })
    : null;

  async function refresh() {
    setIsLoading(true);
    setNotice("");
    try {
      const [trainingResponse, feedResponse] = await Promise.all([
        getMyTrainingAssignments(token),
        getAdaptiveFeed(token)
      ]);
      setAssignments(trainingResponse.assignments);
      setFeed(feedResponse);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to load training.");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, [token]);

  return (
    <>
      <PageHeader
        eyebrow="Assigned Training"
        title="Training matched to your role and risk"
        description={`Content can be adapted for ${formatCategory(session.user.institutionCategory).toLowerCase()} users, then assigned by your workspace team.`}
      />

      <JourneyBar current="quiz" onNavigate={onNavigate} token={token} variant="compact" />

      <section className="metric-grid">
        <MetricCard label="Assigned" value={assignments.length.toString()} icon={GraduationCap} tone="cyan" />
        <MetricCard label="Completed" value={completedCount.toString()} icon={CheckCircle2} tone="green" />
        <MetricCard label="Due Soon" value={dueSoonAssignments.length.toString()} icon={CalendarClock} tone="violet" />
        <MetricCard label="Progress" value={`${assignments.length ? Math.round((completedCount / assignments.length) * 100) : 0}%`} icon={BookOpen} tone="blue" />
      </section>

      {notice ? <div className="notice">{notice}</div> : null}
      {isLoading ? <div className="notice">Loading department-specific training queue...</div> : null}
      {notice ? (
        <button className="secondary-action retry-action" type="button" onClick={() => void refresh()}>
          <RefreshCw size={16} /> Retry
        </button>
      ) : null}

      <section className="department-path-banner">
        <div>
          <span className="kicker">Your Department Queue</span>
          <h2>{getDepartmentPathLabel(feed?.profile.department ?? session.user.department, session.user.institutionCategory)}</h2>
          <p>
            {getDepartmentPathCopy(
              getDepartmentPathLabel(feed?.profile.department ?? session.user.department, session.user.institutionCategory)
            )}
          </p>
        </div>
        <div>
          <span>Assignments shown</span>
          <strong>{assignments.length}</strong>
        </div>
      </section>

      <section className="content-grid">
        <article className="glass-panel wide-panel full-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Module Brief</span>
              <h2>{priorityAssignment?.campaign.contentModule?.title ?? "No active lesson"}</h2>
            </div>
            <BookOpen size={22} />
          </div>
          {priorityAssignment ? (
            <div className="module-list">
              <div className="content-module-row has-artwork">
                <ModuleArtwork module={priorityAssignment.campaign.contentModule} size="small" />
                <div className="content-module-copy">
                  <strong>{priorityAssignment.campaign.contentModule?.topic ?? priorityAssignment.campaign.name}</strong>
                  <span>{priorityAssignment.campaign.contentModule?.difficulty ?? "Assigned"} / {formatDueLabel(priorityAssignment.campaign.dueDate)}</span>
                  <p>
                    {priorityAssignment.campaign.contentModule?.summary ??
                      priorityAssignment.campaign.description ??
                      "Read this assigned briefing, then complete the quiz to record your evidence."}
                  </p>
                </div>
                <div className="content-module-meta">
                  <span>{priorityAssignment.campaign.contentModule?.estimatedMinutes ?? 10} min</span>
                  <button
                    className="gradient-button"
                    onClick={() => onNavigate(`/app/training/${priorityAssignment.id}/quiz`)}
                    type="button"
                  >
                    Start Quiz
                  </button>
                </div>
              </div>
              <div className="timeline-list horizontal">
                <div className="timeline-item">
                  <strong>1. Read the brief</strong>
                  <span>Focus on the risky behavior and the safe action.</span>
                </div>
                <div className="timeline-item">
                  <strong>2. Apply the scenario</strong>
                  <span>Think through how this shows up in your role.</span>
                </div>
                <div className="timeline-item">
                  <strong>3. Take the quiz</strong>
                  <span>Your score feeds your personal risk evidence.</span>
                </div>
              </div>
              {priorityMicroLesson ? <ModuleMicroLesson lesson={priorityMicroLesson} /> : null}
            </div>
          ) : (
            <div className="empty-state compact">
              <CheckCircle2 size={24} />
              <strong>No active lesson</strong>
              <span>Your workspace team has not assigned another module yet.</span>
            </div>
          )}
        </article>
      </section>

      <section className="content-grid stack-section">
        <article className="glass-panel wide-panel full-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Learning Operations</span>
              <h2>Priority training queue</h2>
            </div>
            <ListChecks size={22} />
          </div>
          <div className="section-toolbar">
            {[
              { id: "all", label: "All" },
              { id: "priority", label: "Priority" },
              { id: "due-soon", label: "Due soon" },
              { id: "completed", label: "Completed" }
            ].map((item) => (
              <button
                className={filter === item.id ? "is-active" : ""}
                key={item.id}
                onClick={() => setFilter(item.id as TrainingFilter)}
                type="button"
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="module-list">
            {visibleAssignments.length === 0 ? (
              <div className="empty-state">
                <BookOpen size={24} />
                <strong>{assignments.length === 0 ? "No training assigned yet" : "No items match this view"}</strong>
                <span>
                  {assignments.length === 0
                    ? "Assigned campaigns will appear here once content is pushed to your department, role, or category."
                    : "Switch filters or complete the active queue to keep the learning plan moving."}
                </span>
              </div>
            ) : (
              visibleAssignments.map((assignment) => (
                <TrainingRow
                  assignment={assignment}
                  key={assignment.id}
                  onNavigate={onNavigate}
                />
              ))
            )}
          </div>
        </article>

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Next Best Action</span>
              <h2>{priorityAssignment?.campaign.contentModule?.topic ?? "Training clear"}</h2>
            </div>
            <Target size={22} />
          </div>
          {priorityAssignment ? (
            <div className="timeline-list">
              <div className="timeline-item">
                <strong>{priorityAssignment.campaign.contentModule?.title ?? priorityAssignment.campaign.name}</strong>
                <span>{priorityAssignment.campaign.description ?? "Assigned institution training."}</span>
              </div>
              <div className="timeline-item">
                <strong>{formatDueLabel(priorityAssignment.campaign.dueDate)}</strong>
                <span>Due date</span>
              </div>
              <button
                className="gradient-button"
                onClick={() => onNavigate(`/app/training/${priorityAssignment.id}/quiz`)}
                type="button"
              >
                Start Quiz
              </button>
            </div>
          ) : (
            <div className="empty-state compact">
              <CheckCircle2 size={24} />
              <strong>All visible training is complete</strong>
                <span>New assignments will appear here when your workspace team assigns more content.</span>
            </div>
          )}
        </article>

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Evidence</span>
              <h2>Completion snapshot</h2>
            </div>
            <CheckCircle2 size={22} />
          </div>
          <div className="risk-list">
            <div className="risk-item">
              <span>Completed</span>
              <strong>{completedCount}</strong>
            </div>
            <div className="risk-item">
              <span>Pending</span>
              <strong>{pendingAssignments.length}</strong>
            </div>
            <div className="risk-item">
              <span>Due soon</span>
              <strong>{dueSoonAssignments.length}</strong>
            </div>
          </div>
        </article>
      </section>

      <section className="content-grid stack-section">
        <article className="glass-panel wide-panel full-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Adaptive Recommendations</span>
              <h2>{feed?.learningPlan?.focusTopic ?? "Personalized learning path"}</h2>
            </div>
            <Brain size={22} />
          </div>
          <div className="timeline-list horizontal">
            {(feed?.recommendedModules ?? []).slice(0, 3).map((module) => (
              <div className="timeline-item" key={module.id}>
                <strong>{module.title}</strong>
                <span>{module.topic} / {module.difficulty}</span>
              </div>
            ))}
            {(feed?.learningPlan?.steps ?? []).map((step) => (
              <div className="timeline-item" key={step.id}>
                <strong>{step.title}</strong>
                <span>{step.mode} / {step.estimatedMinutes} min / {step.priority}</span>
              </div>
            ))}
            {!feed?.learningPlan && !feed?.recommendedModules.length ? (
              <div className="timeline-item">
                <strong>Adaptive path loading</strong>
                <span>CyberAw3h ranks your next modules from risk, quiz, game, and simulation signals.</span>
              </div>
            ) : null}
          </div>
        </article>

      </section>

      <section className="content-grid stack-section">
        <article className="glass-panel wide-panel full-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Personalized Insight Cards</span>
              <h2>Evidence-led coaching</h2>
            </div>
            <Sparkles size={22} />
          </div>
          <div className="insight-card-grid">
            {(personalizedInsights.length
              ? personalizedInsights
              : [
                  {
                    id: "training-evidence",
                    title: "Complete a learning activity",
                    detail: "Quiz attempts, briefings, simulations, and game missions will create personalized coaching signals here.",
                    signal: "awaiting_learning_events",
                    priority: "medium" as const,
                    topic: "Training Evidence",
                    actionLabel: "Start training"
                  }
                ]
            ).slice(0, 3).map((insight) => (
              <div className={`insight-card priority-${insight.priority}`} key={insight.id}>
                <span>{insight.topic}</span>
                <strong>{insight.title}</strong>
                <p>{insight.detail}</p>
                <small>{insight.actionLabel}</small>
              </div>
            ))}
          </div>
        </article>
      </section>

      <section className="content-grid stack-section">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Learning Roadmap</span>
              <h2>How your queue is organized</h2>
            </div>
            <BookOpen size={22} />
          </div>
          <div className="timeline-list horizontal">
            <div className="timeline-item">
              <strong>1. Priority</strong>
              <span>Open item with the nearest due date.</span>
            </div>
            <div className="timeline-item">
              <strong>2. Quiz evidence</strong>
              <span>Attempts feed the adaptive risk engine.</span>
            </div>
            <div className="timeline-item">
              <strong>3. Completion</strong>
              <span>Finished assignments support compliance reports.</span>
            </div>
          </div>
        </article>
      </section>
    </>
  );
}

type ModuleMicroLessonModel = {
  scenario: string;
  redFlags: string[];
  safeAction: string;
  reportEvidence: string[];
  takeaway: string;
};

function ModuleMicroLesson({ lesson }: { lesson: ModuleMicroLessonModel }) {
  return (
    <div className="micro-lesson-panel">
      <div className="micro-lesson-scenario">
        <span className="kicker">Scenario Practice</span>
        <strong>{lesson.scenario}</strong>
      </div>
      <div className="micro-lesson-grid">
        <div>
          <span>Red flags</span>
          {lesson.redFlags.map((flag) => <small key={flag}>{flag}</small>)}
        </div>
        <div>
          <span>Safe action</span>
          <strong>{lesson.safeAction}</strong>
        </div>
        <div>
          <span>What to report</span>
          {lesson.reportEvidence.map((item) => <small key={item}>{item}</small>)}
        </div>
      </div>
      <p>{lesson.takeaway}</p>
    </div>
  );
}

function buildModuleMicroLesson({
  title,
  topic,
  summary,
  departmentPath
}: {
  title: string;
  topic: string;
  summary: string | null | undefined;
  departmentPath: string;
}): ModuleMicroLessonModel {
  const normalized = `${title} ${topic} ${summary ?? ""} ${departmentPath}`.toLowerCase();

  if (normalized.includes("student") || normalized.includes("portal") || normalized.includes("bursary")) {
    return {
      scenario: "A WhatsApp message says your final results or bursary status are locked unless you verify through a new portal within 30 minutes.",
      redFlags: ["unofficial channel", "external portal", "urgent deadline", "credential request"],
      safeAction: "Open the official student portal yourself or ask student support through the approved channel.",
      reportEvidence: ["sender number", "link or QR code destination", "screenshot", "time received"],
      takeaway: "Do not trust result, bursary, or account-recovery links that arrive outside official university channels."
    };
  }

  if (normalized.includes("finance") || normalized.includes("invoice") || normalized.includes("payment")) {
    return {
      scenario: "A supplier asks Finance to change banking details before an urgent invoice run.",
      redFlags: ["new bank account", "urgency", "changed email domain", "pressure to bypass approval"],
      safeAction: "Verify the banking change with an approved supplier contact before payment is released.",
      reportEvidence: ["email headers", "invoice number", "requested bank details", "approval trail"],
      takeaway: "Payment-change requests need independent verification, even when the invoice looks familiar."
    };
  }

  if (normalized.includes("hr") || normalized.includes("cv") || normalized.includes("personal data")) {
    return {
      scenario: "An applicant sends an unusual CV attachment and asks HR to open it outside the recruitment portal.",
      redFlags: ["unexpected file type", "off-portal request", "personal data pressure", "unknown sender"],
      safeAction: "Use the recruitment system and escalate unusual attachments before opening them.",
      reportEvidence: ["file name", "sender address", "message text", "requested action"],
      takeaway: "HR workflows protect personal data only when files and requests stay inside approved systems."
    };
  }

  if (normalized.includes("ict") || normalized.includes("access") || normalized.includes("mfa")) {
    return {
      scenario: "A caller asks ICT to reset their Multi-Factor Authentication (MFA) from a phone number that is not on the support ticket.",
      redFlags: ["identity mismatch", "MFA reset", "unknown phone number", "pressure to skip ticket checks"],
      safeAction: "Verify identity through the approved support process before changing access.",
      reportEvidence: ["ticket ID", "caller details", "requested reset", "verification gaps"],
      takeaway: "Access resets are high-risk moments; identity proofing matters more than speed."
    };
  }

  if (normalized.includes("executive") || normalized.includes("social engineering")) {
    return {
      scenario: "A confidential supplier exception request claims an executive approved it and asks you not to involve ICT.",
      redFlags: ["secrecy", "authority pressure", "supplier exception", "bypassed verification"],
      safeAction: "Confirm through a second approved channel and involve the normal approval owner.",
      reportEvidence: ["request channel", "claimed approver", "supplier details", "requested exception"],
      takeaway: "High-authority pressure is a signal to slow down, not a reason to skip controls."
    };
  }

  return {
    scenario: `A request related to ${title} asks you to act quickly outside the normal process.`,
    redFlags: ["urgency", "unverified source", "policy bypass", "missing evidence"],
    safeAction: "Pause, verify through an approved channel, and report the request if it remains suspicious.",
    reportEvidence: ["sender", "link or attachment", "requested action", "time received"],
    takeaway: "The secure habit is simple: slow down, verify, and preserve evidence."
  };
}

function TrainingRow({
  assignment,
  onNavigate
}: {
  assignment: TrainingAssignment;
  onNavigate: (path: string) => void;
}) {
  const content = assignment.campaign.contentModule;
  const isComplete = Boolean(assignment.completedAt);
  const latestAttempt = assignment.quizAttempts?.[0];

  return (
    <div className="content-module-row has-artwork">
      <ModuleArtwork module={content} size="small" />
      <div className="content-module-copy">
        <strong>{content?.title ?? assignment.campaign.name}</strong>
        <span>{content?.topic ?? "Campaign"} / {formatDueLabel(assignment.campaign.dueDate)}</span>
        <p>{content?.summary ?? assignment.campaign.description ?? "Assigned CyberAw3h training campaign."}</p>
      </div>
      <div className="content-module-meta">
        <span className={isComplete ? "status-pill success" : isDueSoon(assignment.campaign.dueDate) ? "status-pill warning" : "status-pill"}>
          {isComplete ? "Complete" : isDueSoon(assignment.campaign.dueDate) ? "Due soon" : assignment.campaign.status}
        </span>
        <span>{latestAttempt ? `Last score ${latestAttempt.score}%` : "No attempt"}</span>
        <button onClick={() => onNavigate(`/app/training/${assignment.id}/quiz`)} type="button">
          {isComplete ? "Review Quiz" : "Open Lesson"}
        </button>
      </div>
    </div>
  );
}

function isDueSoon(dueDate: string | null) {
  if (!dueDate) return false;
  const daysUntilDue = (new Date(dueDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24);
  return daysUntilDue <= 7;
}

function formatDueLabel(dueDate: string | null) {
  if (!dueDate) return "No due date";
  const dueAt = new Date(dueDate);
  const daysUntilDue = Math.ceil((dueAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24));

  if (daysUntilDue < 0) return `Overdue by ${Math.abs(daysUntilDue)} day(s)`;
  if (daysUntilDue === 0) return "Due today";
  if (daysUntilDue <= 7) return `Due in ${daysUntilDue} day(s)`;

  return dueAt.toLocaleDateString();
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
  if (pathLabel.includes("ICT")) return "Expect Multi-Factor Authentication (MFA) resets, device health checks, helpdesk identity proofing, and access control practice.";
  if (pathLabel.includes("Finance")) return "Expect invoice fraud, payment-change verification, payroll lure, and supplier pressure practice.";
  if (pathLabel.includes("HR")) return "Expect CV malware, onboarding document, staff request, and personal data handling practice.";
  if (pathLabel.includes("Executive")) return "Expect authority pressure, supplier exception, confidential request, and high-value fraud practice.";
  if (pathLabel.includes("Student")) return "Expect fake portal, bursary scam, QR code phishing, and classroom account safety practice.";
  return "CyberAw3h ranks assignments by your department, role, category, and behavior evidence.";
}
