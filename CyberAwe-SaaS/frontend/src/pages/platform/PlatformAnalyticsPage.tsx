import { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  Download,
  GraduationCap,
  Inbox,
  MessageSquare,
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  UsersRound
} from "lucide-react";
import {
  type FeedbackTicket,
  type PlatformAuditEvent,
  type PlatformInstitution,
  getAdminFeedback,
  getPlatformAuditLog,
  getPlatformInstitutions,
  getPlatformModules,
  updateFeedbackStatus
} from "../../lib/api";
import { MetricCard } from "../shared/MetricCard";
import { PageHeader } from "../shared/PageHeader";

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-ZA", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function outcomeClass(outcome: string) {
  if (outcome === "SUCCESS") return "status-active";
  if (outcome === "FAILURE") return "status-pilot";
  return "status-warning";
}

export function PlatformAnalyticsPage({ token }: { token: string }) {
  const [institutions, setInstitutions] = useState<PlatformInstitution[]>([]);
  const [auditSummary, setAuditSummary] = useState<{
    institutions: number;
    users: number;
    auditEvents: number;
  } | null>(null);
  const [recentEvents, setRecentEvents] = useState<PlatformAuditEvent[]>([]);
  const [platformModuleCount, setPlatformModuleCount] = useState(0);
  const [allFeedback, setAllFeedback] = useState<FeedbackTicket[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<FeedbackTicket | null>(null);
  const [updatingTicket, setUpdatingTicket] = useState(false);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [institutionsResult, auditResult, modulesResult, feedbackResult] = await Promise.all([
          getPlatformInstitutions(token),
          getPlatformAuditLog(token),
          getPlatformModules(token),
          getAdminFeedback(token)
        ]);
        setInstitutions(institutionsResult.institutions);
        setAuditSummary(auditResult.summary);
        setRecentEvents(auditResult.events.slice(0, 15));
        setPlatformModuleCount(modulesResult.modules.filter((m) => m.status === "PUBLISHED").length);
        setAllFeedback(feedbackResult.tickets);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load platform analytics.");
      } finally {
        setIsLoading(false);
      }
    }
    load();
  }, [token]);

  async function changeTicketStatus(ticketId: string, status: "OPEN" | "IN_REVIEW" | "RESOLVED" | "CLOSED") {
    setUpdatingTicket(true);
    try {
      const result = await updateFeedbackStatus(token, ticketId, status);
      setAllFeedback((prev) => prev.map((t) => (t.id === ticketId ? result.ticket : t)));
      if (selectedTicket?.id === ticketId) setSelectedTicket(result.ticket);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update this ticket's status.");
    } finally {
      setUpdatingTicket(false);
    }
  }

  const totalUsers = institutions.reduce((sum, i) => sum + i.counts.users, 0);
  const totalCampaigns = institutions.reduce((sum, i) => sum + i.counts.campaigns, 0);
  const totalModules = institutions.reduce((sum, i) => sum + i.counts.modules, 0);
  const pilotCount = institutions.filter((i) => i.isPilot).length;
  const activeCount = institutions.length - pilotCount;

  const sortedByUsers = [...institutions].sort((a, b) => b.counts.users - a.counts.users);
  const sortedByCampaigns = [...institutions].sort((a, b) => b.counts.campaigns - a.counts.campaigns);

  const avgUsersPerOrg = institutions.length > 0 ? Math.round(totalUsers / institutions.length) : 0;
  const avgCampaignsPerOrg = institutions.length > 0 ? (totalCampaigns / institutions.length).toFixed(1) : "0";

  if (isLoading) {
    return (
      <div className="loading-state">
        <BarChart3 size={32} />
        <span>Loading platform analytics…</span>
      </div>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="Platform Operations"
        title="Platform analytics"
        description="Cross-tenant overview of all organizations, users, campaigns, and content adoption on the CyberAw3h platform."
      />

      {error ? <div className="notice error">{error}</div> : null}

      <section className="metric-grid">
        <MetricCard label="Organizations" value={`${institutions.length}`} icon={Building2} tone="cyan" />
        <MetricCard label="Total users" value={`${totalUsers}`} icon={UsersRound} tone="green" />
        <MetricCard label="Campaigns run" value={`${totalCampaigns}`} icon={GraduationCap} tone="blue" />
        <MetricCard label="Published modules" value={`${platformModuleCount}`} icon={BookOpen} tone="violet" />
      </section>

      <section className="metric-grid">
        <MetricCard label="Active orgs" value={`${activeCount}`} icon={CheckCircle2} tone="green" />
        <MetricCard label="Pilot orgs" value={`${pilotCount}`} icon={Activity} tone="cyan" />
        <MetricCard label="Avg users / org" value={`${avgUsersPerOrg}`} icon={TrendingUp} tone="blue" />
        <MetricCard label="Audit events" value={`${auditSummary?.auditEvents ?? 0}`} icon={ShieldCheck} tone="violet" />
      </section>

      <section className="content-grid">
        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Content adoption</span>
              <h2>ModStore engagement</h2>
            </div>
            <Download size={22} />
          </div>
          <div className="platform-analytics-stats">
            <div className="platform-stat-row">
              <span>Published platform modules</span>
              <strong>{platformModuleCount}</strong>
            </div>
            <div className="platform-stat-row">
              <span>Total workspace modules extracted</span>
              <strong>{totalModules}</strong>
            </div>
            <div className="platform-stat-row">
              <span>Avg campaigns per organization</span>
              <strong>{avgCampaignsPerOrg}</strong>
            </div>
            <div className="platform-stat-row">
              <span>Organizations with active campaigns</span>
              <strong>{institutions.filter((i) => i.counts.campaigns > 0).length}</strong>
            </div>
            <div className="platform-stat-row">
              <span>Organizations with no campaigns yet</span>
              <strong className="metric-warning">{institutions.filter((i) => i.counts.campaigns === 0).length}</strong>
            </div>
          </div>
        </article>

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Leaderboard</span>
              <h2>Most active by users</h2>
            </div>
            <TrendingUp size={22} />
          </div>
          <div className="platform-org-leaderboard">
            {sortedByUsers.slice(0, 8).map((org, index) => (
              <div className="platform-leaderboard-row" key={org.id}>
                <span className="leaderboard-rank">{index + 1}</span>
                {org.branding?.logoUrl ? (
                  <img
                    alt=""
                    className="leaderboard-org-logo"
                    src={org.branding.logoUrl}
                    onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                  />
                ) : (
                  <div
                    className="leaderboard-org-logo-placeholder"
                    style={{ backgroundColor: org.branding?.primaryColor ?? "#2563eb" }}
                  >
                    {org.name.charAt(0)}
                  </div>
                )}
                <div className="leaderboard-org-info">
                  <strong>{org.name}</strong>
                  <span>{org.institutionId}</span>
                </div>
                <div className="leaderboard-org-metrics">
                  <span><UsersRound size={13} /> {org.counts.users}</span>
                  <span><GraduationCap size={13} /> {org.counts.campaigns}</span>
                </div>
              </div>
            ))}
            {sortedByUsers.length === 0 ? (
              <p className="panel-copy">No organizations registered yet.</p>
            ) : null}
          </div>
        </article>

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Attention needed</span>
              <h2>Low engagement orgs</h2>
            </div>
            <AlertTriangle size={22} />
          </div>
          <div className="platform-org-leaderboard">
            {sortedByCampaigns
              .filter((org) => org.counts.campaigns === 0)
              .map((org) => (
                <div className="platform-leaderboard-row attention-row" key={org.id}>
                  <ShieldAlert size={16} className="attention-icon" />
                  <div className="leaderboard-org-info">
                    <strong>{org.name}</strong>
                    <span>{org.institutionId} &middot; {org.counts.users} users &middot; no campaigns</span>
                  </div>
                  <span className="status-warning compact-badge">No campaigns</span>
                </div>
              ))}
            {institutions.filter((i) => i.counts.campaigns === 0).length === 0 ? (
              <div className="empty-state compact">
                <CheckCircle2 size={20} />
                <strong>All organizations have active campaigns</strong>
              </div>
            ) : null}
          </div>
        </article>

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Campaign leaders</span>
              <h2>Most campaigns deployed</h2>
            </div>
            <TrendingDown size={22} />
          </div>
          <div className="platform-org-leaderboard">
            {sortedByCampaigns.slice(0, 8).map((org, index) => (
              <div className="platform-leaderboard-row" key={org.id}>
                <span className="leaderboard-rank">{index + 1}</span>
                <div className="leaderboard-org-info">
                  <strong>{org.name}</strong>
                  <span>{org.institutionId}</span>
                </div>
                <div className="leaderboard-org-metrics">
                  <span><GraduationCap size={13} /> {org.counts.campaigns} campaigns</span>
                  <span><BookOpen size={13} /> {org.counts.modules} modules</span>
                </div>
              </div>
            ))}
            {sortedByCampaigns.length === 0 ? (
              <p className="panel-copy">No organizations registered yet.</p>
            ) : null}
          </div>
        </article>

        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">All Organizations</span>
              <h2>Platform registry overview</h2>
            </div>
            <Building2 size={22} />
          </div>
          <div className="platform-org-table-shell">
            <table className="platform-org-table">
              <thead>
                <tr>
                  <th>Organization</th>
                  <th>Workspace ID</th>
                  <th>Users</th>
                  <th>Depts</th>
                  <th>Modules</th>
                  <th>Campaigns</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {institutions.map((org) => (
                  <tr key={org.id}>
                    <td>
                      <div className="table-org-name">
                        {org.branding?.logoUrl ? (
                          <img
                            alt=""
                            className="table-org-logo"
                            src={org.branding.logoUrl}
                            onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                          />
                        ) : null}
                        <span>{org.name}</span>
                      </div>
                    </td>
                    <td className="mono-cell">{org.institutionId}</td>
                    <td>{org.counts.users}</td>
                    <td>{org.counts.departments}</td>
                    <td>{org.counts.modules}</td>
                    <td>{org.counts.campaigns}</td>
                    <td>
                      <span className={org.isPilot ? "status-pilot compact-badge" : "status-active compact-badge"}>
                        {org.isPilot ? "Pilot" : "Active"}
                      </span>
                    </td>
                  </tr>
                ))}
                {institutions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="table-empty-cell">No organizations registered yet.</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </article>

        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">User Feedback</span>
              <h2>All-tenant submissions</h2>
            </div>
            <MessageSquare size={22} />
          </div>
          <div className="platform-feedback-summary">
            <div>
              <Inbox size={16} />
              <span>Open</span>
              <strong>{allFeedback.filter((t) => t.status === "OPEN").length}</strong>
            </div>
            <div>
              <CheckCircle2 size={16} />
              <span>Resolved</span>
              <strong>{allFeedback.filter((t) => t.status === "RESOLVED").length}</strong>
            </div>
            <div>
              <MessageSquare size={16} />
              <span>Total</span>
              <strong>{allFeedback.length}</strong>
            </div>
          </div>
          <div className="feedback-ticket-list platform-feedback-list">
            {allFeedback.length === 0 ? (
              <p className="panel-copy">No feedback submitted across any tenant yet.</p>
            ) : (
              allFeedback.slice(0, 10).map((ticket) => (
                <button
                  className={`feedback-ticket-row${selectedTicket?.id === ticket.id ? " is-selected" : ""}`}
                  key={ticket.id}
                  onClick={() => setSelectedTicket(ticket.id === selectedTicket?.id ? null : ticket)}
                  type="button"
                >
                  <div className="feedback-ticket-meta">
                    <span className="feedback-category">{ticket.category}</span>
                    <span className="feedback-org">{ticket.tenant.name}</span>
                    <span className={ticket.status === "OPEN" ? "feedback-badge feedback-badge-open" : ticket.status === "RESOLVED" ? "feedback-badge feedback-badge-resolved" : "feedback-badge feedback-badge-review"}>
                      {ticket.status}
                    </span>
                  </div>
                  <p className="feedback-subject">{ticket.subject}</p>
                  {selectedTicket?.id === ticket.id ? (
                    <div className="platform-ticket-detail" onClick={(e) => e.stopPropagation()}>
                      <p className="feedback-message-preview">{ticket.message}</p>
                      <div className="status-action-row">
                        {(["OPEN", "IN_REVIEW", "RESOLVED", "CLOSED"] as const).map((s) => (
                          <button
                            className={ticket.status === s ? "secondary-action compact-action is-current" : "secondary-action compact-action"}
                            disabled={updatingTicket || ticket.status === s}
                            key={s}
                            onClick={() => void changeTicketStatus(ticket.id, s)}
                            type="button"
                          >
                            {s === "OPEN" ? "Open" : s === "IN_REVIEW" ? "In review" : s === "RESOLVED" ? "Resolved" : "Closed"}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </button>
              ))
            )}
          </div>
        </article>

        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Platform audit</span>
              <h2>Recent activity</h2>
            </div>
            <Activity size={22} />
          </div>
          <div className="module-list">
            {recentEvents.length === 0 ? (
              <p className="panel-copy">No audit events recorded yet.</p>
            ) : (
              recentEvents.map((event) => (
                <div className="content-module-row audit-event-row" key={event.id}>
                  <div>
                    <strong>{event.action}</strong>
                    <span>{event.actorEmail ?? "System"} &middot; {event.targetType}</span>
                    {event.reason ? <p className="audit-reason">{event.reason}</p> : null}
                  </div>
                  <div className="content-module-meta">
                    <span className="mono-cell">{event.sourceIp ?? "—"}</span>
                    <span className={outcomeClass(event.outcome)}>{event.outcome}</span>
                    <span className="audit-ts">{formatDate(event.createdAt)}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </article>
      </section>
    </>
  );
}
