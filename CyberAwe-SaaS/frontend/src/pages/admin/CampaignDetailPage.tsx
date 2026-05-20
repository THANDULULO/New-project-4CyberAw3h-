import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  CheckCircle2,
  Download,
  FileText,
  ListChecks,
  Target,
  UsersRound
} from "lucide-react";
import {
  type CampaignAssignment,
  type CampaignDetailResponse,
  exportCampaignEvidence,
  getCampaignDetail,
  markCampaignComplete,
  sendCampaignReminders
} from "../../lib/api";
import { formatCategory } from "../routeUtils";
import { MetricCard } from "../shared/MetricCard";
import { PageHeader } from "../shared/PageHeader";

type AssignmentFilter = "all" | "pending" | "overdue" | "completed";

export function CampaignDetailPage({
  campaignId,
  token,
  onNavigate
}: {
  campaignId: string;
  token: string;
  onNavigate: (path: string) => void;
}) {
  const [data, setData] = useState<CampaignDetailResponse | null>(null);
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState<AssignmentFilter>("all");
  const [isSendingReminders, setIsSendingReminders] = useState(false);
  const [isClosingCampaign, setIsClosingCampaign] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  async function refresh() {
    const response = await getCampaignDetail(token, campaignId);
    setData(response);
  }

  useEffect(() => {
    refresh().catch((error: Error) => setNotice(error.message));
  }, [campaignId, token]);

  const visibleAssignments = useMemo(() => {
    const assignments = data?.campaign.assignments ?? [];

    if (!data || filter === "all") return assignments;
    if (filter === "completed") return assignments.filter((assignment) => assignment.completedAt);
    if (filter === "pending") return assignments.filter((assignment) => !assignment.completedAt);
    return assignments.filter(
      (assignment) =>
        !assignment.completedAt &&
        data.campaign.dueDate &&
        new Date(data.campaign.dueDate).getTime() < Date.now()
    );
  }, [data, filter]);

  async function sendReminders() {
    setIsSendingReminders(true);
    setNotice("");

    try {
      const result = await sendCampaignReminders(token, campaignId);
      await refresh();
      setNotice(`Reminder sent to ${result.remindedUsers} learner(s). ${result.notificationCount} notification(s) queued.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to send campaign reminders.");
    } finally {
      setIsSendingReminders(false);
    }
  }

  async function closeCampaign() {
    setIsClosingCampaign(true);
    setNotice("");

    try {
      await markCampaignComplete(token, campaignId);
      await refresh();
      setNotice("Campaign marked complete for reporting.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to mark this campaign complete.");
    } finally {
      setIsClosingCampaign(false);
    }
  }

  async function downloadEvidence() {
    setIsExporting(true);
    setNotice("");

    try {
      const report = await exportCampaignEvidence(token, campaignId);
      const url = window.URL.createObjectURL(report.content);
      const link = document.createElement("a");

      link.href = url;
      link.download = report.fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      setNotice(`Downloaded ${report.fileName}.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to export campaign evidence.");
    } finally {
      setIsExporting(false);
    }
  }

  if (!data) {
    return (
      <>
        <button className="secondary-action" type="button" onClick={() => onNavigate("/admin/campaigns")}>
          <ArrowLeft size={16} />
          Back to campaigns
        </button>
        <PageHeader
          eyebrow="Campaign Evidence"
          title="Loading campaign evidence"
          description="CyberAw3h is preparing assignment status, quiz evidence, department coverage, and follow-up actions."
        />
        {notice ? <div className="notice">{notice}</div> : null}
      </>
    );
  }

  const { campaign, summary } = data;

  return (
    <>
      <button className="secondary-action" type="button" onClick={() => onNavigate("/admin/campaigns")}>
        <ArrowLeft size={16} />
        Back to campaigns
      </button>

      <PageHeader
        eyebrow="Campaign Evidence"
        title={campaign.name}
        description={
          campaign.description ??
          "Track assignment completion, quiz evidence, department coverage, reminders, and audit-ready export data."
        }
      />

      <section className="metric-grid">
        <MetricCard label="Assigned" value={summary.assigned.toString()} icon={UsersRound} tone="cyan" />
        <MetricCard label="Completion" value={`${summary.completionRate}%`} icon={CheckCircle2} tone="green" />
        <MetricCard label="Overdue" value={summary.overdue.toString()} icon={AlertTriangle} tone="violet" />
        <MetricCard
          label="Avg Quiz"
          value={summary.averageQuizScore === null ? "None" : `${summary.averageQuizScore}%`}
          icon={Target}
          tone="blue"
        />
      </section>

      {notice ? <div className="notice">{notice}</div> : null}

      <section className="campaign-evidence-command">
        <div>
          <span className="kicker">Follow-Up Actions</span>
          <h2>Move the campaign from assigned to evidenced</h2>
          <p>
            {campaign.contentModule?.title ?? "No module linked"} / {campaign.status} /{" "}
            {campaign.dueDate ? new Date(campaign.dueDate).toLocaleDateString() : "No due date"}
          </p>
        </div>
        <div className="campaign-evidence-actions">
          <button
            aria-busy={isSendingReminders}
            disabled={isSendingReminders || summary.pending === 0}
            onClick={() => void sendReminders()}
            type="button"
          >
            <Bell size={16} />
            Resend Reminders
          </button>
          <button
            aria-busy={isExporting}
            disabled={isExporting}
            onClick={() => void downloadEvidence()}
            type="button"
          >
            <Download size={16} />
            Export Evidence
          </button>
          <button type="button" onClick={() => onNavigate("/admin/cybermodstore")}>
            <Target size={16} />
            Assign Remediation
          </button>
          <button
            aria-busy={isClosingCampaign}
            disabled={isClosingCampaign || campaign.status === "COMPLETED"}
            onClick={() => void closeCampaign()}
            type="button"
          >
            <CheckCircle2 size={16} />
            Mark Complete
          </button>
        </div>
      </section>

      <section className="content-grid">
        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Recommended Actions</span>
              <h2>Evidence gaps</h2>
            </div>
            <ListChecks size={22} />
          </div>
          <div className="campaign-action-list">
            {data.recommendedActions.map((action) => (
              <div key={action.id}>
                <span className={`status-pill ${action.priority === "HIGH" ? "warning" : ""}`}>
                  {action.priority}
                </span>
                <strong>{action.label}</strong>
                <p>{action.rationale}</p>
              </div>
            ))}
          </div>
        </article>

        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Department Coverage</span>
              <h2>Completion by operating unit</h2>
            </div>
            <UsersRound size={22} />
          </div>
          <div className="campaign-department-grid">
            {data.departmentBreakdown.map((department) => (
              <div key={department.departmentId ?? "unassigned"}>
                <strong>{department.department}</strong>
                <span>{department.assigned} assigned / {department.completed} completed</span>
                <i style={{ width: `${Math.max(4, department.completionRate)}%` }} />
                <small>
                  {department.completionRate}% complete /{" "}
                  {department.averageQuizScore === null ? "no quiz score" : `${department.averageQuizScore}% avg`}
                </small>
              </div>
            ))}
          </div>
        </article>
      </section>

      <section className="content-grid stack-section">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Assignments</span>
              <h2>Learner evidence ledger</h2>
            </div>
            <FileText size={22} />
          </div>
          <div className="section-toolbar">
            {[
              { id: "all", label: "All" },
              { id: "pending", label: "Pending" },
              { id: "overdue", label: "Overdue" },
              { id: "completed", label: "Completed" }
            ].map((item) => (
              <button
                className={filter === item.id ? "is-active" : ""}
                key={item.id}
                onClick={() => setFilter(item.id as AssignmentFilter)}
                type="button"
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="module-list">
            {visibleAssignments.length === 0 ? (
              <p className="panel-copy">No learner assignments match this view.</p>
            ) : (
              visibleAssignments.map((assignment) => (
                <CampaignAssignmentRow
                  assignment={assignment}
                  dueDate={campaign.dueDate}
                  key={assignment.id}
                />
              ))
            )}
          </div>
        </article>

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Weak Topics</span>
              <h2>Remediation signals</h2>
            </div>
            <Target size={22} />
          </div>
          <div className="risk-list">
            {data.weakTopics.length === 0 ? (
              <p className="panel-copy">Weak topics appear after learners submit quizzes.</p>
            ) : (
              data.weakTopics.map((topic) => (
                <div className="risk-item" key={topic.topic}>
                  <span>{topic.topic}</span>
                  <strong>{topic.count}</strong>
                </div>
              ))
            )}
          </div>
        </article>
      </section>

      <section className="content-grid stack-section">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Evidence Timeline</span>
              <h2>Recent learner movement</h2>
            </div>
            <ListChecks size={22} />
          </div>
          <div className="campaign-evidence-timeline">
            {data.evidenceTimeline.map((event) => (
              <div key={event.id}>
                <span>{event.type.replace(/_/g, " ")}</span>
                <strong>{event.title}</strong>
                <p>{event.detail}</p>
                <small>{new Date(event.occurredAt).toLocaleString()}</small>
              </div>
            ))}
          </div>
        </article>
      </section>
    </>
  );
}

function CampaignAssignmentRow({
  assignment,
  dueDate
}: {
  assignment: CampaignAssignment;
  dueDate: string | null;
}) {
  const latestAttempt = assignment.quizAttempts?.[0];
  const status = getAssignmentStatus(assignment, dueDate);

  return (
    <div className="content-module-row">
      <div>
        <strong>{assignment.user.displayName}</strong>
        <span>
          {assignment.user.email} / {assignment.user.department?.name ?? "Unassigned"} /{" "}
          {formatCategory(assignment.user.institutionCategory)}
        </span>
        <p>
          Assigned {new Date(assignment.assignedAt).toLocaleDateString()} /{" "}
          {assignment.completedAt
            ? `completed ${new Date(assignment.completedAt).toLocaleDateString()}`
            : "not completed"}
        </p>
      </div>
      <div className="content-module-meta">
        <span className={status === "OVERDUE" ? "status-pill warning" : status === "COMPLETED" ? "status-pill success" : "status-pill"}>
          {status.replace(/_/g, " ")}
        </span>
        <span>{latestAttempt ? `Latest score ${latestAttempt.score}%` : "No quiz attempt"}</span>
        <span>{assignment.quizAttempts?.length ?? 0} attempt(s)</span>
      </div>
    </div>
  );
}

function getAssignmentStatus(assignment: CampaignAssignment, dueDate: string | null) {
  if (assignment.completedAt) return "COMPLETED";
  if (dueDate && new Date(dueDate).getTime() < Date.now()) return "OVERDUE";
  if ((assignment.quizAttempts?.length ?? 0) > 0) return "IN_PROGRESS";
  return "NOT_STARTED";
}
