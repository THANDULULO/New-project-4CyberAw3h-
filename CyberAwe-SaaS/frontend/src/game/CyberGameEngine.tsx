import { useEffect, useMemo, useRef, useState } from "react";
import { Flame, Shield, Star, XCircle } from "lucide-react";
import { type GameStage } from "../lib/api";
import {
  type GameTelemetryEvent,
  type Match3Result,
  type SequenceStep,
  getMissionConfig,
  getSequenceSteps,
  getTriageScenarios,
  inferGameBehaviorArea
} from "./gameTypes";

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
    return <TriageMission onComplete={onComplete} powerMovesUnlocked={powerMovesUnlocked} stage={stage} />;
  }

  if (config.mode === "SEQUENCE") {
    return <SequenceMission onComplete={onComplete} powerMovesUnlocked={powerMovesUnlocked} stage={stage} />;
  }

  return <UnavailableMission stage={stage} />;
}

function UnavailableMission({ stage }: { stage: GameStage }) {
  return (
    <div className="mini-game-surface">
      <article className="triage-card is-finished">
        <span className="kicker">{stage.topic}</span>
        <h2>Mission unavailable</h2>
        <p>This retired mission type is no longer part of the campaign map.</p>
      </article>
    </div>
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
  const scenarios = useMemo(() => shuffle(getTriageScenarios(stage)), [stage]);
  const targetCorrect = Math.min(config.targetCorrect || 6, scenarios.length);
  const [index, setIndex] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [mistakes, setMistakes] = useState<Array<Record<string, unknown>>>([]);
  const [timeLeft, setTimeLeft] = useState(config.timeLimitSec);
  const [usedHint, setUsedHint] = useState(false);
  const [telemetryEvents, setTelemetryEvents] = useState<GameTelemetryEvent[]>([]);
  const [finished, setFinished] = useState<"PASSED" | "FAILED" | null>(null);
  const [finaleScore, setFinaleScore] = useState(0);
  const [decisionFeedback, setDecisionFeedback] = useState<"correct" | "wrong" | null>(null);
  const [combo, setCombo] = useState(0);
  const [comboDisplay, setComboDisplay] = useState<number | null>(null);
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
  const timerPercent = (timeLeft / config.timeLimitSec) * 100;
  const timerState = timeLeft <= 10 ? "danger" : timeLeft <= 30 ? "warning" : "safe";

  function finish(
    outcome: "PASSED" | "FAILED",
    finalCorrect = correct,
    finalMistakes = mistakes,
    finalTelemetry = telemetryEvents,
    currentTimeLeft = timeLeft
  ) {
    if (finished) return;
    setFinished(outcome);
    const score = Math.max(0, finalCorrect * 180 + currentTimeLeft * 4 - finalMistakes.length * 90);
    setFinaleScore(score);
    const completionEvent = telemetryEvent(
      outcome === "PASSED" ? "OBJECTIVE_COMPLETED" : "OBJECTIVE_FAILED",
      stage.topic,
      outcome === "PASSED" ? "LOW" : "MEDIUM",
      startedAt.current,
      { correct: finalCorrect, mistakes: finalMistakes.length }
    );

    window.setTimeout(() => {
      const timeTaken = Math.round((Date.now() - startedAt.current) / 1000);
      onComplete({
        outcome,
        clientScore: score,
        movesUsed: index + 1,
        timeTaken,
        boostersUsed: usedHint ? ["ANALYST_HINT"] : [],
        mistakes: finalMistakes,
        telemetryEvents: [...finalTelemetry, completionEvent]
      });
    }, 1600);
  }

  function decide(reportAsThreat: boolean) {
    if (finished || !scenario) return;

    const isCorrect = reportAsThreat === scenario.isThreat;
    setDecisionFeedback(isCorrect ? "correct" : "wrong");
    window.setTimeout(() => setDecisionFeedback(null), 650);

    const newCombo = isCorrect ? combo + 1 : 0;
    setCombo(newCombo);
    if (isCorrect && newCombo >= 2) {
      setComboDisplay(newCombo);
      window.setTimeout(() => setComboDisplay(null), 1400);
    }

    const decisionEvent = telemetryEvent(
      isCorrect ? "SECURE_CHOICE_SELECTED" : scenario.isThreat ? "WARNING_IGNORED" : "RISKY_CHOICE_SELECTED",
      stage.topic,
      isCorrect ? "LOW" : scenario.isThreat ? "HIGH" : "MEDIUM",
      startedAt.current,
      {
        scenarioId: scenario.id,
        expected: scenario.isThreat ? "REPORT" : "ALLOW",
        selected: reportAsThreat ? "REPORT" : "ALLOW"
      }
    );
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
    const nextTelemetry = [...telemetryEvents, decisionEvent];
    setTelemetryEvents(nextTelemetry);
    setCorrect(nextCorrect);
    setMistakes(nextMistakes);

    if (nextCorrect >= targetCorrect) {
      finish("PASSED", nextCorrect, nextMistakes, nextTelemetry, timeLeft);
      return;
    }

    if (nextIndex >= scenarios.length) {
      finish("FAILED", nextCorrect, nextMistakes, nextTelemetry, timeLeft);
      return;
    }

    setIndex(nextIndex);
  }

  return (
    <div className="mini-game-surface">
      {comboDisplay !== null ? (
        <div className="combo-flash" aria-live="polite">
          <Flame size={16} />
          {comboDisplay >= 5 ? `INSANE x${comboDisplay}` : comboDisplay >= 4 ? `ON FIRE x${comboDisplay}` : `COMBO x${comboDisplay}`}
        </div>
      ) : null}

      {decisionFeedback !== null ? (
        <div className={`triage-decision-flash is-${decisionFeedback}`} aria-live="assertive">
          {decisionFeedback === "correct" ? "✓ Correct" : "✗ Wrong"}
        </div>
      ) : null}

      <div className={`triage-timer-bar timer-${timerState}`}>
        <div className="triage-timer-fill" style={{ width: `${timerPercent}%` }} />
      </div>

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
          <strong className={timeLeft < 10 ? "is-urgent" : ""}>{timeLeft}s</strong>
        </div>
        <div>
          <span>Mistakes</span>
          <strong className={mistakes.length >= 2 ? "is-urgent" : ""}>{mistakes.length}</strong>
        </div>
      </div>

      <article className={`triage-card ${finished ? "is-finished" : ""} ${decisionFeedback === "correct" ? "flash-green" : decisionFeedback === "wrong" ? "flash-red" : ""}`}>
        <span className="kicker">{stage.topic}</span>
        <h2>{scenario.subject}</h2>
        <div className="triage-sender">
          <span>From</span>
          <strong>{scenario.sender}</strong>
        </div>
        <div className="triage-threat-bar">
          {scenario.isThreat
            ? <><XCircle size={14} className="threat-icon" /><span>Potential threat — assess carefully</span></>
            : <><Shield size={14} className="safe-icon" /><span>Verify before deciding</span></>
          }
        </div>
        <p>{usedHint || !powerMovesUnlocked ? scenario.clue : "Use your judgement or spend one hint to reveal the strongest clue."}</p>
        <div className="triage-actions">
          <button disabled={Boolean(finished) || decisionFeedback !== null} onClick={() => decide(true)} type="button" className="triage-btn-report">
            Report
          </button>
          <button disabled={Boolean(finished) || decisionFeedback !== null} onClick={() => decide(false)} type="button" className="triage-btn-allow">
            Allow
          </button>
          <button
            disabled={!powerMovesUnlocked || usedHint || Boolean(finished)}
            onClick={() => {
              setUsedHint(true);
              setTelemetryEvents((current) => [
                ...current,
                telemetryEvent("HINT_USED", stage.topic, "LOW", startedAt.current, { scenarioId: scenario.id })
              ]);
            }}
            type="button"
            className="triage-btn-hint"
          >
            Analyst Hint
          </button>
        </div>
      </article>

      {finished ? (
        <MissionFinale outcome={finished} clientScore={finaleScore} mistakes={mistakes.length} />
      ) : null}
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
  const [telemetryEvents, setTelemetryEvents] = useState<GameTelemetryEvent[]>([]);
  const [finished, setFinished] = useState<"PASSED" | "FAILED" | null>(null);
  const [finaleScore, setFinaleScore] = useState(0);
  const [wrongStepId, setWrongStepId] = useState<string | null>(null);
  const [lastCorrectId, setLastCorrectId] = useState<string | null>(null);
  const startedAt = useRef(Date.now());
  const expected = steps[selected.length];

  function finish(
    outcome: "PASSED" | "FAILED",
    finalMistakes = mistakes,
    selectedCount = selected.length,
    finalTelemetry = telemetryEvents
  ) {
    if (finished) return;
    setFinished(outcome);
    const score = Math.max(0, selectedCount * 240 + 420 - Math.round((Date.now() - startedAt.current) / 1000) * 4 - finalMistakes.length * 120);
    setFinaleScore(score);
    const completionEvent = telemetryEvent(
      outcome === "PASSED" ? "OBJECTIVE_COMPLETED" : "OBJECTIVE_FAILED",
      stage.topic,
      outcome === "PASSED" ? "LOW" : "MEDIUM",
      startedAt.current,
      { selectedCount, mistakes: finalMistakes.length }
    );

    window.setTimeout(() => {
      const timeTaken = Math.round((Date.now() - startedAt.current) / 1000);
      onComplete({
        outcome,
        clientScore: score,
        movesUsed: selectedCount + finalMistakes.length,
        timeTaken,
        boostersUsed: usedHint ? ["SEQUENCE_HINT"] : [],
        mistakes: finalMistakes,
        telemetryEvents: [...finalTelemetry, completionEvent]
      });
    }, 1600);
  }

  function choose(step: SequenceStep) {
    if (finished || selected.some((item) => item.id === step.id)) return;

    if (step.id !== expected?.id) {
      const mistakeEvent = telemetryEvent("RISKY_CHOICE_SELECTED", stage.topic, "MEDIUM", startedAt.current, {
        selected: step.id,
        expected: expected?.id
      });
      const nextMistakes = [
        ...mistakes,
        { type: "SEQUENCE_MISORDER", selected: step.id, expected: expected?.id }
      ];
      const nextTelemetry = [...telemetryEvents, mistakeEvent];
      setTelemetryEvents(nextTelemetry);
      setMistakes(nextMistakes);
      setWrongStepId(step.id);
      window.setTimeout(() => setWrongStepId(null), 700);

      if (nextMistakes.length >= 3) finish("FAILED", nextMistakes, selected.length, nextTelemetry);
      return;
    }

    const nextSelected = [...selected, step];
    setLastCorrectId(step.id);
    window.setTimeout(() => setLastCorrectId(null), 600);

    const nextTelemetry = [
      ...telemetryEvents,
      telemetryEvent("SECURE_CHOICE_SELECTED", stage.topic, "LOW", startedAt.current, {
        selected: step.id,
        position: selected.length + 1
      })
    ];
    setTelemetryEvents(nextTelemetry);
    setSelected(nextSelected);
    if (nextSelected.length === steps.length) finish("PASSED", mistakes, nextSelected.length, nextTelemetry);
  }

  const errorsLeft = Math.max(0, 3 - mistakes.length);

  return (
    <div className="mini-game-surface">
      <div className="mini-game-hud">
        <div>
          <span>Protocol</span>
          <strong>{selected.length}/{steps.length}</strong>
        </div>
        <div>
          <span>Errors Left</span>
          <strong className={mistakes.length >= 2 ? "is-urgent" : ""}>{errorsLeft}</strong>
        </div>
        <div>
          <span>Next Signal</span>
          <strong>{usedHint || !powerMovesUnlocked ? expected?.label ?? "Done" : "Hidden"}</strong>
        </div>
        <div>
          <span>Progress</span>
          <strong>{selected.length > 0 ? `${Math.round((selected.length / steps.length) * 100)}%` : "0%"}</strong>
        </div>
      </div>

      <section className="sequence-board">
        <div className="sequence-lane">
          {steps.map((step, position) => (
            <div
              className={[
                "sequence-slot",
                selected[position] ? "is-filled" : "",
                selected[position]?.id === lastCorrectId ? "is-just-filled" : ""
              ].filter(Boolean).join(" ")}
              key={step.id}
            >
              <span>{position + 1}</span>
              <strong>{selected[position]?.label ?? "Awaiting step"}</strong>
            </div>
          ))}
        </div>

        <div className="sequence-card-grid">
          {shuffledSteps.map((step) => {
            const isSelected = selected.some((item) => item.id === step.id);
            const isWrong = wrongStepId === step.id;

            return (
              <button
                className={[
                  "sequence-card",
                  isSelected ? "is-selected" : "",
                  isWrong ? "is-wrong" : ""
                ].filter(Boolean).join(" ")}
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
          onClick={() => {
            setUsedHint(true);
            setTelemetryEvents((current) => [
              ...current,
              telemetryEvent("HINT_USED", stage.topic, "LOW", startedAt.current, { expected: expected?.id })
            ]);
          }}
          type="button"
        >
          Reveal Next Step
        </button>
      </section>

      {finished ? (
        <MissionFinale outcome={finished} clientScore={finaleScore} mistakes={mistakes.length} />
      ) : null}
    </div>
  );
}

function MissionFinale({
  outcome,
  clientScore,
  mistakes
}: {
  outcome: "PASSED" | "FAILED";
  clientScore: number;
  mistakes: number;
}) {
  const previewStars =
    outcome !== "PASSED" ? 0
    : clientScore >= 1700 && mistakes <= 1 ? 3
    : clientScore >= 1200 ? 2
    : 1;

  return (
    <div className={`mission-finale ${outcome === "PASSED" ? "is-win" : "is-loss"}`} aria-live="polite">
      <div className="finale-burst" aria-hidden="true" />
      <div className="finale-burst finale-burst-2" aria-hidden="true" />
      <span className="finale-outcome-label">
        {outcome === "PASSED" ? "MISSION CLEARED" : "MISSION FAILED"}
      </span>
      {outcome === "PASSED" ? (
        <div className="finale-stars">
          {[0, 1, 2].map((i) => (
            <Star
              key={i}
              size={30}
              className={i < previewStars ? "finale-star is-earned" : "finale-star"}
              style={{ animationDelay: `${0.15 + i * 0.22}s` }}
            />
          ))}
        </div>
      ) : null}
      <span className="finale-sub">
        {outcome === "PASSED" ? `Score: ${clientScore.toLocaleString()}` : "Review the micro-lesson and retry"}
      </span>
    </div>
  );
}

function shuffle<T>(items: T[]) {
  return [...items].sort(() => Math.random() - 0.5);
}

function telemetryEvent(
  type: GameTelemetryEvent["type"],
  topic: string,
  severity: GameTelemetryEvent["severity"],
  startedAt: number,
  details: Record<string, unknown> = {}
): GameTelemetryEvent {
  return {
    type,
    topic,
    behavior: inferGameBehaviorArea(topic),
    severity,
    timestampOffsetMs: Math.max(0, Date.now() - startedAt),
    details
  };
}
