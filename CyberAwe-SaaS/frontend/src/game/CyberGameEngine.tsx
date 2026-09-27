import { useEffect, useMemo, useRef, useState } from "react";
import { type GameStage } from "../lib/api";
import {
  type CyberWordPuzzle,
  type GameTelemetryEvent,
  type Match3Result,
  type SequenceStep,
  type TriageScenario,
  getCyberWordPuzzles,
  getMissionConfig,
  getSequenceSteps,
  getTriageScenarios,
  inferGameBehaviorArea
} from "./gameTypes";
import { playCompromised, playCorrect, playMissionClear, playMissionFail, playSquash, playStreakHit, playWrong } from "./gameAudio.js";

export function CyberGameEngine({
  stage,
  onComplete,
  powerMovesUnlocked
}: {
  stage: GameStage;
  onComplete: (result: Match3Result) => void;
  powerMovesUnlocked: boolean;
}) {
  const assistActive = !stage.relatedQuizPassed;
  const config = useMemo(() => getMissionConfig(stage, { assistActive }), [stage, assistActive]);

  if (config.mode === "TRIAGE") {
    return (
      <TriageMission
        assistActive={assistActive}
        onComplete={onComplete}
        powerMovesUnlocked={powerMovesUnlocked}
        stage={stage}
      />
    );
  }

  if (config.mode === "SEQUENCE") {
    return (
      <SequenceMission
        assistActive={assistActive}
        onComplete={onComplete}
        powerMovesUnlocked={powerMovesUnlocked}
        stage={stage}
      />
    );
  }

  return (
    <CyberWordGame
      assistActive={assistActive}
      onComplete={onComplete}
      powerMovesUnlocked={powerMovesUnlocked}
      stage={stage}
    />
  );
}

function UnavailableMission({ stage }: { stage: GameStage }) {
  return (
    <div className="cyber-ops-surface">
      <div className="cyber-unavailable">
        <span className="kicker">{stage.topic}</span>
        <h2>Mission unavailable</h2>
        <p>This retired mission type is no longer part of the campaign map.</p>
      </div>
    </div>
  );
}

/* ─── TRIAGE MISSION (Squash the Threat) ────────────────────── */

type SquashState = "alive" | "hit-correct" | "hit-wrong" | "missed-threat" | "passed-safe" | "bomb-hit";

type SquashBubble = {
  uid: number;
  scenario: TriageScenario;
  left: number;
  travelMs: number;
  state: SquashState;
  isBomb?: boolean;
};

const BOMB_VARIANTS: TriageScenario[] = [
  {
    id: "bomb-account-suspend",
    subject: "URGENT: Your account will be suspended in 5 minutes",
    sender: "security-alert@institution-verify.support",
    clue: "Built to make you act before you think — never engage with a message like this at all.",
    isThreat: true
  },
  {
    id: "bomb-nsfas-hold",
    subject: "Your NSFAS funding is on hold — act now",
    sender: "funding-alerts@nsfas-support.help",
    clue: "Panic plus a deadline is the exact combination that shuts off careful thinking.",
    isThreat: true
  },
  {
    id: "bomb-signin-alert",
    subject: "Final warning: unusual sign-in detected",
    sender: "account-protect@institution-secure.help",
    clue: "The more urgent a message feels, the more it deserves a pause, not a click.",
    isThreat: true
  }
];

const BOMB_SEEN_KEY = "cyberaw3h-game-bomb-seen";

function getSquashPace(difficulty: string) {
  const d = difficulty.toUpperCase();
  if (d === "HARD" || d === "ADVANCED" || d === "CRITICAL" || d === "EXPERT") {
    return { maxConcurrent: 3, spawnMs: 950, travelMs: 4200, bombChance: 0.28 };
  }
  if (d === "MEDIUM" || d === "INTERMEDIATE") {
    return { maxConcurrent: 2, spawnMs: 1300, travelMs: 5200, bombChance: 0.22 };
  }
  return { maxConcurrent: 1, spawnMs: 1800, travelMs: 7200, bombChance: 0.15 };
}

