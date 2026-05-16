import { Award, UsersRound } from "lucide-react";
import { type LoginResponse } from "../../lib/api";
import { formatCategory, formatRole } from "../routeUtils";
import { PageHeader } from "../shared/PageHeader";

export function ProfilePage({ session }: { session: LoginResponse }) {
  return (
    <>
      <PageHeader
        eyebrow="Profile"
        title={session.user.displayName}
        description="Your CyberAw3h profile connects institutional identity, awareness progress, badges, and personal risk history."
      />
      <section className="content-grid">
        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Identity</span>
              <h2>{formatCategory(session.user.institutionCategory)}</h2>
            </div>
            <UsersRound size={22} />
          </div>
          <div className="risk-list">
            <div className="risk-item">
              <span>Email</span>
              <strong>{session.user.email}</strong>
            </div>
            <div className="risk-item">
              <span>Department</span>
              <strong>{session.user.department ?? "Unassigned"}</strong>
            </div>
            <div className="risk-item">
              <span>Roles</span>
              <strong>{session.user.roles.map(formatRole).join(", ")}</strong>
            </div>
          </div>
        </article>
        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Badges</span>
              <h2>Progress awards</h2>
            </div>
            <Award size={22} />
          </div>
          <div className="badge-row">
            {["MFA Starter", "Phishing Watch", "Risk Reducer"].map((badge) => (
              <span key={badge}>{badge}</span>
            ))}
          </div>
        </article>
      </section>
    </>
  );
}
