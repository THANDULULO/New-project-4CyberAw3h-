import { Gamepad2 } from "lucide-react";
import { PageHeader } from "../shared/PageHeader";

export function GameLandingPage() {
  return (
    <>
      <PageHeader
        eyebrow="CyberAw3h Game"
        title="Cyber Chips power your awareness missions"
        description="The Phaser 3 game will use Cyber Chips as lives, record stage outcomes, and feed risk scoring through gameplay behavior."
      />
      <section className="game-shell">
        <div className="game-stage-preview">
          <div className="stage-orbit">
            {["MFA", "Link", "Lock", "Report", "Data", "Scan"].map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
        </div>
        <aside className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Next Stage</span>
              <h2>Password Fortress</h2>
            </div>
            <Gamepad2 size={22} />
          </div>
          <div className="risk-list">
            <div className="risk-item">
              <span>Cyber Chips</span>
              <strong>5/5</strong>
            </div>
            <div className="risk-item">
              <span>Reward</span>
              <strong>80 XP</strong>
            </div>
            <div className="risk-item">
              <span>Topic</span>
              <strong>MFA</strong>
            </div>
          </div>
          <button className="gradient-button full-button" type="button">
            Launch Stage
          </button>
        </aside>
      </section>
    </>
  );
}