function TriageMission({
  stage,
  onComplete,
  powerMovesUnlocked,
  assistActive
}: {
  stage: GameStage;
  onComplete: (result: Match3Result) => void;
  powerMovesUnlocked: boolean;
  assistActive: boolean;
}) {
  const effectivePowerMovesUnlocked = powerMovesUnlocked || assistActive;
  const config = useMemo(() => getMissionConfig(stage, { assistActive }), [stage, assistActive]);
  const scenarios = useMemo(() => shuffle(getTriageScenarios(stage)), [stage]);
  const targetCorrect = Math.min(config.targetCorrect || 6, scenarios.length);
  const totalTime = useRef(config.timeLimitSec);
  const pace = useMemo(() => getSquashPace(stage.difficulty), [stage.difficulty]);
  const isTutorialLevel = stage.levelNumber === 1;
  const bombChance = isTutorialLevel ? 0 : pace.bombChance;

  const [correct, setCorrect] = useState(0);
  const [resolvedCount, setResolvedCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [mistakes, setMistakes] = useState<Array<Record<string, unknown>>>([]);
  const [timeLeft, setTimeLeft] = useState(config.timeLimitSec);
  const [bubbles, setBubbles] = useState<SquashBubble[]>([]);
  const [usedHint, setUsedHint] = useState(false);
  const [hintActive, setHintActive] = useState(false);
  const [streakBonus, setStreakBonus] = useState(false);
  const [screenFlash, setScreenFlash] = useState<"hit" | "miss" | null>(null);
  const [telemetryEvents, setTelemetryEvents] = useState<GameTelemetryEvent[]>([]);
  const [finished, setFinished] = useState<"PASSED" | "FAILED" | null>(null);
  const [finaleStars, setFinaleStars] = useState<number | undefined>(undefined);
  const [compromised, setCompromised] = useState(false);
  const [paused, setPaused] = useState(false);
  const [bombWarning, setBombWarning] = useState(false);

  const startedAt = useRef(Date.now());
  const queueRef = useRef<TriageScenario[]>([...scenarios]);
  const nextUidRef = useRef(0);
  const finishedRef = useRef(false);
  const pausedRef = useRef(false);
  const correctRef = useRef(0);
  const resolvedCountRef = useRef(0);
  const mistakesRef = useRef<Array<Record<string, unknown>>>([]);
  const telemetryRef = useRef<GameTelemetryEvent[]>([]);
  const streakRef = useRef(0);
  const timeLeftRef = useRef(config.timeLimitSec);
  const usedHintRef = useRef(false);
  const bubblesRef = useRef<SquashBubble[]>([]);

  useEffect(() => { bubblesRef.current = bubbles; }, [bubbles]);
  useEffect(() => { pausedRef.current = paused; }, [paused]);

  // Countdown timer — pauses whenever a bomb-warning beat is on screen.
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (finishedRef.current || pausedRef.current) return;
      timeLeftRef.current = Math.max(0, timeLeftRef.current - 1);
      setTimeLeft(timeLeftRef.current);
      if (timeLeftRef.current <= 0) finish("FAILED");
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Spawner — draws the next real scenario, or occasionally a bomb once the
  // stage allows them. The very first bomb a player ever sees pauses the game
  // for a one-time explanation (remembered in localStorage); every bomb after
  // that just appears silently in the stream.
  useEffect(() => {
    const spawner = window.setInterval(() => {
      if (finishedRef.current || pausedRef.current) return;
      const alive = bubblesRef.current.filter((b) => b.state === "alive");
      if (alive.length >= pace.maxConcurrent) return;

      const rollBomb = bombChance > 0 && Math.random() < bombChance;
      if (rollBomb) {
        const seen = typeof window !== "undefined" && window.localStorage.getItem(BOMB_SEEN_KEY);
        if (!seen) {
          pausedRef.current = true;
          setPaused(true);
          setBombWarning(true);
          return;
        }
        spawnBomb();
        return;
      }

      const next = queueRef.current.shift();
      if (!next) return;
      spawnBubble(next, false);
    }, pace.spawnMs);
    return () => window.clearInterval(spawner);
  }, [pace, bombChance]);

  function spawnBubble(scenario: TriageScenario, isBomb: boolean) {
    const uid = nextUidRef.current++;
    const left = 8 + Math.random() * 74;
    const bubble: SquashBubble = { uid, scenario, left, travelMs: pace.travelMs, state: "alive", isBomb };
    window.setTimeout(() => resolveBubble(uid, "expire"), pace.travelMs);
    setBubbles((current) => [...current, bubble]);
  }

  function spawnBomb() {
    const scenario = BOMB_VARIANTS[Math.floor(Math.random() * BOMB_VARIANTS.length)];
    spawnBubble(scenario, true);
  }

  function dismissBombWarning() {
    if (typeof window !== "undefined") window.localStorage.setItem(BOMB_SEEN_KEY, "true");
    setBombWarning(false);
    pausedRef.current = false;
    setPaused(false);
    spawnBomb();
  }

  // Streak reward: auto-reveal the analyst hint at streak 3
  useEffect(() => {
    if (streak === 3 && !usedHintRef.current && !finishedRef.current) {
      activateHint();
      setStreakBonus(true);
      playStreakHit();
      window.setTimeout(() => setStreakBonus(false), 1800);
    }
  }, [streak]);

  const timerPct = totalTime.current > 0 ? (timeLeft / totalTime.current) * 100 : 0;
  const timerCircumference = 2 * Math.PI * 40;
  const timerDanger = timeLeft <= 10;
  const timerColor = timerDanger ? "#ff6b6b" : timeLeft <= 20 ? "#f5d061" : "#5fd0c5";
  const showTutorialBanner = isTutorialLevel && resolvedCount < 2 && !finished;

  function triggerFlash(type: "hit" | "miss") {
    setScreenFlash(type);
    if (type === "miss") playWrong();
    window.setTimeout(() => setScreenFlash(null), 480);
  }

  function activateHint() {
    if (usedHintRef.current) return;
    usedHintRef.current = true;
    setUsedHint(true);
    setHintActive(true);
    const event = telemetryEvent("HINT_USED", stage.topic, "LOW", startedAt.current, {});
    telemetryRef.current = [...telemetryRef.current, event];
    setTelemetryEvents(telemetryRef.current);
    window.setTimeout(() => setHintActive(false), 1800);
  }

  function finish(outcome: "PASSED" | "FAILED", opts: { compromised?: boolean } = {}) {
    if (finishedRef.current) return;
    finishedRef.current = true;
    pausedRef.current = true;
    setPaused(true);
    const finalCorrect = correctRef.current;
    const finalMistakes = mistakesRef.current;
    const finalTelemetry = telemetryRef.current;
    const stars = outcome === "FAILED" ? 0 : finalMistakes.length === 0 ? 3 : finalMistakes.length === 1 ? 2 : 1;
    setFinished(outcome);
    setFinaleStars(stars);
    setCompromised(Boolean(opts.compromised));
    if (outcome === "PASSED") playMissionClear();
    else if (opts.compromised) playCompromised();
    else playMissionFail();
    const completionEvent = telemetryEvent(
      outcome === "PASSED" ? "OBJECTIVE_COMPLETED" : "OBJECTIVE_FAILED",
      stage.topic,
      outcome === "PASSED" ? "LOW" : "HIGH",
      startedAt.current,
      { correct: finalCorrect, mistakes: finalMistakes.length, compromised: Boolean(opts.compromised) }
    );
    window.setTimeout(() => {
      const timeTaken = Math.round((Date.now() - startedAt.current) / 1000);
      onComplete({
        outcome,
        clientScore: Math.max(
          0,
          finalCorrect * 180 + timeLeftRef.current * 4 - finalMistakes.length * 90 - (opts.compromised ? 300 : 0)
        ),
        movesUsed: resolvedCountRef.current,
        timeTaken,
        boostersUsed: usedHintRef.current ? ["ANALYST_HINT"] : [],
        mistakes: finalMistakes,
        telemetryEvents: [...finalTelemetry, completionEvent]
      });
    }, opts.compromised ? 2000 : 1600);
  }

  function resolveBubble(uid: number, cause: "tap" | "expire") {
    if (finishedRef.current) return;
    const target = bubblesRef.current.find((b) => b.uid === uid);
    if (!target || target.state !== "alive") return;

    if (target.isBomb) {
      if (cause === "tap") {
        setBubbles((current) => current.map((b) => (b.uid === uid ? { ...b, state: "bomb-hit" } : b)));
        window.setTimeout(() => setBubbles((c) => c.filter((b) => b.uid !== uid)), 420);
        finish("FAILED", { compromised: true });
      } else {
        setBubbles((current) => current.filter((b) => b.uid !== uid));
      }
      return;
    }

    const scenario = target.scenario;
    const wasCorrect = cause === "tap" ? scenario.isThreat : !scenario.isThreat;
    const visualState: SquashState = wasCorrect
      ? cause === "tap" ? "hit-correct" : "passed-safe"
      : cause === "tap" ? "hit-wrong" : "missed-threat";

    setBubbles((current) => current.map((b) => (b.uid === uid ? { ...b, state: visualState } : b)));
    window.setTimeout(() => setBubbles((c) => c.filter((b) => b.uid !== uid)), 380);

    resolvedCountRef.current += 1;
    setResolvedCount(resolvedCountRef.current);

    const decisionEvent = telemetryEvent(
      wasCorrect ? "SECURE_CHOICE_SELECTED" : scenario.isThreat ? "WARNING_IGNORED" : "RISKY_CHOICE_SELECTED",
      stage.topic,
      wasCorrect ? "LOW" : scenario.isThreat ? "HIGH" : "MEDIUM",
      startedAt.current,
      {
        scenarioId: scenario.id,
        expected: scenario.isThreat ? "REPORT" : "ALLOW",
        selected: cause === "tap" ? "REPORT" : "ALLOW"
      }
    );
    telemetryRef.current = [...telemetryRef.current, decisionEvent];
    setTelemetryEvents(telemetryRef.current);

    if (wasCorrect) {
      correctRef.current += 1;
      setCorrect(correctRef.current);
      streakRef.current += 1;
      setStreak(streakRef.current);
      if (cause === "tap") {
        triggerFlash("hit");
        playSquash();
      }
    } else {
      streakRef.current = 0;
      setStreak(0);
      mistakesRef.current = [
        ...mistakesRef.current,
        {
          type: "TRIAGE_MISS",
          scenarioId: scenario.id,
          expected: scenario.isThreat ? "REPORT" : "ALLOW",
          selected: cause === "tap" ? "REPORT" : "ALLOW"
        }
      ];
      setMistakes(mistakesRef.current);
      triggerFlash("miss");
    }

    if (correctRef.current >= targetCorrect) {
      finish("PASSED");
      return;
    }

    window.setTimeout(() => {
      if (finishedRef.current || pausedRef.current) return;
      const stillAlive = bubblesRef.current.some((b) => b.state === "alive");
      if (!stillAlive && queueRef.current.length === 0 && correctRef.current < targetCorrect) {
        finish("FAILED");
      }
    }, 460);
  }

  return (
    <div className="cyber-ops-surface squash-mode">
      {screenFlash ? (
        <div className={`cyber-screen-flash is-${screenFlash}`} aria-hidden="true" />
      ) : null}

      {/* ── HUD ── */}
      <div className={`cyber-ops-hud ${timerDanger ? "is-danger" : ""}`}>
        <div className="hud-timer-ring">
          <svg viewBox="0 0 90 90" width="72" height="72" aria-label={`${timeLeft} seconds remaining`}>
            <circle cx="45" cy="45" r="40" className="timer-track-circle" />
            <circle
              cx="45" cy="45" r="40"
              className="timer-fill-circle"
              style={{
                strokeDasharray: timerCircumference,
                strokeDashoffset: timerCircumference * (1 - timerPct / 100),
                stroke: timerColor,
                transition: "stroke-dashoffset 0.9s linear, stroke 0.5s"
              }}
            />
          </svg>
          <span className={timerDanger ? "timer-text is-danger" : "timer-text"}>{timeLeft}</span>
        </div>

        <div className="hud-objective-track">
          <span className="kicker">Squash Target</span>
          <div className="hud-pips">
            {Array.from({ length: targetCorrect }, (_, i) => (
              <span
                key={i}
                className={i < correct ? "hud-pip is-cleared" : "hud-pip"}
                aria-hidden="true"
              />
            ))}
          </div>
          <strong>{correct} / {targetCorrect}</strong>
        </div>

        <div className="hud-streak-zone">
          {streak >= 2 ? (
            <div className="streak-badge" key={streak}>
              <span className="streak-flame">🔥</span>
              <strong>×{streak}</strong>
              <span className="kicker">streak</span>
            </div>
          ) : (
            <div className="streak-idle">
              <span className="kicker">Streak</span>
              <span>—</span>
            </div>
          )}
        </div>

        <div className="hud-mistake-track">
          <span className="kicker">Errors</span>
          <div className="hud-mistake-dots">
            {Array.from({ length: 5 }, (_, i) => (
              <span
                key={i}
                className={i < mistakes.length ? "mistake-dot is-hit" : "mistake-dot"}
                aria-hidden="true"
              />
            ))}
          </div>
          <span className="hud-mistake-count">{mistakes.length} error{mistakes.length !== 1 ? "s" : ""}</span>
        </div>

        <div className="hud-stage-label">
          <span className="kicker">Handled</span>
          <strong>{resolvedCount} / {scenarios.length}</strong>
        </div>
      </div>

      {showTutorialBanner ? (
        <div className="squash-tutorial-banner" aria-live="polite">
          {resolvedCount === 0
            ? "Tap the ones that look fake. Watch for the label on this one."
            : "Safe one — just let it float by. Do nothing."}
        </div>
      ) : null}

      {/* ── Arena ── */}
      <div className="squash-arena" aria-label="Inbox — tap the threats, leave the safe ones">
        {bubbles.map((bubble) => {
          const isGuided = showTutorialBanner && bubble.state === "alive";
          return (
            <button
              key={bubble.uid}
              className={`squash-bubble is-${bubble.state} ${hintActive ? (bubble.scenario.isThreat ? "is-hint-threat" : "is-hint-safe") : ""} ${isGuided ? "is-guided" : ""}`}
              disabled={bubble.state !== "alive"}
              onClick={() => resolveBubble(bubble.uid, "tap")}
              style={{ left: `${bubble.left}%`, animationDuration: `${bubble.travelMs}ms` }}
              type="button"
            >
              {isGuided ? (
                <span className="squash-guide-tag" aria-hidden="true">
                  {bubble.scenario.isThreat ? "👉 TAP THIS" : "✋ LEAVE THIS"}
                </span>
              ) : null}
              <span className="squash-bubble-icon" aria-hidden="true">✉️</span>
              <strong className="squash-bubble-subject">{bubble.scenario.subject}</strong>
              <span className="squash-bubble-sender">{bubble.scenario.sender}</span>
            </button>
          );
        })}
        {bubbles.length === 0 && !finished && !bombWarning ? (
          <div className="squash-arena-empty">Watching for new mail…</div>
        ) : null}
      </div>

      {effectivePowerMovesUnlocked ? (
        <button className="triage-hint-btn" disabled={usedHint} onClick={activateHint} type="button">
          🔍 Analyst Hint
        </button>
      ) : null}

      {streakBonus ? (
        <div className="streak-bonus-toast" aria-live="polite">🔥 Streak Bonus — Analyst Hint revealed!</div>
      ) : null}

      {bombWarning ? (
        <div className="squash-bomb-warning" role="alertdialog" aria-live="assertive">
          <span className="squash-bomb-icon" aria-hidden="true">⚠️</span>
          <strong>Some emails want you to react before you think.</strong>
          <p>If you tap the next one, it's an instant compromise. When something feels that urgent — don't touch it. Just let it pass.</p>
          <button onClick={dismissBombWarning} type="button">Got it</button>
        </div>
      ) : null}

      {finished ? <MissionFinale outcome={finished} stars={finaleStars} compromised={compromised} /> : null}
    </div>
  );
}

/* ─── SEQUENCE MISSION ───────────────────────────────────────── */

function SequenceMission({
  stage,
  onComplete,
  powerMovesUnlocked,
  assistActive
}: {
  stage: GameStage;
  onComplete: (result: Match3Result) => void;
  powerMovesUnlocked: boolean;
  assistActive: boolean;
}) {
  const effectivePowerMovesUnlocked = powerMovesUnlocked || assistActive;
  const maxMistakes = assistActive ? 4 : 3;
  const steps = useMemo(() => getSequenceSteps(stage), [stage]);
  const shuffledSteps = useMemo(() => shuffle(steps), [steps]);
  const [selected, setSelected] = useState<SequenceStep[]>([]);
  const [mistakes, setMistakes] = useState<Array<Record<string, unknown>>>([]);
  const [shakingId, setShakingId] = useState<string | null>(null);
  const [usedHint, setUsedHint] = useState(false);
  const [telemetryEvents, setTelemetryEvents] = useState<GameTelemetryEvent[]>([]);
  const [finished, setFinished] = useState<"PASSED" | "FAILED" | null>(null);
  const [screenFlash, setScreenFlash] = useState<"hit" | "miss" | null>(null);
  const startedAt = useRef(Date.now());
  const expected = steps[selected.length];
  const livesLeft = Math.max(0, maxMistakes - mistakes.length);

  function triggerFlash(type: "hit" | "miss") {
    setScreenFlash(type);
    if (type === "hit") playCorrect(); else playWrong();
    window.setTimeout(() => setScreenFlash(null), 480);
  }

  const [finaleStars, setFinaleStars] = useState<number | undefined>(undefined);

  function finish(
    outcome: "PASSED" | "FAILED",
    finalMistakes = mistakes,
    selectedCount = selected.length,
    finalTelemetry = telemetryEvents
  ) {
    if (finished) return;
    const stars = outcome === "FAILED" ? 0 : finalMistakes.length === 0 ? 3 : finalMistakes.length === 1 ? 2 : 1;
    setFinished(outcome);
    setFinaleStars(stars);
    if (outcome === "PASSED") playMissionClear(); else playMissionFail();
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
    }, 1600);
  }

  function choose(step: SequenceStep) {
    if (finished || selected.some((item) => item.id === step.id)) return;

    if (step.id !== expected?.id) {
      setShakingId(step.id);
      window.setTimeout(() => setShakingId(null), 520);
      triggerFlash("miss");

      const mistakeEvent = telemetryEvent(
        "RISKY_CHOICE_SELECTED",
        stage.topic,
        "MEDIUM",
        startedAt.current,
        { selected: step.id, expected: expected?.id }
      );
      const nextMistakes = [
        ...mistakes,
        { type: "SEQUENCE_MISORDER", selected: step.id, expected: expected?.id }
      ];
      const nextTelemetry = [...telemetryEvents, mistakeEvent];
      setTelemetryEvents(nextTelemetry);
      setMistakes(nextMistakes);

      if (nextMistakes.length >= maxMistakes) finish("FAILED", nextMistakes, selected.length, nextTelemetry);
      return;
    }

    triggerFlash("hit");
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
    <div className="cyber-ops-surface sequence-mode">
      {screenFlash ? (
        <div className={`cyber-screen-flash is-${screenFlash}`} aria-hidden="true" />
      ) : null}

      {/* ── HUD ── */}
      <div className="sequence-ops-hud">
        <div className="seq-hud-progress">
          <span className="kicker">Protocol Chain</span>
          <div className="hud-pips">
            {steps.map((_, i) => (
              <span
                key={i}
                className={i < selected.length ? "hud-pip is-cleared" : "hud-pip"}
                aria-hidden="true"
              />
            ))}
          </div>
          <strong>{selected.length} / {steps.length} steps</strong>
        </div>

        <div className="seq-hud-lives">
          <span className="kicker">Lives</span>
          <div className="seq-hearts">
            {Array.from({ length: maxMistakes }, (_, i) => (
              <span key={i} className={i < livesLeft ? "heart is-alive" : "heart is-lost"}>
                {i < livesLeft ? "♥" : "♡"}
              </span>
            ))}
          </div>
        </div>

        {usedHint || !effectivePowerMovesUnlocked ? (
          <div className="seq-hud-next">
            <span className="kicker">Next Step</span>
            <strong>{expected?.label ?? "Chain complete"}</strong>
          </div>
        ) : (
          <div className="seq-hud-next is-hidden">
            <span className="kicker">Next Step</span>
            <span>Hidden — use Reveal</span>
          </div>
        )}

        <div className="seq-hud-topic">
          <span className="kicker">Protocol</span>
          <strong>{stage.topic}</strong>
        </div>
      </div>

      {/* ── Protocol chain ── */}
      <div className="protocol-chain-track">
        <div className="protocol-chain">
          {steps.map((step, position) => {
            const filled = selected[position];
            return (
              <div key={step.id} className="chain-step">
                <div className={`chain-node ${filled ? "is-filled" : "is-empty"}`}>
                  <span className="chain-node-number">{position + 1}</span>
                  <strong className="chain-node-label">
                    {filled ? filled.label : "—"}
                  </strong>
                </div>
                {position < steps.length - 1 ? (
                  <div className={`chain-arrow ${filled ? "is-active" : ""}`}>→</div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Action cards ── */}
      <div className="sequence-action-grid">
        {shuffledSteps.map((step) => {
          const isPlaced = selected.some((item) => item.id === step.id);
          const isShaking = shakingId === step.id;

          return (
            <button
              key={step.id}
              className={[
                "action-card",
                isPlaced ? "is-placed" : "is-available",
                isShaking ? "is-shaking" : ""
              ]
                .filter(Boolean)
                .join(" ")}
              disabled={isPlaced || Boolean(finished)}
              onClick={() => choose(step)}
              type="button"
            >
              <div className="action-card-shield" aria-hidden="true">
                {isPlaced ? "✓" : "?"}
              </div>
              <strong>{step.label}</strong>
              <span>{step.detail}</span>
            </button>
          );
        })}
      </div>

      {effectivePowerMovesUnlocked ? (
        <div className="sequence-reveal-bar">
          <button
            className="reveal-step-btn"
            disabled={usedHint || Boolean(finished)}
            onClick={() => {
              setUsedHint(true);
              setTelemetryEvents((current) => [
                ...current,
                telemetryEvent("HINT_USED", stage.topic, "LOW", startedAt.current, {
                  expected: expected?.id
                })
              ]);
            }}
            type="button"
          >
            🔍 Reveal Next Step
          </button>
        </div>
      ) : null}

      {finished ? <MissionFinale outcome={finished} stars={finaleStars} /> : null}
    </div>
  );
}

/* ─── MISSION FINALE ─────────────────────────────────────────── */

function MissionFinale({
  outcome,
  stars,
  compromised
}: {
  outcome: "PASSED" | "FAILED";
  stars?: number;
  compromised?: boolean;
}) {
  return (
    <div className={`mission-finale ${outcome === "PASSED" ? "is-win" : "is-loss"} ${compromised ? "is-compromised" : ""}`}>
      <div className="finale-burst" aria-hidden="true" />
      <div className="finale-burst-2" aria-hidden="true" />
      <strong className="finale-outcome-label">
        {compromised ? "YOU'VE BEEN COMPROMISED" : outcome === "PASSED" ? "MISSION CLEARED" : "MISSION FAILED"}
      </strong>
      {outcome === "PASSED" && stars !== undefined && (
        <div className="finale-stars" aria-label={`${stars} out of 3 stars`}>
          {[1, 2, 3].map((i) => (
            <svg
              key={i}
              className={`finale-star ${i <= stars ? "is-earned" : ""}`}
              style={{ animationDelay: `${(i - 1) * 0.14}s` }}
              viewBox="0 0 24 24"
              width="38"
              height="38"
              aria-hidden="true"
            >
              <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
            </svg>
          ))}
        </div>
      )}
      <span className="finale-sub">
        {outcome === "PASSED"
          ? "Progress saved — returning to map"
          : compromised
            ? "That one email would have cost real damage — retry when ready"
            : "Cyber Chip consumed — retry when ready"}
      </span>
    </div>
  );
}

/* ─── CYBER WORD GAME (MATCH3 mode) ─────────────────────────── */

type LetterTile = { id: string; letter: string; used: boolean };

function makeTileBank(word: string): LetterTile[] {
  const wordTiles: LetterTile[] = word.split("").map((letter, i) => ({
    id: `w${i}`,
    letter,
    used: false
  }));
  const pool = "ETAOINSRHLDCUMFPGWYBVKXJQZ".split("");
  const used = new Set(word.split(""));
  const fillers = pool.filter((l) => !used.has(l)).slice(0, 5);
  const fillerTiles: LetterTile[] = fillers.map((letter, i) => ({
    id: `f${i}`,
    letter,
    used: false
  }));
  return [...wordTiles, ...fillerTiles].sort(() => Math.random() - 0.5);
}

function CyberWordGame({
  stage,
  onComplete,
  powerMovesUnlocked,
  assistActive
}: {
  stage: GameStage;
  onComplete: (result: Match3Result) => void;
  powerMovesUnlocked: boolean;
  assistActive: boolean;
}) {
  const effectivePowerMovesUnlocked = powerMovesUnlocked || assistActive;
  const startingLives = assistActive ? 4 : 3;
  const config = useMemo(() => getMissionConfig(stage, { assistActive }), [stage, assistActive]);
  const puzzles = useMemo(() => getCyberWordPuzzles(stage), [stage]);
  const totalTime = useRef(config.timeLimitSec);
  const showHint = assistActive || config.timeLimitSec >= 85; // easy levels (or assist mode) get hints

  const [wordIndex, setWordIndex] = useState(0);
  const [bank, setBank] = useState<LetterTile[]>(() => makeTileBank(puzzles[0]?.word ?? ""));
  const [filled, setFilled] = useState<string[]>([]);
  const [wordMistakes, setWordMistakes] = useState(0);
  const [lives, setLives] = useState(startingLives);
  const [wordsCorrect, setWordsCorrect] = useState(0);
  const [streak, setStreak] = useState(0);
  const [streakBonus, setStreakBonus] = useState(false);
  const [shakingId, setShakingId] = useState<string | null>(null);
  const [screenFlash, setScreenFlash] = useState<"hit" | "miss" | null>(null);
  const [phase, setPhase] = useState<"playing" | "word-win" | "word-fail" | "done">("playing");
  const [timeLeft, setTimeLeft] = useState(config.timeLimitSec);
  const [revealUsed, setRevealUsed] = useState(false);
  const [finaleStars, setFinaleStars] = useState<number | undefined>(undefined);
  const [telemetryEvents, setTelemetryEvents] = useState<GameTelemetryEvent[]>([]);
  const [finished, setFinished] = useState<"PASSED" | "FAILED" | null>(null);
  const startedAt = useRef(Date.now());
  const totalMistakes = useRef(0);

  const puzzle = puzzles[wordIndex] as CyberWordPuzzle | undefined;
  const targetWord = puzzle?.word ?? "";
  const timerPct = totalTime.current > 0 ? (timeLeft / totalTime.current) * 100 : 0;
  const timerCircumference = 2 * Math.PI * 40;
  const timerDanger = timeLeft <= 12;
  const timerColor = timerDanger ? "#ff6b6b" : timeLeft <= 25 ? "#f5d061" : "#5fd0c5";
  const passThreshold = Math.ceil(puzzles.length * 0.6);

  // Timer
  useEffect(() => {
    if (finished || phase !== "playing") return;
    const id = window.setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          window.clearInterval(id);
          endGame("FAILED");
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [finished, phase]);

  // Reset bank when word changes
  useEffect(() => {
    if (!puzzle) return;
    setBank(makeTileBank(puzzle.word));
    setFilled([]);
    setWordMistakes(0);
    setShakingId(null);
    setRevealUsed(false);
    setPhase("playing");
  }, [wordIndex]);

  // Streak reward: auto-reveal next letter at streak 3
  useEffect(() => {
    if (streak === 3 && !revealUsed && !finished && phase === "playing") {
      setStreakBonus(true);
      playStreakHit();
      window.setTimeout(() => setStreakBonus(false), 1800);
    }
  }, [streak]);

  function triggerFlash(type: "hit" | "miss") {
    setScreenFlash(type);
    if (type === "hit") playCorrect(); else playWrong();
    window.setTimeout(() => setScreenFlash(null), 480);
  }

  function endGame(outcome: "PASSED" | "FAILED") {
    if (finished) return;
    const stars = outcome === "FAILED" ? 0 : wordsCorrect === puzzles.length ? 3 : wordsCorrect > passThreshold ? 2 : 1;
    setFinished(outcome);
    setFinaleStars(stars);
    setPhase("done");
    if (outcome === "PASSED") playMissionClear(); else playMissionFail();
    const timeTaken = Math.round((Date.now() - startedAt.current) / 1000);
    const ev = telemetryEvent(
      outcome === "PASSED" ? "OBJECTIVE_COMPLETED" : "OBJECTIVE_FAILED",
      stage.topic, outcome === "PASSED" ? "LOW" : "MEDIUM",
      startedAt.current,
      { wordsCorrect, wordsFailed: wordIndex - wordsCorrect, mistakes: totalMistakes.current }
    );
    window.setTimeout(() => {
      onComplete({
        outcome,
        clientScore: Math.max(0, wordsCorrect * 300 + timeLeft * 5 - totalMistakes.current * 60 + streak * 50),
        movesUsed: wordIndex + 1,
        timeTaken,
        boostersUsed: revealUsed ? ["REVEAL_LETTER"] : [],
        mistakes: Array.from({ length: totalMistakes.current }, (_, i) => ({ type: "WRONG_LETTER", index: i })),
        telemetryEvents: [...telemetryEvents, ev]
      });
    }, 1600);
  }

  function tapLetter(tile: LetterTile) {
    if (tile.used || phase !== "playing" || !puzzle) return;
    const nextPos = filled.length;
    const correct = targetWord[nextPos];

    if (tile.letter === correct) {
      triggerFlash("hit");
      const nextFilled = [...filled, tile.letter];
      setBank((prev) => prev.map((t) => t.id === tile.id ? { ...t, used: true } : t));
      setFilled(nextFilled);

      setTelemetryEvents((prev) => [...prev, telemetryEvent(
        "SECURE_CHOICE_SELECTED", stage.topic, "LOW", startedAt.current,
        { word: targetWord, position: nextPos, letter: tile.letter }
      )]);

      if (nextFilled.length === targetWord.length) {
        // Word complete!
        setPhase("word-win");
        const nextCorrect = wordsCorrect + 1;
        const nextStreak = streak + 1;
        setWordsCorrect(nextCorrect);
        setStreak(nextStreak);

        window.setTimeout(() => {
          const nextIdx = wordIndex + 1;
          if (nextIdx >= puzzles.length) {
            endGame(nextCorrect >= passThreshold ? "PASSED" : "FAILED");
          } else {
            setWordIndex(nextIdx);
          }
        }, 1200);
      }
    } else {
      // Wrong letter
      triggerFlash("miss");
      totalMistakes.current += 1;
      const nextWordMistakes = wordMistakes + 1;
      setWordMistakes(nextWordMistakes);
      setShakingId(tile.id);
      window.setTimeout(() => setShakingId(null), 520);

      setTelemetryEvents((prev) => [...prev, telemetryEvent(
        "RISKY_CHOICE_SELECTED", stage.topic, "MEDIUM", startedAt.current,
        { word: targetWord, position: nextPos, letter: tile.letter, expected: correct }
      )]);

      if (nextWordMistakes >= 3) {
        // Word failed
        setPhase("word-fail");
        const nextLives = lives - 1;
        setLives(nextLives);
        setStreak(0);
        window.setTimeout(() => {
          const nextIdx = wordIndex + 1;
          if (nextLives <= 0 || nextIdx >= puzzles.length) {
            endGame(wordsCorrect >= passThreshold ? "PASSED" : "FAILED");
          } else {
            setWordIndex(nextIdx);
          }
        }, 1500);
      }
    }
  }

  function revealNext() {
    if (!puzzle || revealUsed || phase !== "playing") return;
    setRevealUsed(true);
    const nextPos = filled.length;
    const correct = targetWord[nextPos];
    // Find the correct tile in the bank
    const tile = bank.find((t) => !t.used && t.letter === correct);
    if (!tile) return;
    tapLetter(tile);
  }

  if (!puzzle) {
    return (
      <div className="cyber-ops-surface">
        <div className="cyber-unavailable">
          <h2>No puzzles available</h2>
          <p>No word puzzles were found for this stage topic.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="cyber-ops-surface word-game-mode">
      {screenFlash ? (
        <div className={`cyber-screen-flash is-${screenFlash}`} aria-hidden="true" />
      ) : null}

      {/* HUD */}
      <div className={`cyber-ops-hud word-game-hud ${timerDanger ? "is-danger" : ""}`}>
        <div className="hud-timer-ring">
          <svg viewBox="0 0 90 90" width="68" height="68">
            <circle cx="45" cy="45" r="40" className="timer-track-circle" />
            <circle
              cx="45" cy="45" r="40"
              className="timer-fill-circle"
              style={{
                strokeDasharray: timerCircumference,
                strokeDashoffset: timerCircumference * (1 - timerPct / 100),
                stroke: timerColor,
                transition: "stroke-dashoffset 0.9s linear, stroke 0.5s"
              }}
            />
          </svg>
          <span className={timerDanger ? "timer-text is-danger" : "timer-text"}>{timeLeft}</span>
        </div>

        <div className="hud-objective-track">
          <span className="kicker">Words</span>
          <div className="hud-pips">
            {puzzles.map((_, i) => (
              <span
                key={i}
                className={
                  i < wordsCorrect ? "hud-pip is-cleared"
                  : i === wordIndex && phase === "word-fail" ? "hud-pip is-failed"
                  : i === wordIndex ? "hud-pip is-active"
                  : "hud-pip"
                }
              />
            ))}
          </div>
          <strong>{wordsCorrect} / {puzzles.length}</strong>
        </div>

        <div className="hud-streak-zone">
          {streak >= 2 ? (
            <div className="streak-badge" key={streak}>
              <span className="streak-flame">🔥</span>
              <strong>×{streak}</strong>
              <span className="kicker">streak</span>
            </div>
          ) : (
            <div className="streak-idle">
              <span className="kicker">Streak</span>
              <span>—</span>
            </div>
          )}
        </div>

        <div className="hud-mistake-track">
          <span className="kicker">Lives</span>
          <div className="word-hearts">
            {Array.from({ length: startingLives }, (_, i) => (
              <span key={i} className={i < lives ? "heart is-alive" : "heart is-lost"}>
                {i < lives ? "❤️" : "♡"}
              </span>
            ))}
          </div>
        </div>

        <div className="hud-stage-label">
          <span className="kicker">Word</span>
          <strong>{wordIndex + 1} / {puzzles.length}</strong>
        </div>
      </div>

      {/* Clue panel — 4 icons */}
      <div className="word-clue-panel">
        {puzzle.clues.map((icon, i) => (
          <div key={i} className="clue-icon-card">
            <span className="clue-emoji" role="img">{icon}</span>
          </div>
        ))}
        {showHint ? (
          <div className="clue-hint-badge">
            <span>{puzzle.hint}</span>
          </div>
        ) : null}
      </div>

      {/* Word blanks */}
      <div className="word-blanks-row">
        {targetWord.split("").map((letter, i) => {
          const isFilled = i < filled.length;
          const isNext = i === filled.length && phase === "playing";
          return (
            <div
              key={i}
              className={[
                "letter-blank",
                isFilled ? "is-filled" : "",
                isNext ? "is-active" : "",
                phase === "word-win" && isFilled ? "is-win" : "",
                phase === "word-fail" ? "is-reveal" : ""
              ].filter(Boolean).join(" ")}
            >
              <span>{phase === "word-fail" ? letter : (filled[i] ?? "")}</span>
            </div>
          );
        })}
      </div>

      {/* Phase banners */}
      {phase === "word-win" ? (
        <div className="word-phase-banner is-win">
          <span>🎉</span>
          <strong>{targetWord}</strong>
          <span>Correct!</span>
        </div>
      ) : null}
      {phase === "word-fail" ? (
        <div className="word-phase-banner is-fail">
          <span>💀</span>
          <strong>{targetWord}</strong>
          <span>The answer</span>
        </div>
      ) : null}

      {/* Letter bank */}
      {phase === "playing" ? (
        <div className="letter-bank-grid">
          {bank.map((tile) => (
            <button
              key={tile.id}
              className={[
                "letter-tile",
                tile.used ? "is-used" : "is-ready",
                shakingId === tile.id ? "is-wrong" : ""
              ].filter(Boolean).join(" ")}
              disabled={tile.used}
              onClick={() => tapLetter(tile)}
              type="button"
              aria-label={`Letter ${tile.letter}`}
            >
              {tile.letter}
            </button>
          ))}
        </div>
      ) : null}

      {/* Power move */}
      {phase === "playing" && effectivePowerMovesUnlocked ? (
        <div className="word-power-bar">
          <button
            className="reveal-step-btn"
            disabled={revealUsed}
            onClick={revealNext}
            type="button"
          >
            💡 Reveal Next Letter
          </button>
        </div>
      ) : null}

      {streakBonus ? (
        <div className="streak-bonus-toast" aria-live="polite">🔥 Streak Bonus — Next letter revealed!</div>
      ) : null}

      {finished ? <MissionFinale outcome={finished} stars={finaleStars} /> : null}
    </div>
  );
}

/* ─── HELPERS ────────────────────────────────────────────────── */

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
