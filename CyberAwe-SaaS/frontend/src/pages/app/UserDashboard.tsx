import { CheckCircle2, Clock, Gamepad2, Gauge, Target, Trophy } from "lucide-react";
import { type LoginResponse } from "../../lib/api";
import { formatCategory } from "../routeUtils";
import { MetricCard } from "../shared/MetricCard";
import { PageHeader } from "../shared/PageHeader";

export function UserDashboard({ session }: { session: LoginResponse }) {
  return (
    <>
      <PageHeader
        eyebrow={`${formatCategory(session.user.institutionCategory)} Workspace`}
        title={`Welcome back, ${session.user.displayName}`}
        description="Your personal awareness space keeps training, game progress, simulations, and risk focus separate from admin tools."
      />

      <section className="metric-grid">
        <MetricCard label="Personal Risk" value="24/100" icon={Gauge} tone="cyan" />
        <MetricCard label="Cyber Chips" value="5/5" icon={Gamepad2} tone="green" />
        <MetricCard label="XP Earned" value="1,240" icon={Trophy} tone="violet" />
        <MetricCard label="Streak" value="4 days" icon={Clock} tone="blue" />
      </section>

      <section className="content-grid">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Adaptive Focus</span>
              <h2>Recommended next actions</h2>
            </div>
            <Target size={22} />
          </div>
          <div className="task-list">
            {[
              ["Complete phishing defence refresher", "Assigned because phishing is your highest current risk topic."],
              ["Play Password Fortress stage 3", "Practice MFA and password hygiene through the game loop."],
              ["Review suspicious-link simulation feedback", "Close the loop on your last simulation attempt."]
            ].map(([title, detail]) => (
              <div className="task-row" key={title}>
                <CheckCircle2 size={20} />
                <div>
                  <strong>{title}</strong>
                  <span>{detail}</span>
                </div>
              </div>
            ))}
          </div>
        </article>

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Cyber Chips</span>
              <h2>Life system</h2>
            </div>
            <Gamepad2 size={22} />
          </div>
          <div className="chip-meter">
            <strong>5</strong>
            <span>available chips</span>
          </div>
          <p className="panel-copy">
            Failed stages consume Cyber Chips. Chips regenerate over time, keeping the game engaging
            while still supporting awareness analytics.
          </p>
        </article>
      </section>
    </>
  );
}
