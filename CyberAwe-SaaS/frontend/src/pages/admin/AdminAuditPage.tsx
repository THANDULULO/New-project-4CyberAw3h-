import { useEffect, useState } from "react";
import { Activity, Download, Fingerprint, ShieldCheck } from "lucide-react";
import { exportAuditLog, getAuditLog, type PlatformAuditEvent } from "../../lib/api";
import { MetricCard } from "../shared/MetricCard";
import { PageHeader } from "../shared/PageHeader";

export function AdminAuditPage({ token }: { token: string }) {
  const [events, setEvents] = useState<PlatformAuditEvent[]>([]);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    getAuditLog(token)
      .then((response) => setEvents(response.events))
      .catch((error: Error) => setNotice(error.message));
  }, [token]);

  async function downloadAudit() {
    const file = await exportAuditLog(token);
    const blob = new Blob([file.content], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = file.fileName;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const denied = events.filter((event) => event.outcome === "DENIED").length;
  const failed = events.filter((event) => event.outcome === "FAILURE").length;

  return (
    <>
      <PageHeader
        eyebrow="Tenant Audit"
        title="Security event trail"
        description="Review tenant-scoped access, administrative changes, exports, assessment submissions, and denied authorization events."
      />

      <section className="metric-grid">
        <MetricCard label="Events" value={events.length.toString()} icon={Activity} tone="cyan" />
        <MetricCard label="Denied" value={denied.toString()} icon={ShieldCheck} tone="violet" />
        <MetricCard label="Failed" value={failed.toString()} icon={Fingerprint} tone="blue" />
        <button className="metric-card metric-button" onClick={downloadAudit} type="button">
          <Download size={20} />
          <span>Export</span>
          <strong>CSV</strong>
        </button>
      </section>

      {notice ? <div className="notice">{notice}</div> : null}

      <article className="glass-panel wide-panel">
        <div className="panel-heading">
          <div>
            <span className="kicker">Immutable Events</span>
            <h2>Recent tenant activity</h2>
          </div>
          <Activity size={22} />
        </div>
        <div className="module-list">
          {events.length === 0 ? (
            <p className="panel-copy">No audit events have been recorded for this tenant yet.</p>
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
