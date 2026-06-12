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

type SessionFilter = "ACTIVE" | "EXPIRED" | "REVOKED" | "CURRENT" | "ALL";

export function AdminSessionsPage({ token }: { token: string }) {
  const [sessions, setSessions] = useState<TenantSessionRecord[]>([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [notice, setNotice] = useState("");
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null);
  const [filter, setFilter] = useState<SessionFilter>("ACTIVE");
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);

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
  const visibleSessions = useMemo(
    () =>
      sessions.filter((session) => {
        if (filter === "ALL") return true;
        if (filter === "CURRENT") return session.isCurrentSession;
        return session.status === filter;
      }),
    [filter, sessions]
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

        <div className="section-toolbar" aria-label="Session filters">
          {(["ACTIVE", "CURRENT", "EXPIRED", "REVOKED", "ALL"] as const).map((item) => (
            <button
              className={filter === item ? "is-active" : ""}
              key={item}
              type="button"
              onClick={() => {
                setFilter(item);
                setExpandedSessionId(null);
              }}
            >
              {item === "CURRENT" ? "Current user" : item.charAt(0) + item.slice(1).toLowerCase()}
            </button>
          ))}
        </div>

        <div className="module-list">
          {visibleSessions.length === 0 ? (
            <p className="panel-copy">No sessions match this view.</p>
          ) : (
            visibleSessions.map((session) => (
              <SessionRow
                isExpanded={expandedSessionId === session.id}
                isRevoking={revokingSessionId === session.id}
                key={session.id}
                session={session}
                onToggle={() =>
                  setExpandedSessionId((current) => (current === session.id ? null : session.id))
                }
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
  isExpanded,
  isRevoking,
  session,
  onToggle,
  onRevoke
}: {
  isExpanded: boolean;
  isRevoking: boolean;
  session: TenantSessionRecord;
  onToggle: () => void;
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
        <span>Last seen {formatSessionDate(session.lastSeenAt)}</span>
        <span>Expires {formatSessionDate(session.expiresAt)}</span>
        {session.revokedReason ? <span>{session.revokedReason.replace(/_/g, " ")}</span> : null}
        <button className="secondary-action" type="button" onClick={onToggle}>
          {isExpanded ? "Hide actions" : "Details"}
        </button>
        {isExpanded ? (
          <button
            aria-busy={isRevoking}
            className="secondary-action"
            disabled={!canRevoke}
            type="button"
            onClick={onRevoke}
          >
            {isRevoking ? "Revoking..." : "Revoke session"}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function formatSessionDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recently";

  return new Intl.DateTimeFormat("en-ZA", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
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
