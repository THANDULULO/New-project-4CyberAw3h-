import { useEffect, useMemo, useState } from "react";
import { Activity, Clock, LogOut, ShieldCheck } from "lucide-react";
import {
  getTenantSessions,
  revokeTenantSession,
  type PaginationMeta,
  type TenantSessionRecord
} from "../../lib/api";
import { formatRole } from "../routeUtils";
import { MetricCard } from "../shared/MetricCard";
import { PageHeader } from "../shared/PageHeader";

export function AdminSessionsPage({ token }: { token: string }) {
  const [sessions, setSessions] = useState<TenantSessionRecord[]>([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [notice, setNotice] = useState("");
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null);

  async function refresh() {
    const response = await getTenantSessions(token, { page, pageSize: 50 });
    setSessions(response.sessions);
    setPagination(response.pagination);
  }

  useEffect(() => {
    refresh().catch((error: Error) => setNotice(error.message));
  }, [page, token]);

  const counts = useMemo(
    () => ({
      active: sessions.filter((session) => session.status === "ACTIVE").length,
      expired: sessions.filter((session) => session.status === "EXPIRED").length,
      revoked: sessions.filter((session) => session.status === "REVOKED").length
    }),
    [sessions]
  );

  async function revoke(session: TenantSessionRecord) {
    setNotice("");
    setRevokingSessionId(session.id);

    try {
      await revokeTenantSession(token, session.id);
      await refresh();
      setNotice(`Session revoked for ${session.user.email}.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Session could not be revoked.");
    } finally {
      setRevokingSessionId(null);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Session Security"
        title="Signed-in devices and active sessions"
        description="Workspace managers can review account access, identify stale sessions, and revoke active sessions without touching user accounts."
      />

      <section className="metric-grid">
        <MetricCard label="Active Sessions" value={counts.active.toString()} icon={Activity} tone="cyan" />
        <MetricCard label="Expired" value={counts.expired.toString()} icon={Clock} tone="blue" />
        <MetricCard label="Revoked" value={counts.revoked.toString()} icon={LogOut} tone="violet" />
        <MetricCard label="Visible Devices" value={(pagination?.total ?? sessions.length).toString()} icon={ShieldCheck} tone="green" />
      </section>

      {notice ? <div className="notice">{notice}</div> : null}

      <article className="glass-panel wide-panel">
        <div className="panel-heading">
          <div>
            <span className="kicker">Workspace Sessions</span>
            <h2>Recent access</h2>
          </div>
          <ShieldCheck size={22} />
        </div>

        <div className="module-list">
          {sessions.length === 0 ? (
            <p className="panel-copy">No sessions have been recorded for this institution yet.</p>
          ) : (
            sessions.map((session) => (
              <SessionRow
                isRevoking={revokingSessionId === session.id}
                key={session.id}
                session={session}
                onRevoke={() => void revoke(session)}
              />
            ))
          )}
        </div>
        {pagination ? (
          <div className="pagination-actions">
            <span>
              Page {pagination.page} of {pagination.totalPages} / {pagination.total} sessions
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

function SessionRow({
  isRevoking,
  session,
  onRevoke
}: {
  isRevoking: boolean;
  session: TenantSessionRecord;
  onRevoke: () => void;
}) {
  const canRevoke = session.status === "ACTIVE" && !session.isCurrentSession && !isRevoking;

  return (
    <div className="content-module-row session-row">
      <div>
        <strong>
          {session.user.displayName}
          {session.isCurrentSession ? " (current session)" : ""}
        </strong>
        <span>{session.user.email}</span>
        <p>{summarizeUserAgent(session.userAgent)}</p>
        <p>{session.user.roles.map(formatRole).join(", ") || "No role recorded"}</p>
      </div>
      <div className="content-module-meta session-meta">
        <span className={`session-status is-${session.status.toLowerCase()}`}>{session.status}</span>
        <span>{session.sourceIp ?? "No IP captured"}</span>
        <span>Last seen {new Date(session.lastSeenAt).toLocaleString()}</span>
        <span>Expires {new Date(session.expiresAt).toLocaleString()}</span>
        {session.revokedReason ? <span>{session.revokedReason.replace(/_/g, " ")}</span> : null}
        <button
          aria-busy={isRevoking}
          className="secondary-action"
          disabled={!canRevoke}
          type="button"
          onClick={onRevoke}
        >
          {isRevoking ? "Revoking..." : "Revoke"}
        </button>
      </div>
    </div>
  );
}

function summarizeUserAgent(userAgent: string | null) {
  if (!userAgent) return "Unknown browser or device";

  const browser = userAgent.includes("Edg/")
    ? "Edge"
    : userAgent.includes("Firefox/")
      ? "Firefox"
      : userAgent.includes("Chrome/")
        ? "Chrome"
        : userAgent.includes("Safari/")
          ? "Safari"
          : "Browser";
  const os = userAgent.includes("Windows")
    ? "Windows"
    : userAgent.includes("Android")
      ? "Android"
      : userAgent.includes("iPhone") || userAgent.includes("iPad")
        ? "iOS"
        : userAgent.includes("Mac OS")
          ? "macOS"
          : "device";

  return `${browser} on ${os}`;
}
