import { useEffect, useMemo, useRef, useState } from "react";
import { type GameStage } from "../lib/api";
import {
  type Match3Result,
  type SequenceStep,
  getMissionConfig,
  getSequenceSteps,
  getTriageScenarios
} from "./gameTypes";
import { Match3PhaserGame } from "./Match3PhaserGame";

export function CyberGameEngine({
  stage,
  onComplete,
  powerMovesUnlocked
}: {
  stage: GameStage;
  onComplete: (result: Match3Result) => void;
  powerMovesUnlocked: boolean;
}) {
  const config = useMemo(() => getMissionConfig(stage), [stage]);

  if (config.mode === "TRIAGE") {
    return (
      <TriageMission
        onComplete={onComplete}
        powerMovesUnlocked={powerMovesUnlocked}
        stage={stage}
      />
    );
  }

  if (config.mode === "SEQUENCE") {
    return (
      <SequenceMission
        onComplete={onComplete}
        powerMovesUnlocked={powerMovesUnlocked}
        stage={stage}
      />
    );
  }

  return (
    <Match3PhaserGame
      onComplete={onComplete}
      powerMovesUnlocked={powerMovesUnlocked}
      stage={stage}
    />
  );
}

function TriageMission({
  stage,
  onComplete,
  powerMovesUnlocked
}: {
  stage: GameStage;
  onComplete: (result: Match3Result) => void;
  powerMovesUnlocked: boolean;
}) {
  const config = useMemo(() => getMissionConfig(stage), [stage]);
  const scenarios = useMemo(() => getTriageScenarios(stage), [stage]);
  const targetCorrect = Math.min(config.targetCorrect || 6, scenarios.length);
  const [index, setIndex] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [mistakes, setMistakes] = useState<Array<Record<string, unknown>>>([]);
  const [timeLeft, setTimeLeft] = useState(config.timeLimitSec);
  const [usedHint, setUsedHint] = useState(false);
  const [finished, setFinished] = useState<"PASSED" | "FAILED" | null>(null);
  const startedAt = useRef(Date.now());

  useEffect(() => {
    if (finished) return;
    const timer = window.setInterval(() => {
      setTimeLeft((current) => {
        if (current <= 1) {
          window.clearInterval(timer);
          finish("FAILED", correct, mistakes);
          return 0;
        }
        return current - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [correct, finished, mistakes]);

  const scenario = scenarios[index] ?? scenarios[scenarios.length - 1];

  function finish(outcome: "PASSED" | "FAILED", finalCorrect = correct, finalMistakes = mistakes) {
    if (finished) return;
    setFinished(outcome);

    window.setTimeout(() => {
      const timeTaken = Math.round((Date.now() - startedAt.current) / 1000);
      onComplete({
        outcome,
        clientScore: Math.max(0, finalCorrect * 180 + timeLeft * 4 - finalMistakes.length * 90),
        movesUsed: index + 1,
        timeTaken,
        boostersUsed: usedHint ? ["ANALYST_HINT"] : [],
        mistakes: finalMistakes
      });
    }, 1050);
  }

  function decide(reportAsThreat: boolean) {
    if (finished || !scenario) return;

    const isCorrect = reportAsThreat === scenario.isThreat;
    const nextCorrect = correct + (isCorrect ? 1 : 0);
    const nextMistakes = isCorrect
      ? mistakes
      : [
          ...mistakes,
          {
            type: "TRIAGE_MISS",
            scenarioId: scenario.id,
            expected: scenario.isThreat ? "REPORT" : "ALLOW",
            selected: reportAsThreat ? "REPORT" : "ALLOW"
          }
        ];
    const nextIndex = index + 1;

    setCorrect(nextCorrect);
    setMistakes(nextMistakes);

    if (nextCorrect >= targetCorrect) {
      finish("PASSED", nextCorrect, nextMistakes);
      return;
    }

    if (nextIndex >= scenarios.length) {
      finish("FAILED", nextCorrect, nextMistakes);
      return;
    }

    setIndex(nextIndex);
  }

  return (
    <div className="mini-game-surface">
      <div className="mini-game-hud">
        <div>
          <span>Correct</span>
          <strong>{correct}/{targetCorrect}</strong>
        </div>
        <div>
          <span>Inbox Item</span>
          <strong>{Math.min(index + 1, scenarios.length)}/{scenarios.length}</strong>
        </div>
        <div>
          <span>Timer</span>
          <strong>{timeLeft}s</strong>
        </div>
        <div>
          <span>Mistakes</span>
          <strong>{mistakes.length}</strong>
        </div>
      </div>

      <article className={finished ? "triage-card is-finished" : "triage-card"}>
        <span className="kicker">{stage.topic}</span>
        <h2>{scenario.subject}</h2>
        <div className="triage-sender">
          <span>From</span>
          <strong>{scenario.sender}</strong>
        </div>
        <p>{usedHint || !powerMovesUnlocked ? scenario.clue : "Use your judgement or spend one hint to reveal the strongest clue."}</p>
        <div className="triage-actions">
          <button disabled={Boolean(finished)} onClick={() => decide(true)} type="button">
            Report
          </button>
          <button disabled={Boolean(finished)} onClick={() => decide(false)} type="button">
            Allow
          </button>
          <button
            disabled={!powerMovesUnlocked || usedHint || Boolean(finished)}
            onClick={() => setUsedHint(true)}
            type="button"
          >
            Analyst Hint
          </button>
        </div>
      </article>

      {finished ? <MissionFinale outcome={finished} /> : null}
    </div>
  );
}

function SequenceMission({
  stage,
  onComplete,
  powerMovesUnlocked
}: {
  stage: GameStage;
  onComplete: (result: Match3Result) => void;
  powerMovesUnlocked: boolean;
}) {
  const steps = useMemo(() => getSequenceSteps(stage), [stage]);
  const shuffledSteps = useMemo(() => shuffle(steps), [steps]);
  const [selected, setSelected] = useState<SequenceStep[]>([]);
  const [mistakes, setMistakes] = useState<Array<Record<string, unknown>>>([]);
  const [usedHint, setUsedHint] = useState(false);
  const [finished, setFinished] = useState<"PASSED" | "FAILED" | null>(null);
  const startedAt = useRef(Date.now());
  const expected = steps[selected.length];

  function finish(outcome: "PASSED" | "FAILED", finalMistakes = mistakes, selectedCount = selected.length) {
    if (finished) return;
    setFinished(outcome);

    window.setTimeout(() => {
      const timeTaken = Math.round((Date.now() - startedAt.current) / 1000);
      onComplete({
        outcome,
        clientScore: Math.max(0, selectedCount * 240 + 420 - timeTaken * 4 - finalMistakes.length * 120),
        movesUsed: selectedCount + finalMistakes.length,
        timeTaken,
        boostersUsed: usedHint ? ["SEQUENCE_HINT"] : [],
        mistakes: finalMistakes
      });
    }, 1050);
  }

  function choose(step: SequenceStep) {
    if (finished || selected.some((item) => item.id === step.id)) return;

    if (step.id !== expected?.id) {
      const nextMistakes = [
        ...mistakes,
        {
          type: "SEQUENCE_MISORDER",
          selected: step.id,
          expected: expected?.id
        }
      ];
      setMistakes(nextMistakes);

      if (nextMistakes.length >= 3) finish("FAILED", nextMistakes);
      return;
    }

    const nextSelected = [...selected, step];
    setSelected(nextSelected);
    if (nextSelected.length === steps.length) finish("PASSED", mistakes, nextSelected.length);
  }

  return (
    <div className="mini-game-surface">
      <div className="mini-game-hud">
        <div>
          <span>Protocol</span>
          <strong>{selected.length}/{steps.length}</strong>
        </div>
        <div>
          <span>Allowed Errors</span>
          <strong>{Math.max(0, 3 - mistakes.length)}</strong>
        </div>
        <div>
          <span>Next Signal</span>
          <strong>{usedHint || !powerMovesUnlocked ? expected?.label ?? "Done" : "Hidden"}</strong>
        </div>
      </div>

      <section className="sequence-board">
        <div className="sequence-lane">
          {steps.map((step, position) => (
            <div className="sequence-slot" key={step.id}>
              <span>{position + 1}</span>
              <strong>{selected[position]?.label ?? "Awaiting step"}</strong>
            </div>
          ))}
        </div>

        <div className="sequence-card-grid">
          {shuffledSteps.map((step) => {
            const isSelected = selected.some((item) => item.id === step.id);

            return (
              <button
                className={isSelected ? "sequence-card is-selected" : "sequence-card"}
                disabled={isSelected || Boolean(finished)}
                key={step.id}
                onClick={() => choose(step)}
                type="button"
              >
                <strong>{step.label}</strong>
                <span>{step.detail}</span>
              </button>
            );
          })}
        </div>

        <button
          className="sequence-hint"
          disabled={!powerMovesUnlocked || usedHint || Boolean(finished)}
          onClick={() => setUsedHint(true)}
          type="button"
        >
          Reveal Next Step
        </button>
      </section>

      {finished ? <MissionFinale outcome={finished} /> : null}
    </div>
  );
}

function MissionFinale({ outcome }: { outcome: "PASSED" | "FAILED" }) {
  return (
    <div className={outcome === "PASSED" ? "mission-finale is-win" : "mission-finale is-loss"}>
      <strong>{outcome === "PASSED" ? "MISSION CLEARED" : "MISSION FAILED"}</strong>
      <span>{outcome === "PASSED" ? "Progress saved" : "Cyber Chip will be consumed"}</span>
      <div />
    </div>
  );
}

function shuffle<T>(items: T[]) {
  return [...items].sort(() => Math.random() - 0.5);
}
