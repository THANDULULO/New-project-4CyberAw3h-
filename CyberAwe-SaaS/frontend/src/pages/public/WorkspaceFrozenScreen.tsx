import { ShieldAlert } from "lucide-react";

// Shown to any signed-in, non-admin user once their workspace's grace
// period has run out — the backend only ever sends the 402 this reacts to
// for non-TENANT_ADMIN roles (see isTenantFrozen in the backend auth
// middleware), so there's no admin-vs-not branching needed here: anyone
// who reaches this screen genuinely can't do anything about it themselves.
export function WorkspaceFrozenScreen({
  message,
  onLogout
}: {
  message: string | null;
  onLogout: () => void;
}) {
  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="login-brand">
          <ShieldAlert size={28} />
          <strong>CyberAw3h</strong>
        </div>

        <span className="kicker">Workspace Paused</span>
        <h2>This workspace needs attention</h2>
        <p>
          {message ??
            "This workspace's subscription needs attention. Contact your workspace administrator to restore access."}
        </p>

        <button className="gradient-button" onClick={onLogout} type="button">
          Sign out
        </button>
      </div>
    </div>
  );
}
