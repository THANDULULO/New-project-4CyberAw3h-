import { useEffect, useState } from "react";
import { Gamepad2 } from "lucide-react";
import {
  type GameStageResponse,
  type LoginResponse,
  getNextGameStage,
  submitGameOutcome
} from "../../lib/api";
import { PageHeader } from "../shared/PageHeader";

export function GameLandingPage({ session }: { session: LoginResponse }) {
  const [stage, setStage] = useState<GameStageResponse | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    getNextGameStage(session.accessToken)
      .then(setStage)
      .catch((error: Error) => setNotice(error.message));
  }, [session.accessToken]);

  async function recordOutcome(outcome: "PASSED" | "FAILED") {
    if (!stage) return;

    const result = await submitGameOutcome(session.accessToken, {
      topic: stage.stage.topic,
      stageTitle: stage.stage.title,
      outcome,
      score: outcome === "PASSED" ? 850 : 320,
      stars: outcome === "PASSED" ? 3 : 1,
      mistakes: outcome === "FAILED" ? ["Missed warning signal"] : []
    });

    setNotice(
      outcome === "PASSED"
        ? `Stage passed. XP is now ${result.xp}.`
        : `Stage failed. Cyber Chips are now ${result.cyberChips}. Risk signal updated.`
    );
    setStage(await getNextGameStage(session.accessToken));
  }

  return (
    <>
      <PageHeader
        eyebrow="CyberAw3h Game"
        title="Cyber Chips power your awareness missions"
        description="The Phaser 3 game will use Cyber Chips as lives, record stage outcomes, and feed risk scoring through gameplay behavior."
      />
      {notice ? <div className="notice">{notice}</div> : null}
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
              <h2>{stage?.stage.title ?? "Password Fortress"}</h2>
            </div>
            <Gamepad2 size={22} />
          </div>
          <div className="risk-list">
            <div className="risk-item">
              <span>Cyber Chips</span>
              <strong>
                {stage ? `${stage.user.cyberChips}/${stage.user.maxCyberChips}` : "5/5"}
              </strong>
            </div>
            <div className="risk-item">
              <span>Reward</span>
              <strong>{stage?.stage.xpReward ?? 80} XP</strong>
            </div>
            <div className="risk-item">
              <span>Topic</span>
              <strong>{stage?.stage.topic ?? "MFA"}</strong>
            </div>
          </div>
          <div className="button-row stacked-actions">
            <button className="gradient-button full-button" type="button" onClick={() => recordOutcome("PASSED")}>
              Simulate Pass
            </button>
            <button className="secondary-action full-button" type="button" onClick={() => recordOutcome("FAILED")}>
              Simulate Fail
            </button>
          </div>
        </aside>
      </section>
    </>
  );
}
