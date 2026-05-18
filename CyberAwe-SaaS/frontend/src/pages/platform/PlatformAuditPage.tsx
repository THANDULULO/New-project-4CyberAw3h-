import { useEffect, useState } from "react";
import { Activity, Building2, FileText, UsersRound } from "lucide-react";
import { type PlatformAuditEvent, getPlatformAuditLog } from "../../lib/api";
import { MetricCard } from "../shared/MetricCard";
import { PageHeader } from "../shared/PageHeader";

export function PlatformAuditPage({ token }: { token: string }) {
  const [summary, setSummary] = useState({ institutions: 0, users: 0, auditEvents: 0 });
  const [events, setEvents] = useState<PlatformAuditEvent[]>([]);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    getPlatformAuditLog(token)
      .then((response) => {
        setSummary(response.summary);
        setEvents(response.events);
      })
      .catch((error: Error) => setNotice(error.message));
  }, [token]);

  return (
    <>
      <PageHeader
        eyebrow="Operations Audit"
        title="Governance event stream"
        description="Track organization creation, settings changes, content governance, and security-relevant operations events."
      />

      <section className="metric-grid">
        <MetricCard label="Organizations" value={`${summary.institutions}`} icon={Building2} tone="cyan" />
        <MetricCard label="Users" value={`${summary.users}`} icon={UsersRound} tone="green" />
        <MetricCard label="Audit Events" value={`${summary.auditEvents}`} icon={Activity} tone="blue" />
        <MetricCard label="Retention" value="Live" icon={FileText} tone="violet" />
      </section>

      {notice ? <div className="notice">{notice}</div> : null}

      <article className="glass-panel wide-panel">
        <div className="panel-heading">
          <div>
            <span className="kicker">Events</span>
            <h2>Recent operations activity</h2>
          </div>
          <Activity size={22} />
        </div>
        <div className="module-list">
          {events.length === 0 ? (
            <p className="panel-copy">
              No audit events yet. Organization creation and settings changes will appear here.
            </p>
          ) : (
            events.map((event) => (
              <div className="content-module-row" key={event.id}>
                <div>
                  <strong>{event.action.replace(/_/g, " ")}</strong>
                  <span>
                    {event.targetType} / {event.outcome}
                  </span>
                  <p>{new Date(event.createdAt).toLocaleString()}</p>
                </div>
                <div className="content-module-meta">
                  <span>{event.actorEmail ?? event.actorUserId ?? "System"}</span>
                  <span>{event.sourceIp ?? "No IP"}</span>
                  <strong>{event.eventHash.slice(0, 12)}</strong>
                </div>
              </div>
            ))
          )}
        </div>
      </article>
    </>
  );
}
