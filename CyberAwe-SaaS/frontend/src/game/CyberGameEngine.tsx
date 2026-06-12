import { useEffect, useMemo, useRef, useState } from "react";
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
  const [decisionFeedback, setDecisionFeedback] = useState<{
    correct: boolean;
    expected: "Report" | "Allow";
    clue: string;
  } | null>(null);
  const [telemetryEvents, setTelemetryEvents] = useState<GameTelemetryEvent[]>([]);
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
  const recipient = filledEmailField(scenario.recipient, "student.user@institution.edu");
  const replyTo = filledEmailField(scenario.replyTo, scenario.sender);
  const sentAt = filledEmailField(scenario.sentAt, "Today, 09:18");
  const actionLabel = filledEmailField(scenario.actionLabel, "");
  const actionUrl = filledEmailField(scenario.actionUrl, "");

  function finish(
    outcome: "PASSED" | "FAILED",
    finalCorrect = correct,
    finalMistakes = mistakes,
    finalTelemetry = telemetryEvents
  ) {
    if (finished) return;
    setFinished(outcome);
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
        clientScore: Math.max(0, finalCorrect * 180 + timeLeft * 4 - finalMistakes.length * 90),
        movesUsed: index + 1,
        timeTaken,
        boostersUsed: usedHint ? ["ANALYST_HINT"] : [],
        mistakes: finalMistakes,
        telemetryEvents: [...finalTelemetry, completionEvent]
      });
    }, 1050);
  }

  function decide(reportAsThreat: boolean) {
    if (finished || !scenario || decisionFeedback) return;

    const isCorrect = reportAsThreat === scenario.isThreat;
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
    setDecisionFeedback({
      correct: isCorrect,
      expected: scenario.isThreat ? "Report" : "Allow",
      clue: scenario.clue
    });

    if (nextCorrect >= targetCorrect) {
      finish("PASSED", nextCorrect, nextMistakes, nextTelemetry);
      return;
    }

    if (nextIndex >= scenarios.length) {
      finish("FAILED", nextCorrect, nextMistakes, nextTelemetry);
      return;
    }

    window.setTimeout(() => {
      setDecisionFeedback(null);
      setIndex(nextIndex);
    }, 900);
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
        <div className="email-preview">
          <div className="email-toolbar">
            <span>Inbox Message</span>
            <strong>{sentAt}</strong>
          </div>
          <div className="email-header">
            <div className="email-sender-row">
              <span className="email-avatar">{getSenderInitial(scenario.sender)}</span>
              <div>
                <h2>{scenario.subject}</h2>
                <dl>
                  <div>
                    <dt>From</dt>
                    <dd>{scenario.sender}</dd>
                  </div>
                  <div>
                    <dt>To</dt>
                    <dd>{recipient}</dd>
                  </div>
                  <div>
                    <dt>Reply-To</dt>
                    <dd>{replyTo}</dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
          <div className="email-body">
            {scenario.body?.map((line) => <p key={line}>{line}</p>)}
            {actionLabel && actionUrl ? (
              <div className="email-call-to-action">
                <span>{actionLabel}</span>
                <small>{actionUrl}</small>
                <em>{formatLinkPreview(actionUrl)}</em>
              </div>
            ) : null}
            {scenario.attachment ? (
              <div className="email-attachment">
                <span>Attachment</span>
                <strong>{scenario.attachment}</strong>
              </div>
            ) : null}
            {scenario.signature ? <p className="email-signature">{scenario.signature}</p> : null}
          </div>
          {scenario.footer ? <div className="email-footer">{scenario.footer}</div> : null}
        </div>
        <div className="triage-sender">
          <span>{usedHint ? "Analyst clue" : "Analyst clue locked"}</span>
          <strong>{usedHint ? scenario.clue : "Decide from the email evidence first. Use a hint only if you are stuck."}</strong>
        </div>
        {decisionFeedback ? (
          <div className={decisionFeedback.correct ? "triage-feedback is-correct" : "triage-feedback is-wrong"}>
            <span>{decisionFeedback.correct ? "Good call" : "Review this"}</span>
            <strong>Expected action: {decisionFeedback.expected}</strong>
            <p>{decisionFeedback.clue}</p>
          </div>
        ) : null}
        <div className="triage-actions">
          <button disabled={Boolean(finished) || Boolean(decisionFeedback)} onClick={() => decide(true)} type="button">
            Report
          </button>
          <button disabled={Boolean(finished) || Boolean(decisionFeedback)} onClick={() => decide(false)} type="button">
            Allow
          </button>
          <button
            disabled={!powerMovesUnlocked || usedHint || Boolean(finished) || Boolean(decisionFeedback)}
            onClick={() => {
              setUsedHint(true);
              setTelemetryEvents((current) => [
                ...current,
                telemetryEvent("HINT_USED", stage.topic, "LOW", startedAt.current, { scenarioId: scenario.id })
              ]);
            }}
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

function getSenderInitial(sender: string) {
  const localPart = sender.split("@")[0] ?? sender;
  return (localPart.match(/[a-z0-9]/i)?.[0] ?? "?").toUpperCase();
}

function filledEmailField(value: string | undefined, fallback: string) {
  return value && value.trim().length > 0 ? value : fallback;
}

function formatLinkPreview(url: string) {
  try {
    return new URL(url).hostname;
  } catch {
    return url.replace(/^https?:\/\//, "").split("/")[0] || url;
  }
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
        clientScore: Math.max(0, selectedCount * 240 + 420 - timeTaken * 4 - finalMistakes.length * 120),
        movesUsed: selectedCount + finalMistakes.length,
        timeTaken,
        boostersUsed: usedHint ? ["SEQUENCE_HINT"] : [],
        mistakes: finalMistakes,
        telemetryEvents: [...finalTelemetry, completionEvent]
      });
    }, 1050);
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
        {
          type: "SEQUENCE_MISORDER",
          selected: step.id,
          expected: expected?.id
        }
      ];
      const nextTelemetry = [...telemetryEvents, mistakeEvent];
      setTelemetryEvents(nextTelemetry);
      setMistakes(nextMistakes);

      if (nextMistakes.length >= 3) finish("FAILED", nextMistakes, selected.length, nextTelemetry);
      return;
    }

    const nextSelected = [...selected, step];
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
