import { useEffect, useState } from "react";
import { CheckCircle2, Clock3, Inbox, MessageSquare, XCircle } from "lucide-react";
import {
  type FeedbackTicket,
  getAdminFeedback,
  updateFeedbackStatus
} from "../../lib/api";
import { PageHeader } from "../shared/PageHeader";

const STATUS_LABELS: Record<string, string> = {
  OPEN: "Open",
  IN_REVIEW: "In review",
  RESOLVED: "Resolved",
  CLOSED: "Closed"
};

const STATUS_ORDER = ["OPEN", "IN_REVIEW", "RESOLVED", "CLOSED"] as const;

function statusBadgeClass(status: string) {
  if (status === "OPEN") return "feedback-badge feedback-badge-open";
  if (status === "IN_REVIEW") return "feedback-badge feedback-badge-review";
  if (status === "RESOLVED") return "feedback-badge feedback-badge-resolved";
  return "feedback-badge feedback-badge-closed";
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

export function AdminFeedbackPage({ token }: { token: string }) {
  const [tickets, setTickets] = useState<FeedbackTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selected, setSelected] = useState<FeedbackTicket | null>(null);
  const [updating, setUpdating] = useState(false);

  async function load(filter: string) {
    setLoading(true);
    setError("");
    try {
      const result = await getAdminFeedback(token, {
        status: filter !== "all" ? filter : undefined
      });
      setTickets(result.tickets);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load feedback.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load(statusFilter).catch(() => undefined);
  }, [token, statusFilter]);

  async function changeStatus(ticketId: string, status: "OPEN" | "IN_REVIEW" | "RESOLVED" | "CLOSED") {
    setUpdating(true);
    try {
      const result = await updateFeedbackStatus(token, ticketId, status);
      setTickets((prev) => prev.map((t) => (t.id === ticketId ? result.ticket : t)));
      if (selected?.id === ticketId) setSelected(result.ticket);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update status.");
    } finally {
      setUpdating(false);
    }
  }

  const openCount = tickets.filter((t) => t.status === "OPEN").length;
  const inReviewCount = tickets.filter((t) => t.status === "IN_REVIEW").length;
  const resolvedCount = tickets.filter((t) => t.status === "RESOLVED").length;

  return (
    <>
      <PageHeader
        eyebrow="Admin"
        title="User Feedback & Suggestions"
        description="View, triage, and resolve feedback submitted by learners in your workspace."
      />

      <section className="metric-grid">
        <article className="metric-card amber">
          <Inbox size={24} />
          <span>Open</span>
          <strong>{openCount}</strong>
        </article>
        <article className="metric-card violet">
          <Clock3 size={24} />
          <span>In review</span>
          <strong>{inReviewCount}</strong>
        </article>
        <article className="metric-card green">
          <CheckCircle2 size={24} />
          <span>Resolved</span>
          <strong>{resolvedCount}</strong>
        </article>
        <article className="metric-card blue">
          <MessageSquare size={24} />
          <span>Total</span>
          <strong>{tickets.length}</strong>
        </article>
      </section>

      {error ? <div className="notice notice-error">{error}</div> : null}

      <section className="content-grid">
        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Feedback Inbox</span>
              <h2>All submissions</h2>
            </div>
            <div className="filter-pills">
              {["all", ...STATUS_ORDER].map((s) => (
                <button
                  className={statusFilter === s ? "filter-pill is-active" : "filter-pill"}
                  key={s}
                  onClick={() => setStatusFilter(s)}
                  type="button"
                >
                  {s === "all" ? "All" : STATUS_LABELS[s]}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="empty-state compact">
              <Clock3 size={22} />
              <strong>Loading feedback...</strong>
            </div>
          ) : tickets.length === 0 ? (
            <div className="empty-state compact">
              <Inbox size={28} />
              <strong>No feedback yet</strong>
              <span>When learners submit feedback it will appear here. You can triage and resolve submissions from this page.</span>
            </div>
          ) : (
            <div className="feedback-ticket-list">
              {tickets.map((ticket) => (
                <button
                  className={`feedback-ticket-row${selected?.id === ticket.id ? " is-selected" : ""}`}
                  key={ticket.id}
                  onClick={() => setSelected(ticket.id === selected?.id ? null : ticket)}
                  type="button"
                >
                  <div className="feedback-ticket-meta">
                    <span className="feedback-category">{ticket.category}</span>
                    <span className={statusBadgeClass(ticket.status)}>
                      {STATUS_LABELS[ticket.status]}
                    </span>
                  </div>
                  <p className="feedback-subject">{ticket.subject}</p>
                  <span className="feedback-from">
                    {ticket.user?.displayName ?? ticket.user?.email ?? "Anonymous"}{" "}
                    &middot; {formatDate(ticket.createdAt)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </article>

        {selected ? (
          <article className="glass-panel">
            <div className="panel-heading">
              <div>
                <span className="kicker">{selected.category}</span>
                <h2>{selected.subject}</h2>
              </div>
              <button
                aria-label="Close"
                className="icon-button"
                onClick={() => setSelected(null)}
                type="button"
              >
                <XCircle size={20} />
              </button>
            </div>

            <div className="feedback-detail-body">
              <div className="feedback-detail-meta">
                <div>
                  <span className="field-hint">Submitted by</span>
                  <strong>{selected.user?.displayName ?? selected.user?.email ?? "Anonymous"}</strong>
                </div>
                <div>
                  <span className="field-hint">Date</span>
                  <strong>{formatDate(selected.createdAt)}</strong>
                </div>
                <div>
                  <span className="field-hint">Current status</span>
                  <span className={statusBadgeClass(selected.status)}>
                    {STATUS_LABELS[selected.status]}
                  </span>
                </div>
              </div>

              <div className="feedback-message-body">
                <span className="field-hint">Message</span>
                <p>{selected.message}</p>
              </div>

              <div>
                <span className="field-hint">Update status</span>
                <div className="status-action-row">
                  {STATUS_ORDER.map((s) => (
                    <button
                      className={
                        selected.status === s
                          ? "secondary-action compact-action is-current"
                          : "secondary-action compact-action"
                      }
                      disabled={updating || selected.status === s}
                      key={s}
                      onClick={() => changeStatus(selected.id, s)}
                      type="button"
                    >
                      {STATUS_LABELS[s]}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </article>
        ) : (
          <article className="glass-panel feedback-select-hint">
            <div className="empty-state">
              <MessageSquare size={32} />
              <strong>Select a ticket</strong>
              <span>Click any row to view the full message and update its status.</span>
            </div>
          </article>
        )}
      </section>
    </>
  );
}
