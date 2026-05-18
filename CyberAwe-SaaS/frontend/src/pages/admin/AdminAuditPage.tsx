import { useEffect, useState } from "react";
import { Activity, Download, Fingerprint, ShieldCheck } from "lucide-react";
import { exportAuditLog, getAuditLog, type PaginationMeta, type PlatformAuditEvent } from "../../lib/api";
import { MetricCard } from "../shared/MetricCard";
import { PageHeader } from "../shared/PageHeader";

export function AdminAuditPage({ token }: { token: string }) {
  const [events, setEvents] = useState<PlatformAuditEvent[]>([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [notice, setNotice] = useState("");
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    getAuditLog(token, { page, pageSize: 50 })
      .then((response) => {
        setEvents(response.events);
        setPagination(response.pagination);
      })
      .catch((error: Error) => setNotice(error.message));
  }, [page, token]);

  async function downloadAudit() {
    setNotice("");
    setIsExporting(true);

    try {
      const file = await exportAuditLog(token);
      const blob = new Blob([file.content], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = file.fileName;
      anchor.click();
      URL.revokeObjectURL(url);
      setNotice("Audit export prepared.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to export audit events right now.");
    } finally {
      setIsExporting(false);
    }
  }

  const denied = events.filter((event) => event.outcome === "DENIED").length;
  const failed = events.filter((event) => event.outcome === "FAILURE").length;

  return (
    <>
      <PageHeader
        eyebrow="Workspace Audit"
        title="Security event trail"
        description="Review workspace-scoped access, management changes, exports, assessment submissions, and denied authorization events."
      />

      <section className="metric-grid">
        <MetricCard label="Events" value={(pagination?.total ?? events.length).toString()} icon={Activity} tone="cyan" />
        <MetricCard label="Denied" value={denied.toString()} icon={ShieldCheck} tone="violet" />
        <MetricCard label="Failed" value={failed.toString()} icon={Fingerprint} tone="blue" />
        <button
          aria-busy={isExporting}
          className="metric-card metric-button"
          disabled={isExporting}
          onClick={downloadAudit}
          type="button"
        >
          <Download size={20} />
          <span>Export</span>
          <strong>{isExporting ? "Preparing" : "CSV"}</strong>
        </button>
      </section>

      {notice ? <div className="notice">{notice}</div> : null}

      <article className="glass-panel wide-panel">
        <div className="panel-heading">
          <div>
            <span className="kicker">Immutable Events</span>
            <h2>Recent workspace activity</h2>
          </div>
          <Activity size={22} />
        </div>
        <div className="module-list">
          {events.length === 0 ? (
            <p className="panel-copy">No audit events have been recorded for this workspace yet.</p>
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
        {pagination ? (
          <div className="pagination-actions">
            <span>
              Page {pagination.page} of {pagination.totalPages} / {pagination.total} events
            </span>
            <button
              className="secondary-action"
              disabled={!pagination.hasPreviousPage}
              type="button"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              Previous
            </button>
            <button
              className="secondary-action"
              disabled={!pagination.hasNextPage}
              type="button"
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </button>
          </div>
        ) : null}
      </article>
    </>
  );
}
