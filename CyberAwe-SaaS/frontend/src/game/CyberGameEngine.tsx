import { type PointerEvent as ReactPointerEvent, useEffect, useMemo, useRef, useState } from "react";
import { type GameStage } from "../lib/api";
import {
  type CyberWordPuzzle,
  type GameTelemetryEvent,
  type Match3Result,
  type SequenceStep,
  getCyberWordPuzzles,
  getMissionConfig,
  getSequenceSteps,
  inferGameBehaviorArea
} from "./gameTypes";
import { playCompromised, playCorrect, playMissionClear, playMissionFail, playSquash, playStreakHit, playWrong } from "./gameAudio.js";

// Levels here play as Sequence mode regardless of what the stage's own seeded
// MISSION_CONFIG says, so the first ten levels aren't all the same minigame
// back to back. Frontend-only on purpose: getSequenceSteps() already falls
// back to a sensible generic step list when a stage has no seeded
// SEQUENCE_STEP data, so this needs no database change and is safe to adjust
// by just editing this list.
const FORCED_SEQUENCE_LEVELS = new Set([3, 7]);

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
  const effectiveMode = FORCED_SEQUENCE_LEVELS.has(stage.levelNumber) ? "SEQUENCE" : config.mode;

  if (effectiveMode === "TRIAGE") {
    return (
      <TriageMission
        assistActive={assistActive}
        onComplete={onComplete}
        powerMovesUnlocked={powerMovesUnlocked}
        stage={stage}
      />
    );
  }

  if (effectiveMode === "SEQUENCE") {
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

type SquashState = "alive" | "hit-correct" | "hit-wrong" | "bomb-hit";

type SquashObject = {
  uid: number;
  label: string;
  isThreat: boolean;
  isBomb: boolean;
  points: number;
  state: SquashState;
  x0: number;
  driftPct: number;
  peakPx: number;
  durationMs: number;
  startedAt: number;
  frozenAt: number | null;
};

type TearPiece = { uid: number; x: number; y: number; big: boolean };
type ScorePopup = { uid: number; x: number; y: number; points: number; positive: boolean };

// Not every threat carries the same weight — a low-effort spam-style lure is
// worth less than a credential-theft or zero-day attempt, so the label a
// player sees also decides how much a correct slash is worth.
const DANGER_LABELS_BY_KEYWORD: Array<{ match: string; labels: string[]; points: number }> = [
  { match: "phish", labels: ["PHISHING", "FAKE LINK", "SPOOFED SENDER"], points: 90 },
  { match: "social", labels: ["SCAM CALL", "IMPOSTER", "PRETEXTING"], points: 110 },
  { match: "malware", labels: ["MALWARE", "VIRUS", "INFECTED FILE"], points: 170 },
  { match: "password", labels: ["CREDENTIAL THEFT", "PASSWORD LEAK"], points: 200 },
  { match: "mfa", labels: ["CREDENTIAL THEFT", "PASSWORD LEAK"], points: 200 },
  { match: "data", labels: ["DATA LEAK", "EXPOSED FILE"], points: 220 },
  { match: "device", labels: ["UNLOCKED DEVICE"], points: 90 },
  { match: "physical", labels: ["TAILGATING"], points: 90 },
  { match: "access", labels: ["UNAUTHORIZED ACCESS"], points: 180 },
  { match: "incident", labels: ["BREACH ALERT"], points: 240 },
  { match: "third-party", labels: ["VENDOR SCAM"], points: 130 },
  { match: "vendor", labels: ["VENDOR SCAM"], points: 130 },
  { match: "insider", labels: ["POLICY BREACH"], points: 150 },
  { match: "emerging", labels: ["ZERO-DAY THREAT"], points: 280 },
  { match: "advanced", labels: ["ZERO-DAY THREAT"], points: 280 },
  { match: "fraud", labels: ["FRAUD", "FAKE INVOICE"], points: 190 },
  { match: "financial", labels: ["FRAUD", "FAKE INVOICE"], points: 190 }
];
const DEFAULT_DANGER_LABEL = { labels: ["THREAT", "PHISHING", "SCAM"], points: 90 };
const SAFE_LABELS = ["TEAM MEETING", "PAYSLIP", "NEWSLETTER", "IT NOTICE", "CALENDAR INVITE", "STAFF MEMO", "TIMETABLE UPDATE"];
// Near-miss spellings of the safe pool — a threat wearing a disguise, catching
// players who pattern-match the word shape instead of actually reading it.
// Worth more, since it takes real attention to catch.
const DISGUISED_DANGER_LABELS = ["TEAM MEETNIG", "PAYSLIIP", "NEWSLETER", "CALENDAR INVITEE", "STAFF MEMOO"];
const DISGUISED_POINTS = 230;
const WRONG_SLASH_PENALTY = -70;
const BIG_HIT_THRESHOLD = 200;
const SLASH_HIT_RADIUS = 46;

function dangerGroupForTopic(topic: string) {
  const normalized = topic.toLowerCase();
  const found = DANGER_LABELS_BY_KEYWORD.find((entry) => normalized.includes(entry.match));
  return found ?? DEFAULT_DANGER_LABEL;
}

function pickRandom<T>(items: T[]) {
  return items[Math.floor(Math.random() * items.length)];
}

const BOMB_SEEN_KEY = "cyberaw3h-game-bomb-seen";
const VOICE_MUTED_KEY = "cyberaw3h-game-voice-muted";

// Spoken tutorial briefing — same idea as a mobile sports game's voiced
// coach tips: the on-screen banner text is also read aloud automatically,
// with a mute control that works as the "skip" control (once muted, no
// line speaks again until it's turned back on). Uses the browser's built-in
// speech synthesis, so it needs no audio files and no backend.
function isVoiceMuted() {
  if (typeof window === "undefined") return true;
  return window.localStorage.getItem(VOICE_MUTED_KEY) === "true";
}

function speakLine(text: string, opts: { interrupt?: boolean } = {}) {
  if (typeof window === "undefined" || isVoiceMuted()) return;
  const synth = window.speechSynthesis;
  if (!synth) return;
  if (opts.interrupt) synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 1.03;
  utterance.pitch = 1;
  synth.speak(utterance);
}

// One-time "here's something new" callouts — same idea as a match-3 game
// announcing a new obstacle type the first time it appears, so the ramp in
// difficulty reads as new content being introduced rather than the same
// level getting silently harder. Each shows once ever, checked in order from
// most to least specific so only one fires per level.
const NEW_FEATURE_BANNERS: Array<{ key: string; text: string; appliesTo: (pace: ReturnType<typeof getSquashPace>, isTutorialLevel: boolean) => boolean }> = [
  {
    key: "cyberaw3h-game-seen-triple",
    text: "New: three threats can be on screen at once",
    appliesTo: (pace) => pace.maxConcurrent >= 3
  },
  {
    key: "cyberaw3h-game-seen-multi",
    text: "New: more than one threat on screen now",
    appliesTo: (pace) => pace.maxConcurrent >= 2
  },
  {
    key: "cyberaw3h-game-seen-disguise",
    text: "New: some threats disguise as safe-looking words — read carefully",
    appliesTo: (_pace, isTutorialLevel) => !isTutorialLevel
  }
];

function pickNewFeatureBanner(pace: ReturnType<typeof getSquashPace>, isTutorialLevel: boolean) {
  if (typeof window === "undefined") return null;
  for (const entry of NEW_FEATURE_BANNERS) {
    if (!entry.appliesTo(pace, isTutorialLevel)) continue;
    if (window.localStorage.getItem(entry.key)) continue;
    return entry;
  }
  return null;
}

function getSquashPace(difficulty: string) {
  const d = difficulty.toUpperCase();
  if (d === "HARD" || d === "ADVANCED" || d === "CRITICAL" || d === "EXPERT") {
    return { maxConcurrent: 3, spawnMs: 850, durationMs: 1500, peakPx: 380, bombChance: 0.28 };
  }
  if (d === "MEDIUM" || d === "INTERMEDIATE") {
    return { maxConcurrent: 2, spawnMs: 1150, durationMs: 2000, peakPx: 340, bombChance: 0.22 };
  }
  return { maxConcurrent: 1, spawnMs: 1500, durationMs: 2700, peakPx: 300, bombChance: 0.15 };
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
  const targetCorrect = config.targetCorrect || 6;
  const totalTime = useRef(config.timeLimitSec);
  const pace = useMemo(() => getSquashPace(stage.difficulty), [stage.difficulty]);
  const isTutorialLevel = stage.levelNumber === 1;
  const isBombIntroLevel = stage.levelNumber === 2;
  const bombChance = isTutorialLevel ? 0 : pace.bombChance;

  const [correct, setCorrect] = useState(0);
  const [score, setScore] = useState(0);
  const [resolvedCount, setResolvedCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [mistakes, setMistakes] = useState<Array<Record<string, unknown>>>([]);
  const [timeLeft, setTimeLeft] = useState(config.timeLimitSec);
  const [objects, setObjects] = useState<SquashObject[]>([]);
  const [tearPieces, setTearPieces] = useState<TearPiece[]>([]);
  const [scorePopups, setScorePopups] = useState<ScorePopup[]>([]);
  const [usedHint, setUsedHint] = useState(false);
  const [streakBonus, setStreakBonus] = useState(false);
  const [screenFlash, setScreenFlash] = useState<"hit" | "miss" | null>(null);
  const [telemetryEvents, setTelemetryEvents] = useState<GameTelemetryEvent[]>([]);
  const [finished, setFinished] = useState<"PASSED" | "FAILED" | null>(null);
  const [finaleStars, setFinaleStars] = useState<number | undefined>(undefined);
  const [compromised, setCompromised] = useState(false);
  const [paused, setPaused] = useState(false);
  const [bombWarning, setBombWarning] = useState(false);
  const [tapFeedback, setTapFeedback] = useState<{ correct: boolean; text: string } | null>(null);
  const [newFeatureBanner, setNewFeatureBanner] = useState<string | null>(null);
  const [manualHelp, setManualHelp] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(() => isVoiceMuted());
  const [, forceTick] = useState(0);

  // Show a "new this level" callout at most once ever per feature, the first
  // time a level actually uses it — independent of the tutorial banner and
  // of the game timer, so it never blocks or pauses play.
  useEffect(() => {
    const banner = pickNewFeatureBanner(pace, isTutorialLevel);
    if (!banner) return;
    window.localStorage.setItem(banner.key, "true");
    setNewFeatureBanner(banner.text);
    speakLine(banner.text);
    const timeout = window.setTimeout(() => setNewFeatureBanner(null), 3500);
    return () => window.clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Spoken tutorial briefing, step by step — mirrors the on-screen banner.
  useEffect(() => {
    if (!isTutorialLevel || finishedRef.current) return;
    if (resolvedCount === 0) {
      speakLine("Slash the dangerous ones. Swipe across anything that looks risky.");
    } else if (resolvedCount === 1) {
      speakLine("Good. Now leave a genuine one alone — just let it fall.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTutorialLevel, resolvedCount]);

  function toggleVoice() {
    const next = !voiceMuted;
    setVoiceMuted(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(VOICE_MUTED_KEY, String(next));
      if (next) window.speechSynthesis?.cancel();
      else speakLine("Voice briefing on.", { interrupt: true });
    }
  }

  function triggerManualHelp() {
    setManualHelp(true);
    speakLine("Slash the dangerous ones. Let the genuine ones fall.", { interrupt: true });
    window.setTimeout(() => setManualHelp(false), 4000);
  }

  const startedAt = useRef(Date.now());
  const nextUidRef = useRef(0);
  const nextPopupUidRef = useRef(0);
  const finishedRef = useRef(false);
  const pausedRef = useRef(false);
  const correctRef = useRef(0);
  const scoreRef = useRef(0);
  const resolvedCountRef = useRef(0);
  const mistakesRef = useRef<Array<Record<string, unknown>>>([]);
  const telemetryRef = useRef<GameTelemetryEvent[]>([]);
  const streakRef = useRef(0);
  const timeLeftRef = useRef(config.timeLimitSec);
  const usedHintRef = useRef(false);
  const objectsRef = useRef<SquashObject[]>([]);
  const arenaRef = useRef<HTMLDivElement | null>(null);
  const isSlashingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const hitInStrokeRef = useRef<Set<number>>(new Set());
  const forcedBombDoneRef = useRef(false);

  useEffect(() => { objectsRef.current = objects; }, [objects]);
  useEffect(() => { pausedRef.current = paused; }, [paused]);

  // Stop any spoken line mid-sentence when this level unmounts (level
  // change, retry, or leaving the game) so voice never bleeds into
  // whatever loads next.
  useEffect(() => {
    return () => {
      if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    };
  }, []);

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

  // Flight loop — every object follows a launch-arc-fall path (a simple
  // parabola), driven by one shared frame loop instead of a fixed CSS
  // animation, so it reads as real arcade motion rather than a straight float.
  useEffect(() => {
    let raf: number;
    function loop() {
      if (!finishedRef.current && !pausedRef.current) {
        const now = performance.now();
        for (const obj of objectsRef.current) {
          if (obj.state !== "alive") continue;
          if ((now - obj.startedAt) / obj.durationMs >= 1) resolveObject(obj.uid, "miss");
        }
        forceTick((n) => n + 1);
      }
      raf = requestAnimationFrame(loop);
    }
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Spawner — mostly dangerous objects (slash for points), a rare genuine one
  // slips in while your hand is already moving (slash it by mistake and it
  // costs you), and past the tutorial level an occasional disguised threat
  // and an occasional bomb.
  useEffect(() => {
    const spawner = window.setInterval(() => {
      if (finishedRef.current || pausedRef.current) return;
      const alive = objectsRef.current.filter((o) => o.state === "alive");
      if (alive.length >= pace.maxConcurrent) return;

      if (isTutorialLevel && resolvedCountRef.current < 2) {
        if (alive.length > 0) return;
        const forceThreat = resolvedCountRef.current === 0;
        const group = dangerGroupForTopic(stage.topic);
        spawnObject({
          isThreat: forceThreat,
          isBomb: false,
          label: forceThreat ? pickRandom(group.labels) : pickRandom(SAFE_LABELS),
          points: forceThreat ? group.points : 0
        });
        return;
      }

      // Level 2 always introduces the bomb — left to a raw probability roll,
      // a short playthrough can easily never see it at all, which is exactly
      // what happened in testing. Guaranteed here instead of chance-based.
      if (isBombIntroLevel && !forcedBombDoneRef.current && resolvedCountRef.current >= 2) {
        forcedBombDoneRef.current = true;
        const seen = typeof window !== "undefined" && window.localStorage.getItem(BOMB_SEEN_KEY);
        if (!seen) {
          pausedRef.current = true;
          setPaused(true);
          setBombWarning(true);
        } else {
          spawnObject({ isThreat: true, isBomb: true, label: "", points: 0 });
        }
        return;
      }

      if (bombChance > 0 && Math.random() < bombChance) {
        const seen = typeof window !== "undefined" && window.localStorage.getItem(BOMB_SEEN_KEY);
        if (!seen) {
          pausedRef.current = true;
          setPaused(true);
          setBombWarning(true);
          return;
        }
        spawnObject({ isThreat: true, isBomb: true, label: "", points: 0 });
        return;
      }

      const isThreat = Math.random() < 0.78;
      if (!isThreat) {
        spawnObject({ isThreat: false, isBomb: false, label: pickRandom(SAFE_LABELS), points: 0 });
        return;
      }

      const disguised = Math.random() < 0.22;
      const group = dangerGroupForTopic(stage.topic);
      const label = disguised ? pickRandom(DISGUISED_DANGER_LABELS) : pickRandom(group.labels);
      spawnObject({ isThreat: true, isBomb: false, label, points: disguised ? DISGUISED_POINTS : group.points });
    }, pace.spawnMs);
    return () => window.clearInterval(spawner);
  }, [pace, bombChance, isTutorialLevel, isBombIntroLevel, stage.topic]);

  function spawnObject(opts: { isThreat: boolean; isBomb: boolean; label: string; points: number }) {
    const uid = nextUidRef.current++;
    const obj: SquashObject = {
      uid,
      label: opts.label,
      isThreat: opts.isThreat,
      isBomb: opts.isBomb,
      points: opts.points,
      state: "alive",
      x0: 22 + Math.random() * 56,
      driftPct: (Math.random() - 0.5) * 18,
      peakPx: pace.peakPx * (0.85 + Math.random() * 0.3),
      durationMs: pace.durationMs * (0.9 + Math.random() * 0.2),
      startedAt: performance.now(),
      frozenAt: null
    };
    setObjects((current) => [...current, obj]);
  }

  function dismissBombWarning() {
    if (typeof window !== "undefined") window.localStorage.setItem(BOMB_SEEN_KEY, "true");
    setBombWarning(false);
    pausedRef.current = false;
    setPaused(false);
    spawnObject({ isThreat: true, isBomb: true, label: "", points: 0 });
  }

  // Spoken bomb-intro warning — read the same line shown on screen.
  useEffect(() => {
    if (!bombWarning) return;
    speakLine(
      "Something's about to feel very urgent. If you slash the next one, it's an instant compromise. When something feels that urgent, don't touch it — just let it fall.",
      { interrupt: true }
    );
  }, [bombWarning]);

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
    const event = telemetryEvent("HINT_USED", stage.topic, "LOW", startedAt.current, {});
    telemetryRef.current = [...telemetryRef.current, event];
    setTelemetryEvents(telemetryRef.current);
  }

  function objectPosition(obj: SquashObject) {
    const anchor = obj.frozenAt ?? performance.now();
    const t = Math.min(1, Math.max(0, (anchor - obj.startedAt) / obj.durationMs));
    const y = 4 * obj.peakPx * t * (1 - t);
    const x = obj.x0 + obj.driftPct * t;
    return { x, y };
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
        clientScore: Math.max(0, scoreRef.current + timeLeftRef.current * 4 - (opts.compromised ? 300 : 0)),
        movesUsed: resolvedCountRef.current,
        timeTaken,
        boostersUsed: usedHintRef.current ? ["ANALYST_HINT"] : [],
        mistakes: finalMistakes,
        telemetryEvents: [...finalTelemetry, completionEvent]
      });
    }, opts.compromised ? 2200 : 1600);
  }

  function spawnScorePopup(x: number, y: number, points: number, positive: boolean) {
    const uid = nextPopupUidRef.current++;
    setScorePopups((current) => [...current, { uid, x, y, points, positive }]);
    window.setTimeout(() => setScorePopups((c) => c.filter((p) => p.uid !== uid)), 650);
  }

  function resolveObject(uid: number, cause: "slash" | "miss") {
    if (finishedRef.current) return;
    const target = objectsRef.current.find((o) => o.uid === uid);
    if (!target || target.state !== "alive") return;
    const frozenAt = performance.now();
    const pos = objectPosition(target);

    if (target.isBomb) {
      if (cause === "slash") {
        setObjects((current) => current.map((o) => (o.uid === uid ? { ...o, state: "bomb-hit", frozenAt } : o)));
        window.setTimeout(() => setObjects((c) => c.filter((o) => o.uid !== uid)), 480);
        finish("FAILED", { compromised: true });
      } else {
        setObjects((current) => current.filter((o) => o.uid !== uid));
      }
      return;
    }

    // A dangerous object is correctly handled by slashing it; a genuine one is
    // correctly handled by leaving it alone and letting it fall.
    const wasCorrect = cause === "slash" ? target.isThreat : !target.isThreat;
    const bigHit = wasCorrect && target.points >= BIG_HIT_THRESHOLD;

    if (cause === "slash") {
      if (wasCorrect) {
        setTearPieces((current) => [...current, { uid, x: pos.x, y: pos.y, big: bigHit }]);
        window.setTimeout(() => setTearPieces((c) => c.filter((p) => p.uid !== uid)), bigHit ? 520 : 380);
        spawnScorePopup(pos.x, pos.y, target.points, true);
      } else {
        spawnScorePopup(pos.x, pos.y, WRONG_SLASH_PENALTY, false);
      }
      setTapFeedback({
        correct: wasCorrect,
        text: wasCorrect ? "Correctly flagged as a threat" : "That one was genuine — no action needed"
      });
      window.setTimeout(() => setTapFeedback(null), 1400);
      setObjects((current) => current.map((o) => (o.uid === uid ? { ...o, state: wasCorrect ? "hit-correct" : "hit-wrong", frozenAt } : o)));
      window.setTimeout(() => setObjects((c) => c.filter((o) => o.uid !== uid)), 340);
    } else {
      setObjects((current) => current.filter((o) => o.uid !== uid));
    }

    resolvedCountRef.current += 1;
    setResolvedCount(resolvedCountRef.current);

    const decisionEvent = telemetryEvent(
      wasCorrect ? "SECURE_CHOICE_SELECTED" : target.isThreat ? "WARNING_IGNORED" : "RISKY_CHOICE_SELECTED",
      stage.topic,
      wasCorrect ? "LOW" : target.isThreat ? "HIGH" : "MEDIUM",
      startedAt.current,
      { label: target.label, points: target.points, expected: target.isThreat ? "SLASH" : "LEAVE", selected: cause === "slash" ? "SLASH" : "LEAVE" }
    );
    telemetryRef.current = [...telemetryRef.current, decisionEvent];
    setTelemetryEvents(telemetryRef.current);

    if (wasCorrect) {
      correctRef.current += 1;
      setCorrect(correctRef.current);
      streakRef.current += 1;
      setStreak(streakRef.current);
      if (cause === "slash") {
        scoreRef.current = Math.max(0, scoreRef.current + target.points);
        setScore(scoreRef.current);
        playSquash();
        triggerFlash(bigHit ? "hit" : "hit");
      }
    } else {
      streakRef.current = 0;
      setStreak(0);
      mistakesRef.current = [
        ...mistakesRef.current,
        { type: "TRIAGE_MISS", label: target.label, expected: target.isThreat ? "SLASH" : "LEAVE", selected: cause === "slash" ? "SLASH" : "LEAVE" }
      ];
      setMistakes(mistakesRef.current);
      if (cause === "slash") {
        scoreRef.current = Math.max(0, scoreRef.current + WRONG_SLASH_PENALTY);
        setScore(scoreRef.current);
        triggerFlash("miss");
      }
    }

    if (correctRef.current >= targetCorrect) finish("PASSED");
  }

  // Swipe/slash tracking — one continuous stroke across the arena can hit
  // several objects in a row, the same way one Fruit Ninja swipe chains fruit.
  // A stroke with almost no movement still resolves as a plain tap on
  // whatever it landed on, so a simple click/tap keeps working too.
  function distanceToSegment(p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lengthSq = dx * dx + dy * dy;
    const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq));
    const projX = a.x + t * dx;
    const projY = a.y + t * dy;
    return Math.hypot(p.x - projX, p.y - projY);
  }

  function checkSlashSegment(from: { x: number; y: number }, to: { x: number; y: number }) {
    const rect = arenaRef.current?.getBoundingClientRect();
    if (!rect) return;
    for (const obj of objectsRef.current) {
      if (obj.state !== "alive" || hitInStrokeRef.current.has(obj.uid)) continue;
      const pos = objectPosition(obj);
      const center = {
        x: rect.left + (pos.x / 100) * rect.width,
        y: rect.top + rect.height - (pos.y - 20)
      };
      if (distanceToSegment(center, from, to) <= SLASH_HIT_RADIUS) {
        hitInStrokeRef.current.add(obj.uid);
        resolveObject(obj.uid, "slash");
      }
    }
  }

  function handleArenaPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (finishedRef.current || pausedRef.current) return;
    isSlashingRef.current = true;
    hitInStrokeRef.current = new Set();
    const point = { x: e.clientX, y: e.clientY };
    lastPointRef.current = point;
    checkSlashSegment(point, point);
  }

  function handleArenaPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!isSlashingRef.current || !lastPointRef.current) return;
    const point = { x: e.clientX, y: e.clientY };
    checkSlashSegment(lastPointRef.current, point);
    lastPointRef.current = point;
  }

  function endSlash() {
    isSlashingRef.current = false;
    lastPointRef.current = null;
  }

  return (
    <div className="cyber-ops-surface squash-mode">
      {/* ── Arena — the whole screen is the game ── */}
      <div
        aria-label="Slash the dangerous ones, leave the genuine ones to fall"
        className="squash-arena"
        onPointerCancel={endSlash}
        onPointerDown={handleArenaPointerDown}
        onPointerLeave={endSlash}
        onPointerMove={handleArenaPointerMove}
        onPointerUp={endSlash}
        ref={arenaRef}
      >
        {screenFlash ? (
          <div className={`cyber-screen-flash is-${screenFlash}`} aria-hidden="true" />
        ) : null}

        {/* Compact stat overlay, not a separate section */}
        <div className={`squash-hud-bar ${timerDanger ? "is-danger" : ""}`}>
          <div className="squash-hud-timer">
            <svg viewBox="0 0 90 90" width="30" height="30" aria-label={`${timeLeft} seconds remaining`}>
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
            <span className={timerDanger ? "is-danger" : ""}>{timeLeft}s</span>
          </div>
          <span className="squash-hud-stat">⭐ {score}</span>
          <span className="squash-hud-stat">🎯 {correct}/{targetCorrect}</span>
          {streak >= 2 ? <span className="squash-hud-stat is-streak">🔥×{streak}</span> : null}
          <span className="squash-hud-stat squash-hud-stat-end">⚠ {mistakes.length}</span>
        </div>

        {showTutorialBanner ? (
          <div className="squash-tutorial-banner" aria-live="polite">
            {resolvedCount === 0 ? "Slash the dangerous ones" : "Genuine one — just let it fall"}
          </div>
        ) : manualHelp ? (
          <div className="squash-tutorial-banner" aria-live="polite">
            Slash the dangerous ones · Let genuine ones fall
          </div>
        ) : newFeatureBanner ? (
          <div className="squash-tutorial-banner is-feature" aria-live="polite">
            {newFeatureBanner}
          </div>
        ) : (
          <div className="squash-tutorial-banner is-baseline" aria-live="polite">
            Slash the dangerous ones · let genuine ones fall
          </div>
        )}

        {tapFeedback ? (
          <div className={`squash-tap-feedback ${tapFeedback.correct ? "is-correct" : "is-wrong"}`} aria-live="polite">
            {tapFeedback.correct ? "✓ " : "✗ "}{tapFeedback.text}
          </div>
        ) : null}

        {objects.map((obj) => {
          const pos = objectPosition(obj);
          const isGuided = showTutorialBanner && obj.state === "alive";
          if (obj.isBomb) {
            return (
              <div
                key={obj.uid}
                aria-hidden="true"
                className={`squash-bomb-object is-${obj.state}`}
                style={{ left: `${pos.x}%`, bottom: `${pos.y - 20}px` }}
              >
                <span aria-hidden="true">!</span>
              </div>
            );
          }
          return (
            <div
              key={obj.uid}
              aria-hidden="true"
              className={`squash-object is-${obj.state} ${isGuided ? "is-guided" : ""}`}
              style={{ left: `${pos.x}%`, bottom: `${pos.y - 20}px` }}
            >
              {isGuided ? (
                <span className="squash-guide-tag" aria-hidden="true">
                  {obj.isThreat ? "👉 SLASH THIS" : "✋ LEAVE THIS"}
                </span>
              ) : null}
              {obj.label}
            </div>
          );
        })}

        {tearPieces.map((piece) => (
          <span
            key={piece.uid}
            aria-hidden="true"
            className={`squash-tear-effect ${piece.big ? "is-big" : ""}`}
            style={{ left: `${piece.x}%`, bottom: `${piece.y - 20}px` }}
          >
            <i className="tear-left" />
            <i className="tear-right" />
          </span>
        ))}

        {scorePopups.map((popup) => (
          <span
            key={popup.uid}
            aria-hidden="true"
            className={`squash-score-popup ${popup.positive ? "is-positive" : "is-negative"}`}
            style={{ left: `${popup.x}%`, bottom: `${popup.y - 20}px` }}
          >
            {popup.positive ? "+" : ""}{popup.points}
          </span>
        ))}

        {objects.length === 0 && !finished && !bombWarning ? (
          <div className="squash-arena-empty">Get ready…</div>
        ) : null}

        {effectivePowerMovesUnlocked ? (
          <button
            className="squash-hint-fab"
            disabled={usedHint}
            onClick={activateHint}
            onPointerDown={(e) => e.stopPropagation()}
            type="button"
          >
            🔍
          </button>
        ) : null}

        <button
          className="squash-help-fab"
          onClick={triggerManualHelp}
          onPointerDown={(e) => e.stopPropagation()}
          type="button"
          aria-label="How to play"
        >
          ❓
        </button>

        <button
          className="squash-voice-fab"
          onClick={toggleVoice}
          onPointerDown={(e) => e.stopPropagation()}
          type="button"
          aria-label={voiceMuted ? "Turn voice briefing on" : "Turn voice briefing off — skips spoken tips"}
        >
          {voiceMuted ? "🔇" : "🔊"}
        </button>

        {streakBonus ? (
          <div className="streak-bonus-toast" aria-live="polite">🔥 Streak Bonus — Analyst Hint revealed!</div>
        ) : null}

        {bombWarning ? (
          <div className="squash-bomb-warning" role="alertdialog" aria-live="assertive">
            <span className="squash-bomb-icon" aria-hidden="true">⚠️</span>
            <strong>Something's about to feel very urgent.</strong>
            <p>If you slash the next one, it's an instant compromise. When something feels that urgent — don't touch it. Just let it fall.</p>
            <button onClick={dismissBombWarning} onPointerDown={(e) => e.stopPropagation()} type="button">Got it</button>
          </div>
        ) : null}

        {finished ? <MissionFinale outcome={finished} stars={finaleStars} compromised={compromised} /> : null}
      </div>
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
        {compromised ? "😅 You've Been Compromised!" : outcome === "PASSED" ? "MISSION CLEARED" : "MISSION FAILED"}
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
            ? "That one got you — happens to the best of us. Try again?"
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
