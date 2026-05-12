import { useEffect, useMemo, useState } from "react";
import { BookOpen, CheckCircle2, Clock, GraduationCap } from "lucide-react";
import {
  type LoginResponse,
  type TrainingAssignment,
  getMyTrainingAssignments
} from "../../lib/api";
import { formatCategory } from "../routeUtils";
import { MetricCard } from "../shared/MetricCard";
import { PageHeader } from "../shared/PageHeader";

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
  const [notice, setNotice] = useState("");

  const completedCount = useMemo(
    () => assignments.filter((assignment) => assignment.completedAt).length,
    [assignments]
  );

  async function refresh() {
    const response = await getMyTrainingAssignments(token);
    setAssignments(response.assignments);
  }

  useEffect(() => {
    refresh().catch((error: Error) => setNotice(error.message));
  }, [token]);

  return (
    <>
      <PageHeader
        eyebrow="Assigned Training"
        title="Training matched to your role and risk"
        description={`Content can be adapted for ${formatCategory(session.user.institutionCategory).toLowerCase()} users, then assigned by the institution admin.`}
      />

      <section className="metric-grid">
        <MetricCard label="Assigned" value={assignments.length.toString()} icon={GraduationCap} tone="cyan" />
        <MetricCard label="Completed" value={completedCount.toString()} icon={CheckCircle2} tone="green" />
        <MetricCard label="Pending" value={(assignments.length - completedCount).toString()} icon={Clock} tone="violet" />
        <MetricCard label="Progress" value={`${assignments.length ? Math.round((completedCount / assignments.length) * 100) : 0}%`} icon={BookOpen} tone="blue" />
      </section>

      {notice ? <div className="notice">{notice}</div> : null}

      <section className="module-grid">
        {assignments.length === 0 ? (
          <article className="glass-panel">
            <div className="panel-heading">
              <div>
                <span className="kicker">No Assignments</span>
                <h2>No training assigned yet</h2>
              </div>
              <BookOpen size={22} />
            </div>
            <p className="panel-copy">
              Assigned campaigns will appear here once an institution admin assigns content to your role,
              department, or institutional category.
            </p>
          </article>
        ) : (
          assignments.map((assignment) => (
            <TrainingCard
              assignment={assignment}
              key={assignment.id}
              onNavigate={onNavigate}
            />
          ))
        )}
      </section>
    </>
  );
}

function TrainingCard({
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
    <article className="module-card">
      {isComplete ? <CheckCircle2 size={22} /> : <BookOpen size={22} />}
      <span>{content?.topic ?? "Campaign"}</span>
      <h2>{content?.title ?? assignment.campaign.name}</h2>
      <p>{content?.summary ?? assignment.campaign.description ?? "Assigned CyberAw3h training campaign."}</p>
      <div>
        <strong>
          {isComplete
            ? "Completed"
            : latestAttempt
              ? `Last score ${latestAttempt.score}%`
              : assignment.campaign.status}
        </strong>
        <button onClick={() => onNavigate(`/app/training/${assignment.id}/quiz`)} type="button">
          {isComplete ? "Review Quiz" : "Start Quiz"}
        </button>
      </div>
      <small>
        Due: {assignment.campaign.dueDate ? new Date(assignment.campaign.dueDate).toLocaleDateString() : "No due date"}
      </small>
    </article>
  );
}
