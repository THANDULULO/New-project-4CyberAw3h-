import { type PointerEvent as ReactPointerEvent, useEffect, useMemo, useRef, useState } from "react";
import { type GameStage } from "../lib/api";
import {
  type CallResponseOption,
  type CyberWordPuzzle,
  type DefenseResourceType,
  type DefenseThreat,
  type GameTelemetryEvent,
  type Match3Result,
  type MysteryCard,
  type SequenceStep,
  type SortAction,
  type TriageScenario,
  DEFENSE_RESOURCES,
  getCallScripts,
  getCrossTopicStepPool,
  getCyberWordPuzzles,
  getDefenseThreats,
  getEffectiveGameMode,
  getMissionConfig,
  getSequenceStepPool,
  getSortRequests,
  getTriageScenarioPool,
  inferGameBehaviorArea,
  isVoiceMuted,
  seededBool,
  seededShuffle,
  setVoiceMuted as persistVoiceMuted
} from "./gameTypes";
import { playCompromised, playCorrect, playMissionClear, playMissionFail, playSquash, playStreakHit, playWrong } from "./gameAudio.js";

export function CyberGameEngine({
  stage,
  onComplete,
  powerMovesUnlocked,
  allStages,
  seed
}: {
  stage: GameStage;
  onComplete: (result: Match3Result) => void;
  powerMovesUnlocked: boolean;
  // The full level list, when the caller has it — lets Sequence mode draw
  // its step-chain from every stage sharing this one's topic instead of
  // only ever using this exact stage's own fixed seeded content, and lets
  // getEffectiveGameMode decide whether a phishing-topic level qualifies
  // for Compare mode.
  allStages?: GameStage[];
  // The per-session seed startGameSession already returns
  // (`${session.id}:${stage.id}`). Threaded down so each mission's content
  // draw — which scripts/threats/requests/chain a playthrough actually
  // uses — varies per attempt instead of everyone drawing from the same
  // front slice of a Math.random() shuffle every time.
  seed?: string;
}) {
  const assistActive = !stage.relatedQuizPassed;
  const config = useMemo(() => getMissionConfig(stage, { assistActive }), [stage, assistActive]);
  // One arcade minigame per zone, derived from that zone's own seeded
  // content — see getEffectiveGameMode in gameTypes.ts, which is also what
  // every pre-level briefing screen in GameLandingPage.tsx calls, so what's
  // described before a level always matches what actually loads.
  const effectiveMode = useMemo(() => getEffectiveGameMode(stage, allStages), [stage, allStages]);

  if (effectiveMode === "TRIAGE") {
    return (
      <TriageMission
        allStages={allStages}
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
        allStages={allStages}
        assistActive={assistActive}
        onComplete={onComplete}
        powerMovesUnlocked={powerMovesUnlocked}
        seed={seed}
        stage={stage}
      />
    );
  }

  if (effectiveMode === "COMPARE") {
    return (
      <CompareMission
        allStages={allStages}
        assistActive={assistActive}
        onComplete={onComplete}
        powerMovesUnlocked={powerMovesUnlocked}
        seed={seed}
        stage={stage}
      />
    );
  }

  if (effectiveMode === "MAZE") {
    return (
      <MazeMission
        allStages={allStages}
        assistActive={assistActive}
        onComplete={onComplete}
        powerMovesUnlocked={powerMovesUnlocked}
        seed={seed}
        stage={stage}
      />
    );
  }

  if (effectiveMode === "CALL") {
    return (
      <CallMission
        assistActive={assistActive}
        onComplete={onComplete}
        powerMovesUnlocked={powerMovesUnlocked}
        seed={seed}
        stage={stage}
      />
    );
  }

  if (effectiveMode === "COMMAND") {
    return (
      <CommandCenterMission
        assistActive={assistActive}
        onComplete={onComplete}
        powerMovesUnlocked={powerMovesUnlocked}
        seed={seed}
        stage={stage}
      />
    );
  }

  if (effectiveMode === "SORT") {
    return (
      <SortMission
        assistActive={assistActive}
        onComplete={onComplete}
        powerMovesUnlocked={powerMovesUnlocked}
        seed={seed}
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
// A finger is a blunter instrument than a mouse cursor — a touch swipe gets
// a bigger forgiveness radius so a real slash-through on a phone reliably
// registers instead of "just missing" objects the way a precise cursor
// wouldn't.
const SLASH_HIT_RADIUS = 46;
const TOUCH_SLASH_HIT_RADIUS = 68;

function dangerGroupForTopic(topic: string) {
  const normalized = topic.toLowerCase();
  const found = DANGER_LABELS_BY_KEYWORD.find((entry) => normalized.includes(entry.match));
  return found ?? DEFAULT_DANGER_LABEL;
}

function pickRandom<T>(items: T[]) {
  return items[Math.floor(Math.random() * items.length)];
}

const BOMB_SEEN_KEY = "cyberaw3h-game-bomb-seen";

// Spoken tutorial briefing — same idea as a mobile sports game's voiced
// coach tips: the on-screen banner text is also read aloud automatically,
// with a mute control that works as the "skip" control (once muted, no
// line speaks again until it's turned back on). Uses the browser's built-in
// speech synthesis, so it needs no audio files and no backend. The mute
// setting itself lives in gameTypes.ts — see isVoiceMuted there — so the
// in-game menu can read/toggle the same setting without this lazy-loaded
// module.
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

// Difficulty now ramps off the level number itself, not the stage's seeded
// difficulty string — that string doesn't reliably climb level to level, so
// tying pace to it could make level 6 easier than level 4. Levels are
// zone-local (a Squash zone's own level 1, 2, 3…), so this ramps from the
// zone's first level.
function getSquashPace(levelNumber: number) {
  const order = Math.max(0, Math.floor((levelNumber - 1) / 2));
  return {
    maxConcurrent: Math.min(3, 1 + Math.floor(order / 2)),
    spawnMs: Math.max(750, 1500 - order * 130),
    durationMs: Math.max(1350, 2700 - order * 220),
    peakPx: Math.min(400, 300 + order * 18),
    bombChance: Math.min(0.32, 0.12 + order * 0.035)
  };
}

function TriageMission({
  stage,
  onComplete,
  powerMovesUnlocked,
  assistActive,
  allStages
}: {
  stage: GameStage;
  onComplete: (result: Match3Result) => void;
  powerMovesUnlocked: boolean;
  assistActive: boolean;
  allStages?: GameStage[];
}) {
  const effectivePowerMovesUnlocked = powerMovesUnlocked || assistActive;
  const config = useMemo(() => getMissionConfig(stage, { assistActive }), [stage, assistActive]);
  const targetCorrect = config.targetCorrect || 6;
  const totalTime = useRef(config.timeLimitSec);
  const pace = useMemo(() => getSquashPace(stage.levelNumber), [stage.levelNumber]);
  // Real, hand-written scenario subject lines (with genuine lookalike-domain
  // tricks baked into the clue) instead of a handful of generic keywords —
  // when there's enough seeded content for this topic to draw from without
  // repeating constantly. Falls back to the original synthetic word pools
  // below when a topic has too little seeded content (hasRichPool false).
  const scenarioPool = useMemo(() => getTriageScenarioPool(stage, allStages), [stage, allStages]);
  const hasRichPool = scenarioPool.length >= 6;
  // Level numbers are zone-local — a Squash zone's own level 1 is its
  // tutorial, level 2 is where the bomb hazard is guaranteed introduced.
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
  const [tutorialDismissed, setTutorialDismissed] = useState(false);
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
    persistVoiceMuted(next);
    if (typeof window !== "undefined") {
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
  const lastPointerTypeRef = useRef<string>("mouse");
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
          spawnObject({ isThreat: true, isBomb: true, label: pickRandom(dangerGroupForTopic(stage.topic).labels), points: 0 });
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
        spawnObject({ isThreat: true, isBomb: true, label: pickRandom(dangerGroupForTopic(stage.topic).labels), points: 0 });
        return;
      }

      if (hasRichPool) {
        const scenario = pickRandom(scenarioPool);
        const group = dangerGroupForTopic(stage.topic);
        spawnObject({
          isThreat: scenario.isThreat,
          isBomb: false,
          label: scenario.subject,
          points: scenario.isThreat ? group.points : 0
        });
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
  }, [pace, bombChance, isTutorialLevel, isBombIntroLevel, stage.topic, hasRichPool, scenarioPool]);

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
    spawnObject({ isThreat: true, isBomb: true, label: pickRandom(dangerGroupForTopic(stage.topic).labels), points: 0 });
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
  const showTutorialBanner = isTutorialLevel && resolvedCount < 2 && !finished && !tutorialDismissed;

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
      const radius = lastPointerTypeRef.current === "touch" ? TOUCH_SLASH_HIT_RADIUS : SLASH_HIT_RADIUS;
      if (distanceToSegment(center, from, to) <= radius) {
        hitInStrokeRef.current.add(obj.uid);
        resolveObject(obj.uid, "slash");
      }
    }
  }

  function handleArenaPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    e.preventDefault();
    if (finishedRef.current || pausedRef.current) return;
    lastPointerTypeRef.current = e.pointerType;
    isSlashingRef.current = true;
    hitInStrokeRef.current = new Set();
    const point = { x: e.clientX, y: e.clientY };
    lastPointRef.current = point;
    checkSlashSegment(point, point);
  }

  // A finger touching a phone screen IS the "blade is active" signal, so
  // touch only slashes while actually down. A mouse/trackpad has no such
  // contact signal — requiring a held button there makes it feel like
  // click-and-drag-to-select rather than a swipe, which is why this read as
  // "not playable" on a PC. So for mouse/pen, just gliding the cursor (or a
  // finger across a trackpad, which reports as a mouse pointer) slashes on
  // its own, no button needed — same as Fruit Ninja on desktop.
  function handleArenaPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (finishedRef.current || pausedRef.current) return;
    const isHoverCapable = e.pointerType === "mouse" || e.pointerType === "pen";
    if (!isSlashingRef.current && !isHoverCapable) return;
    lastPointerTypeRef.current = e.pointerType;
    const point = { x: e.clientX, y: e.clientY };
    if (!lastPointRef.current) {
      lastPointRef.current = point;
      return;
    }
    e.preventDefault();
    checkSlashSegment(lastPointRef.current, point);
    lastPointRef.current = point;
  }

  function endStroke(e: ReactPointerEvent<HTMLDivElement>) {
    isSlashingRef.current = false;
    // Lifting a touch ends the trail; releasing a mouse button doesn't —
    // the hover-blade keeps following the cursor.
    if (e.pointerType === "touch") lastPointRef.current = null;
  }

  function handleArenaPointerLeave() {
    isSlashingRef.current = false;
    lastPointRef.current = null;
  }

  return (
    <div className="cyber-ops-surface squash-mode">
      {/* ── Arena — the whole screen is the game ── */}
      <div
        aria-label="Slash the dangerous ones, leave the genuine ones to fall"
        className="squash-arena"
        onPointerCancel={endStroke}
        onPointerDown={handleArenaPointerDown}
        onPointerLeave={handleArenaPointerLeave}
        onPointerMove={handleArenaPointerMove}
        onPointerUp={endStroke}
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
            <span>{resolvedCount === 0 ? "Slash the dangerous ones" : "Genuine one — just let it fall"}</span>
            <button aria-label="Skip this tutorial tip" className="tutorial-skip-btn" onClick={() => setTutorialDismissed(true)} type="button">
              Skip ✕
            </button>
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
          return (
            <div
              key={obj.uid}
              aria-hidden="true"
              className={`squash-object ${obj.isBomb ? "is-bomb" : ""} is-${obj.state} ${isGuided ? "is-guided" : ""}`}
              style={{ left: `${pos.x}%`, bottom: `${pos.y - 20}px` }}
            >
              {/* The bomb is deliberately made to look like every other
                  threat card — the only tell is this small red wire in the
                  corner, so spotting it takes the same "read before you
                  slash" habit as catching a disguised threat. */}
              {obj.isBomb ? <span className="bomb-wire" aria-hidden="true" /> : null}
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
  assistActive,
  allStages,
  seed
}: {
  stage: GameStage;
  onComplete: (result: Match3Result) => void;
  powerMovesUnlocked: boolean;
  assistActive: boolean;
  allStages?: GameStage[];
  seed?: string;
}) {
  const effectivePowerMovesUnlocked = powerMovesUnlocked || assistActive;
  // Levels are zone-local — lives tighten as a Sequence zone progresses,
  // same gradual-ramp idea as the Squash pace.
  const seqOrder = Math.max(0, Math.floor((stage.levelNumber - 1) / 2));
  const maxMistakes = Math.max(2, (assistActive ? 4 : 3) - Math.floor(seqOrder / 2));
  // Drawn from every stage sharing this topic, not just this exact stage —
  // otherwise two users on "the same level" would always see the identical
  // fixed chain and could just copy each other's answers. Keyed off the
  // per-session seed so the draw differs attempt to attempt, not just
  // display order.
  const steps = useMemo(() => getSequenceStepPool(stage, allStages, seed), [stage, allStages, seed]);
  const shuffledSteps = useMemo(
    () => (seed ? seededShuffle(steps, `${seed}:order`) : shuffle(steps)),
    [steps, seed]
  );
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
  const finishedRef = useRef(false);

  // What makes a Sequence zone tense: the chain is on a clock, not just on
  // lives — same pressure Squash zones get from falling objects, so it
  // feels like it's racing something, not just untimed quiz cards. Tightens
  // as the zone progresses.
  const seqTotalTime = Math.max(24, 50 - seqOrder * 5);
  const [timeLeft, setTimeLeft] = useState(seqTotalTime);
  const timeLeftRef = useRef(seqTotalTime);

  // A clean run of correct picks builds a streak, same reward loop as
  // Squash's streak bonus — reach 3 in a row and the next step reveals
  // itself for free, so playing well earns the assist rather than it being
  // handed out for free from the start.
  const [streak, setStreak] = useState(0);
  const streakRef = useRef(0);
  const [streakBonus, setStreakBonus] = useState(false);
  const maxStreakRef = useRef(0);

  // Level numbers are zone-local — a Sequence zone's own level 1 carries
  // this mode's own spoken-and-written tutorial, same idea as Squash's.
  const isTutorialLevel = stage.levelNumber === 1;
  const [tutorialDismissed, setTutorialDismissed] = useState(false);
  const showSeqTutorial = isTutorialLevel && selected.length === 0 && mistakes.length === 0 && !tutorialDismissed;

  useEffect(() => {
    if (!isTutorialLevel) return;
    speakLine(
      "Tap the response steps in the order they belong. A wrong tap costs a life — get the order right to clear the chain."
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (finishedRef.current) return;
      timeLeftRef.current = Math.max(0, timeLeftRef.current - 1);
      setTimeLeft(timeLeftRef.current);
      if (timeLeftRef.current <= 0) finishRef.current("FAILED");
    }, 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (streak === 3 && !usedHint && !finishedRef.current) {
      setUsedHint(true);
      setStreakBonus(true);
      playStreakHit();
      window.setTimeout(() => setStreakBonus(false), 1800);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streak]);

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
    if (finishedRef.current) return;
    finishedRef.current = true;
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
        clientScore: Math.max(
          0,
          selectedCount * 240 + 420 - timeTaken * 4 - finalMistakes.length * 120 + maxStreakRef.current * 25
        ),
        movesUsed: selectedCount + finalMistakes.length,
        timeTaken,
        boostersUsed: usedHint ? ["SEQUENCE_HINT"] : [],
        mistakes: finalMistakes,
        telemetryEvents: [...finalTelemetry, completionEvent]
      });
    }, 1600);
  }

  // The countdown timer's interval was set up once on mount, so its
  // callback would otherwise keep calling that mount-time `finish` closure
  // forever — one that only ever sees the empty starting mistakes/selected
  // state. Routing the call through a ref that's kept pointed at the
  // latest `finish` (recreated every render with fresh state) keeps a
  // time-out failure reporting the real progress made, not zeroes.
  const finishRef = useRef(finish);
  finishRef.current = finish;

  function choose(step: SequenceStep) {
    if (finished || selected.some((item) => item.id === step.id)) return;

    if (step.id !== expected?.id) {
      setShakingId(step.id);
      window.setTimeout(() => setShakingId(null), 520);
      triggerFlash("miss");
      streakRef.current = 0;
      setStreak(0);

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
    streakRef.current += 1;
    maxStreakRef.current = Math.max(maxStreakRef.current, streakRef.current);
    setStreak(streakRef.current);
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

        <div className={`seq-hud-timer ${timeLeft <= 10 ? "is-danger" : ""}`}>
          <span className="kicker">Time</span>
          <strong>{timeLeft}s</strong>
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
          {streak >= 2 ? <span className="seq-streak-pip">🔥×{streak}</span> : null}
        </div>

        {usedHint || (!effectivePowerMovesUnlocked && mistakes.length > 0) ? (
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

      {showSeqTutorial ? (
        <TutorialBanner
          onSkip={() => setTutorialDismissed(true)}
          text="Tap the response steps in the correct order · a wrong tap costs a life"
        />
      ) : null}

      {streakBonus ? (
        <div className="streak-bonus-toast" aria-live="polite">🔥 Streak Bonus — Next Step revealed!</div>
      ) : null}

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

// Shared across every mechanic's level-1 tutorial banner — adds an explicit,
// visible way to dismiss it (previously it only disappeared once the player
// had already acted once or twice, with no direct "I've got it" control).
function TutorialBanner({ text, onSkip }: { text: string; onSkip: () => void }) {
  return (
    <div className="seq-tutorial-banner" aria-live="polite">
      <span>{text}</span>
      <button aria-label="Skip this tutorial tip" className="tutorial-skip-btn" onClick={onSkip} type="button">
        Skip ✕
      </button>
    </div>
  );
}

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

/* ─── BREACH MAZE (Ghost Protocol) ───────────────────────────── */

type MazeJunction = {
  key: string;
  correctId: string;
  doors: SequenceStep[];
};

function buildMazeJunctions(
  path: SequenceStep[],
  decoyPool: SequenceStep[],
  doorCount: number,
  seed?: string
): MazeJunction[] {
  const decoys = seed ? seededShuffle(decoyPool, `${seed}:decoys`) : shuffle(decoyPool);
  let decoyCursor = 0;

  return path.map((step, index) => {
    const needed = Math.max(0, doorCount - 1);
    const picked: SequenceStep[] = [];
    while (picked.length < needed && decoys.length > 0) {
      const candidate = decoys[decoyCursor % decoys.length];
      decoyCursor += 1;
      if (candidate.id !== step.id && !picked.some((d) => d.id === candidate.id)) picked.push(candidate);
      if (decoyCursor > decoys.length * 2) break; // avoid an infinite loop on a tiny pool
    }
    const doors = [step, ...picked];
    return {
      key: `${step.id}-${index}`,
      correctId: step.id,
      doors: seed ? seededShuffle(doors, `${seed}:junction-${index}`) : shuffle(doors)
    };
  });
}

function MazeMission({
  stage,
  onComplete,
  powerMovesUnlocked,
  assistActive,
  allStages,
  seed
}: {
  stage: GameStage;
  onComplete: (result: Match3Result) => void;
  powerMovesUnlocked: boolean;
  assistActive: boolean;
  allStages?: GameStage[];
  seed?: string;
}) {
  const effectivePowerMovesUnlocked = powerMovesUnlocked || assistActive;
  // Levels are zone-local, so a zone's own level 1 is the easiest — a short
  // corridor, generous time, only 2 doors per junction. Deeper levels add
  // doors, tighten the clock, and make a wrong turn cost more time.
  const zoneOrder = Math.max(0, stage.levelNumber - 1);
  const totalTime = Math.max(35, 75 - zoneOrder * 6);
  const doorCount = Math.min(4, 2 + Math.floor(zoneOrder / 2));
  const wrongPenaltySec = Math.min(12, 5 + Math.floor(zoneOrder / 2));

  const path = useMemo(() => getSequenceStepPool(stage, allStages, seed), [stage, allStages, seed]);
  const decoyPool = useMemo(() => getCrossTopicStepPool(stage, allStages), [stage, allStages]);
  const junctions = useMemo(
    () => buildMazeJunctions(path, decoyPool, doorCount, seed),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stage, seed]
  );

  const [junctionIndex, setJunctionIndex] = useState(0);
  const [mistakes, setMistakes] = useState<Array<Record<string, unknown>>>([]);
  const [streak, setStreak] = useState(0);
  const [streakBonus, setStreakBonus] = useState(false);
  const [wrongDoorId, setWrongDoorId] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [screenFlash, setScreenFlash] = useState<"hit" | "miss" | null>(null);
  const [telemetryEvents, setTelemetryEvents] = useState<GameTelemetryEvent[]>([]);
  const [finished, setFinished] = useState<"PASSED" | "FAILED" | null>(null);
  const [finaleStars, setFinaleStars] = useState<number | undefined>(undefined);
  const [timeLeft, setTimeLeft] = useState(totalTime);
  const [usedHint, setUsedHint] = useState(false);
  const startedAt = useRef(Date.now());
  const finishedRef = useRef(false);
  const junction = junctions[junctionIndex];

  const isTutorialLevel = stage.levelNumber === 1;
  const [tutorialDismissed, setTutorialDismissed] = useState(false);
  const showTutorial = isTutorialLevel && junctionIndex === 0 && mistakes.length === 0 && !tutorialDismissed;

  useEffect(() => {
    speakLine(
      "You're inside a compromised network. Pick the right protocol at each junction to clear a path to the exit before the clock runs out. A wrong door costs you time, not the run — so choose fast, but choose right."
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function triggerFlash(type: "hit" | "miss") {
    setScreenFlash(type);
    if (type === "hit") playCorrect(); else playWrong();
    window.setTimeout(() => setScreenFlash(null), 480);
  }

  function finish(
    outcome: "PASSED" | "FAILED",
    finalMistakes = mistakes,
    finalTelemetry = telemetryEvents,
    finalJunctionIndex = junctionIndex
  ) {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const stars = outcome === "FAILED" ? 0 : finalMistakes.length === 0 ? 3 : finalMistakes.length <= 2 ? 2 : 1;
    setFinished(outcome);
    setFinaleStars(stars);
    if (outcome === "PASSED") playMissionClear(); else playMissionFail();
    const completionEvent = telemetryEvent(
      outcome === "PASSED" ? "OBJECTIVE_COMPLETED" : "OBJECTIVE_FAILED",
      stage.topic,
      outcome === "PASSED" ? "LOW" : "MEDIUM",
      startedAt.current,
      { junctionsCleared: finalJunctionIndex, mistakes: finalMistakes.length }
    );
    window.setTimeout(() => {
      const timeTaken = Math.round((Date.now() - startedAt.current) / 1000);
      onComplete({
        outcome,
        clientScore: Math.max(0, finalJunctionIndex * 200 + timeLeft * 4 - finalMistakes.length * 60),
        movesUsed: finalJunctionIndex + finalMistakes.length,
        timeTaken,
        boostersUsed: usedHint ? ["READ_TIME_BONUS"] : [],
        mistakes: finalMistakes,
        telemetryEvents: [...finalTelemetry, completionEvent]
      });
    }, 1600);
  }

  const finishRef = useRef(finish);
  finishRef.current = finish;

  // The countdown timer's effect was set up once on mount, so its callback
  // would otherwise keep calling that mount-time `finish` closure — routing
  // through finishRef keeps a time-out failure reporting real progress
  // (same pattern as Sequence and Compare mode).
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (finishedRef.current) return;
      setTimeLeft((t) => {
        if (t <= 1) {
          window.clearInterval(timer);
          finishRef.current("FAILED");
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (streak === 3 && !usedHint && !finishedRef.current) {
      grantTimeBonus();
      setStreakBonus(true);
      playStreakHit();
      window.setTimeout(() => setStreakBonus(false), 1800);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streak]);

  function grantTimeBonus() {
    if (usedHint || locked) return;
    setUsedHint(true);
    setTimeLeft((t) => t + 8);
  }

  function chooseDoor(door: SequenceStep) {
    if (finished || locked || !junction) return;
    const wasCorrect = door.id === junction.correctId;

    const nextTelemetry = [
      ...telemetryEvents,
      telemetryEvent(
        wasCorrect ? "SECURE_CHOICE_SELECTED" : "RISKY_CHOICE_SELECTED",
        stage.topic,
        wasCorrect ? "LOW" : "MEDIUM",
        startedAt.current,
        { picked: door.label, junction: junctionIndex }
      )
    ];
    setTelemetryEvents(nextTelemetry);

    if (wasCorrect) {
      triggerFlash("hit");
      setStreak((s) => s + 1);
      setLocked(true);
      window.setTimeout(() => {
        setLocked(false);
        const nextIndex = junctionIndex + 1;
        if (nextIndex >= junctions.length) {
          finish("PASSED", mistakes, nextTelemetry, nextIndex);
        } else {
          setJunctionIndex(nextIndex);
        }
      }, 550);
      return;
    }

    triggerFlash("miss");
    setStreak(0);
    setWrongDoorId(door.id);
    const nextMistakes = [...mistakes, { type: "WRONG_TURN", picked: door.label, expected: junction.correctId }];
    setMistakes(nextMistakes);
    setLocked(true);

    window.setTimeout(() => {
      setWrongDoorId(null);
      setLocked(false);
      const nextTime = Math.max(0, timeLeft - wrongPenaltySec);
      setTimeLeft(nextTime);
      if (nextTime <= 0) finish("FAILED", nextMistakes, nextTelemetry, junctionIndex);
    }, 650);
  }

  if (!junction) {
    return (
      <div className="cyber-ops-surface">
        <div className="cyber-unavailable">
          <h2>No maze path available</h2>
          <p>Not enough seeded response steps were found for this topic yet.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="cyber-ops-surface maze-mode">
      {screenFlash ? <div className={`cyber-screen-flash is-${screenFlash}`} aria-hidden="true" /> : null}

      <div className="maze-hud">
        <div className={`maze-hud-timer ${timeLeft <= 10 ? "is-danger" : ""}`}>
          <span className="kicker">Time</span>
          <strong>{timeLeft}s</strong>
        </div>
        <div className="maze-hud-progress">
          <span className="kicker">Junction</span>
          <strong>{junctionIndex + 1} / {junctions.length}</strong>
        </div>
        {streak >= 2 ? <span className="seq-streak-pip">🔥×{streak}</span> : null}
      </div>

      {showTutorial ? (
        <TutorialBanner
          onSkip={() => setTutorialDismissed(true)}
          text="Pick the right protocol at each junction · a wrong door costs time, not the run"
        />
      ) : null}

      <div className="maze-corridor" aria-hidden="true">
        {junctions.map((j, index) => (
          <span
            key={j.key}
            className={
              index < junctionIndex ? "hud-pip is-cleared" : index === junctionIndex ? "hud-pip is-active" : "hud-pip"
            }
          />
        ))}
      </div>

      <div className="maze-doors-grid">
        {junction.doors.map((door) => (
          <button
            key={door.id}
            className={[
              "word-option-btn",
              locked ? "" : "is-idle",
              wrongDoorId === door.id ? "is-wrong" : ""
            ].filter(Boolean).join(" ")}
            disabled={locked}
            onClick={() => chooseDoor(door)}
            type="button"
          >
            <strong>{door.label}</strong>
            <span className="maze-door-detail">{door.detail}</span>
          </button>
        ))}
      </div>

      {effectivePowerMovesUnlocked ? (
        <div className="word-power-bar">
          <button className="reveal-step-btn" disabled={usedHint || locked} onClick={grantTimeBonus} type="button">
            ⏱️ +8s Thinking Time
          </button>
        </div>
      ) : null}

      {streakBonus ? (
        <div className="streak-bonus-toast" aria-live="polite">🔥 Streak Bonus — +8 seconds!</div>
      ) : null}

      {finished ? <MissionFinale outcome={finished} stars={finaleStars} /> : null}
    </div>
  );
}

/* ─── SORT & ESCALATE (Department Elite) ─────────────────────── */

const SORT_ACTIONS: Array<{ action: SortAction; label: string; icon: string }> = [
  { action: "APPROVE", label: "Approve", icon: "✅" },
  { action: "DENY", label: "Deny", icon: "🚫" },
  { action: "ESCALATE", label: "Escalate", icon: "⤴️" }
];

function SortMission({
  stage,
  onComplete,
  powerMovesUnlocked,
  assistActive,
  seed
}: {
  stage: GameStage;
  onComplete: (result: Match3Result) => void;
  powerMovesUnlocked: boolean;
  assistActive: boolean;
  seed?: string;
}) {
  const effectivePowerMovesUnlocked = powerMovesUnlocked || assistActive;
  const zoneOrder = Math.max(0, stage.levelNumber - 1);
  const requestCount = Math.min(10, 6 + Math.floor(zoneOrder / 2));
  const perItemSeconds = Math.max(6, 14 - zoneOrder);
  const maxMistakes = assistActive ? 4 : 3;

  // Eighteen requests in the pool now, at most 10 drawn per playthrough —
  // same reasoning as Command Center's wave pool.
  const requests = useMemo(
    () => (seed ? seededShuffle(getSortRequests(), `${seed}:sort`) : shuffle(getSortRequests())).slice(0, requestCount),
    [stage, requestCount, seed]
  );

  const [requestIndex, setRequestIndex] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [mistakes, setMistakes] = useState<Array<Record<string, unknown>>>([]);
  const [streak, setStreak] = useState(0);
  const [streakBonus, setStreakBonus] = useState(false);
  const [pickedAction, setPickedAction] = useState<SortAction | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [screenFlash, setScreenFlash] = useState<"hit" | "miss" | null>(null);
  const [telemetryEvents, setTelemetryEvents] = useState<GameTelemetryEvent[]>([]);
  const [finished, setFinished] = useState<"PASSED" | "FAILED" | null>(null);
  const [finaleStars, setFinaleStars] = useState<number | undefined>(undefined);
  const [timeLeft, setTimeLeft] = useState(perItemSeconds);
  const [usedHint, setUsedHint] = useState(false);
  const startedAt = useRef(Date.now());
  const finishedRef = useRef(false);
  const pausedRef = useRef(false);
  const timeLeftRef = useRef(perItemSeconds);
  const request = requests[requestIndex];

  const isTutorialLevel = stage.levelNumber === 1;
  const [tutorialDismissed, setTutorialDismissed] = useState(false);
  const showTutorial =
    isTutorialLevel && requestIndex === 0 && !pickedAction && correct === 0 && mistakes.length === 0 && !tutorialDismissed;

  useEffect(() => {
    speakLine(
      "Requests are queued up. Read each one, then decide: approve it, deny it outright, or escalate it for specialist review if it's not a simple yes or no. Each request has its own clock — don't let it run out."
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function triggerFlash(type: "hit" | "miss") {
    setScreenFlash(type);
    if (type === "hit") playCorrect(); else playWrong();
    window.setTimeout(() => setScreenFlash(null), 480);
  }

  function finish(
    outcome: "PASSED" | "FAILED",
    finalCorrect = correct,
    finalMistakes = mistakes,
    finalTelemetry = telemetryEvents
  ) {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const stars = outcome === "FAILED" ? 0 : finalMistakes.length === 0 ? 3 : finalMistakes.length <= 2 ? 2 : 1;
    setFinished(outcome);
    setFinaleStars(stars);
    if (outcome === "PASSED") playMissionClear(); else playMissionFail();
    const completionEvent = telemetryEvent(
      outcome === "PASSED" ? "OBJECTIVE_COMPLETED" : "OBJECTIVE_FAILED",
      stage.topic,
      outcome === "PASSED" ? "LOW" : "MEDIUM",
      startedAt.current,
      { requestsHandled: finalCorrect, mistakes: finalMistakes.length }
    );
    window.setTimeout(() => {
      const timeTaken = Math.round((Date.now() - startedAt.current) / 1000);
      onComplete({
        outcome,
        clientScore: Math.max(0, finalCorrect * 200 + finalCorrect * 20 - finalMistakes.length * 70),
        movesUsed: requestIndex + 1,
        timeTaken,
        boostersUsed: usedHint ? ["READ_TIME_BONUS"] : [],
        mistakes: finalMistakes,
        telemetryEvents: [...finalTelemetry, completionEvent]
      });
    }, 1600);
  }

  // Resets fresh every request, unlike the other modes' single whole-mission
  // clock — each request gets its own short window, which is what makes
  // this feel like a queue to triage rather than one long countdown.
  useEffect(() => {
    timeLeftRef.current = perItemSeconds;
    setTimeLeft(perItemSeconds);
    pausedRef.current = false;
    const timer = window.setInterval(() => {
      if (finishedRef.current || pausedRef.current) return;
      timeLeftRef.current = Math.max(0, timeLeftRef.current - 1);
      setTimeLeft(timeLeftRef.current);
      if (timeLeftRef.current <= 0) {
        pausedRef.current = true;
        handleTimeout();
      }
    }, 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestIndex]);

  useEffect(() => {
    if (streak === 3 && !usedHint && !finishedRef.current) {
      grantTimeBonus();
      setStreakBonus(true);
      playStreakHit();
      window.setTimeout(() => setStreakBonus(false), 1800);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streak]);

  function grantTimeBonus() {
    if (usedHint || pickedAction || pausedRef.current) return;
    setUsedHint(true);
    timeLeftRef.current += 5;
    setTimeLeft(timeLeftRef.current);
  }

  function advance(nextCorrect: number, nextMistakes: Array<Record<string, unknown>>, nextTelemetry: GameTelemetryEvent[]) {
    window.setTimeout(() => {
      setPickedAction(null);
      setTimedOut(false);
      const nextIndex = requestIndex + 1;
      if (nextMistakes.length >= maxMistakes) {
        finish("FAILED", nextCorrect, nextMistakes, nextTelemetry);
      } else if (nextIndex >= requests.length) {
        finish(nextCorrect >= Math.ceil(requests.length * 0.6) ? "PASSED" : "FAILED", nextCorrect, nextMistakes, nextTelemetry);
      } else {
        setRequestIndex(nextIndex);
      }
    }, 1600);
  }

  function handleTimeout() {
    if (finished || !request) return;
    setTimedOut(true);
    triggerFlash("miss");
    setStreak(0);
    const nextTelemetry = [
      ...telemetryEvents,
      telemetryEvent("MISTAKE_MADE", stage.topic, "MEDIUM", startedAt.current, { request: request.id, reason: "timed_out" })
    ];
    setTelemetryEvents(nextTelemetry);
    const nextMistakes = [...mistakes, { type: "TIMED_OUT", request: request.headline, expected: request.correctAction }];
    setMistakes(nextMistakes);
    advance(correct, nextMistakes, nextTelemetry);
  }

  function choose(action: SortAction) {
    if (finished || pickedAction || pausedRef.current || !request) return;
    pausedRef.current = true;
    setPickedAction(action);
    const wasCorrect = action === request.correctAction;

    const nextTelemetry = [
      ...telemetryEvents,
      telemetryEvent(
        wasCorrect ? "SECURE_CHOICE_SELECTED" : "RISKY_CHOICE_SELECTED",
        stage.topic,
        wasCorrect ? "LOW" : "MEDIUM",
        startedAt.current,
        { picked: action, expected: request.correctAction, request: request.id }
      )
    ];
    setTelemetryEvents(nextTelemetry);

    if (wasCorrect) {
      triggerFlash("hit");
      const nextCorrect = correct + 1;
      setCorrect(nextCorrect);
      setStreak((s) => s + 1);
      advance(nextCorrect, mistakes, nextTelemetry);
    } else {
      triggerFlash("miss");
      setStreak(0);
      const nextMistakes = [...mistakes, { type: "WRONG_ACTION", request: request.headline, picked: action, expected: request.correctAction }];
      setMistakes(nextMistakes);
      advance(correct, nextMistakes, nextTelemetry);
    }
  }

  if (!request) {
    return (
      <div className="cyber-ops-surface">
        <div className="cyber-unavailable">
          <h2>No requests available</h2>
          <p>Something went wrong loading this mission's content.</p>
        </div>
      </div>
    );
  }

  const timerPct = perItemSeconds > 0 ? (timeLeft / perItemSeconds) * 100 : 0;
  const timerCircumference = 2 * Math.PI * 40;
  const timerDanger = timeLeft <= Math.max(3, Math.floor(perItemSeconds * 0.3));
  const revealNow = Boolean(pickedAction) || timedOut;

  return (
    <div className="cyber-ops-surface sort-mode">
      {screenFlash ? <div className={`cyber-screen-flash is-${screenFlash}`} aria-hidden="true" /> : null}

      <div className="compare-hud">
        <div className="sort-hud-timer">
          <svg viewBox="0 0 90 90" width="46" height="46" aria-label={`${timeLeft} seconds remaining on this request`}>
            <circle cx="45" cy="45" r="40" className="timer-track-circle" />
            <circle
              cx="45" cy="45" r="40"
              className="timer-fill-circle"
              style={{
                strokeDasharray: timerCircumference,
                strokeDashoffset: timerCircumference * (1 - timerPct / 100),
                stroke: timerDanger ? "#ff6b6b" : "#5fd0c5",
                transition: "stroke-dashoffset 0.9s linear, stroke 0.5s"
              }}
            />
          </svg>
          <span className={timerDanger ? "is-danger" : ""}>{timeLeft}s</span>
        </div>
        <div className="compare-hud-progress">
          <span className="kicker">Request</span>
          <strong>{requestIndex + 1} / {requests.length}</strong>
        </div>
        {streak >= 2 ? <span className="seq-streak-pip">🔥×{streak}</span> : null}
      </div>

      {showTutorial ? (
        <TutorialBanner
          onSkip={() => setTutorialDismissed(true)}
          text="Approve, deny, or escalate each request · each one has its own clock"
        />
      ) : null}

      <div className="call-transcript">
        <span className="call-role">Incoming request</span>
        <p className="call-line">{request.headline}</p>
        {revealNow ? <span className="maze-door-detail">{request.rationale}</span> : null}
      </div>

      <div className="sort-actions-grid">
        {SORT_ACTIONS.map((option) => {
          const isPicked = pickedAction === option.action;
          const showAsCorrect = revealNow && option.action === request.correctAction;
          const showAsWrong = revealNow && isPicked && option.action !== request.correctAction;
          return (
            <button
              key={option.action}
              className={[
                "word-option-btn",
                "sort-action-btn",
                pickedAction || timedOut ? "" : "is-idle",
                showAsCorrect ? "is-correct" : "",
                showAsWrong ? "is-wrong" : ""
              ].filter(Boolean).join(" ")}
              disabled={Boolean(pickedAction) || timedOut}
              onClick={() => choose(option.action)}
              type="button"
            >
              <span className="command-resource-icon" aria-hidden="true">{option.icon}</span>
              <strong>{option.label}</strong>
            </button>
          );
        })}
      </div>

      {effectivePowerMovesUnlocked ? (
        <div className="word-power-bar">
          <button className="reveal-step-btn" disabled={usedHint || Boolean(pickedAction)} onClick={grantTimeBonus} type="button">
            ⏱️ +5s on This Request
          </button>
        </div>
      ) : null}

      {streakBonus ? (
        <div className="streak-bonus-toast" aria-live="polite">🔥 Streak Bonus — +5 seconds!</div>
      ) : null}

      {finished ? <MissionFinale outcome={finished} stars={finaleStars} /> : null}
    </div>
  );
}

/* ─── COMMAND CENTER (Nexus Command) ─────────────────────────── */

function buildDefenseCharges(waves: DefenseThreat[]): Record<DefenseResourceType, number> {
  const counts: Record<DefenseResourceType, number> = { PATCH: 0, ISOLATE: 0, TRAIN: 0, RESTORE: 0 };
  for (const wave of waves) counts[wave.correctResource] += 1;
  // A one-charge buffer per resource forgives a single misuse without
  // making the mission unwinnable — repeated misuse of the same resource
  // still runs it dry.
  return {
    PATCH: counts.PATCH + 1,
    ISOLATE: counts.ISOLATE + 1,
    TRAIN: counts.TRAIN + 1,
    RESTORE: counts.RESTORE + 1
  };
}

function CommandCenterMission({
  stage,
  onComplete,
  powerMovesUnlocked,
  assistActive,
  seed
}: {
  stage: GameStage;
  onComplete: (result: Match3Result) => void;
  powerMovesUnlocked: boolean;
  assistActive: boolean;
  seed?: string;
}) {
  const effectivePowerMovesUnlocked = powerMovesUnlocked || assistActive;
  const zoneOrder = Math.max(0, stage.levelNumber - 1);
  const waveCount = Math.min(8, 5 + Math.floor(zoneOrder / 2));
  const maxMistakes = assistActive ? 4 : 3;
  const totalTime = Math.max(50, 95 - zoneOrder * 5);

  // Eighteen threats in the pool now, at most 8 drawn per playthrough — a
  // healthier pool-to-draw ratio than the 12-threat pool this used to pull
  // from almost entirely every time.
  const waves = useMemo(
    () => (seed ? seededShuffle(getDefenseThreats(), `${seed}:command`) : shuffle(getDefenseThreats())).slice(0, waveCount),
    [stage, waveCount, seed]
  );
  const initialCharges = useMemo(
    () => buildDefenseCharges(waves),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [waves]
  );

  const [waveIndex, setWaveIndex] = useState(0);
  const [charges, setCharges] = useState<Record<DefenseResourceType, number>>(initialCharges);
  const [mistakes, setMistakes] = useState<Array<Record<string, unknown>>>([]);
  const [correct, setCorrect] = useState(0);
  const [streak, setStreak] = useState(0);
  const [streakBonus, setStreakBonus] = useState(false);
  const [pickedType, setPickedType] = useState<DefenseResourceType | null>(null);
  const [pickedCorrect, setPickedCorrect] = useState<boolean | null>(null);
  const [screenFlash, setScreenFlash] = useState<"hit" | "miss" | null>(null);
  const [telemetryEvents, setTelemetryEvents] = useState<GameTelemetryEvent[]>([]);
  const [finished, setFinished] = useState<"PASSED" | "FAILED" | null>(null);
  const [finaleStars, setFinaleStars] = useState<number | undefined>(undefined);
  const [timeLeft, setTimeLeft] = useState(totalTime);
  const [usedHint, setUsedHint] = useState(false);
  const startedAt = useRef(Date.now());
  const finishedRef = useRef(false);
  const wave = waves[waveIndex];

  const isTutorialLevel = stage.levelNumber === 1;
  const [tutorialDismissed, setTutorialDismissed] = useState(false);
  const showTutorial = isTutorialLevel && waveIndex === 0 && mistakes.length === 0 && correct === 0 && !tutorialDismissed;

  useEffect(() => {
    speakLine(
      "Threats are inbound. Each one needs a specific resource to neutralize it — but every resource has limited charges, so use the right tool for the right threat. Wasting a charge on the wrong one might cost you later."
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function triggerFlash(type: "hit" | "miss") {
    setScreenFlash(type);
    if (type === "hit") playCorrect(); else playWrong();
    window.setTimeout(() => setScreenFlash(null), 480);
  }

  function finish(
    outcome: "PASSED" | "FAILED",
    finalCorrect = correct,
    finalMistakes = mistakes,
    finalTelemetry = telemetryEvents
  ) {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const stars = outcome === "FAILED" ? 0 : finalMistakes.length === 0 ? 3 : finalMistakes.length <= 2 ? 2 : 1;
    setFinished(outcome);
    setFinaleStars(stars);
    if (outcome === "PASSED") playMissionClear(); else playMissionFail();
    const completionEvent = telemetryEvent(
      outcome === "PASSED" ? "OBJECTIVE_COMPLETED" : "OBJECTIVE_FAILED",
      stage.topic,
      outcome === "PASSED" ? "LOW" : "MEDIUM",
      startedAt.current,
      { threatsNeutralized: finalCorrect, mistakes: finalMistakes.length }
    );
    window.setTimeout(() => {
      const timeTaken = Math.round((Date.now() - startedAt.current) / 1000);
      onComplete({
        outcome,
        clientScore: Math.max(0, finalCorrect * 220 + timeLeft * 4 - finalMistakes.length * 80),
        movesUsed: waveIndex + 1,
        timeTaken,
        boostersUsed: usedHint ? ["READ_TIME_BONUS"] : [],
        mistakes: finalMistakes,
        telemetryEvents: [...finalTelemetry, completionEvent]
      });
    }, 1600);
  }

  const finishRef = useRef(finish);
  finishRef.current = finish;

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (finishedRef.current) return;
      setTimeLeft((t) => {
        if (t <= 1) {
          window.clearInterval(timer);
          finishRef.current("FAILED");
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (streak === 3 && !usedHint && !finishedRef.current) {
      grantTimeBonus();
      setStreakBonus(true);
      playStreakHit();
      window.setTimeout(() => setStreakBonus(false), 1800);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streak]);

  function grantTimeBonus() {
    if (usedHint || pickedType) return;
    setUsedHint(true);
    setTimeLeft((t) => t + 8);
  }

  function allocate(resourceType: DefenseResourceType) {
    if (finished || pickedType || !wave || charges[resourceType] <= 0) return;
    const wasCorrect = resourceType === wave.correctResource;
    setPickedType(resourceType);
    setPickedCorrect(wasCorrect);
    const nextCharges = { ...charges, [resourceType]: charges[resourceType] - 1 };
    setCharges(nextCharges);

    const nextTelemetry = [
      ...telemetryEvents,
      telemetryEvent(
        wasCorrect ? "SECURE_CHOICE_SELECTED" : "RISKY_CHOICE_SELECTED",
        stage.topic,
        wasCorrect ? "LOW" : "MEDIUM",
        startedAt.current,
        { picked: resourceType, expected: wave.correctResource, wave: wave.id }
      )
    ];
    setTelemetryEvents(nextTelemetry);

    const nextCorrect = wasCorrect ? correct + 1 : correct;
    const nextMistakes = wasCorrect
      ? mistakes
      : [...mistakes, { type: "WRONG_RESOURCE", threat: wave.headline, picked: resourceType, expected: wave.correctResource }];

    if (wasCorrect) {
      triggerFlash("hit");
      setCorrect(nextCorrect);
      setStreak((s) => s + 1);
    } else {
      triggerFlash("miss");
      setStreak(0);
      setMistakes(nextMistakes);
    }

    window.setTimeout(() => {
      setPickedType(null);
      setPickedCorrect(null);
      const nextIndex = waveIndex + 1;
      if (nextMistakes.length >= maxMistakes) {
        finish("FAILED", nextCorrect, nextMistakes, nextTelemetry);
      } else if (nextIndex >= waves.length) {
        finish(nextCorrect >= Math.ceil(waves.length * 0.6) ? "PASSED" : "FAILED", nextCorrect, nextMistakes, nextTelemetry);
      } else {
        setWaveIndex(nextIndex);
      }
    }, 1100);
  }

  if (!wave) {
    return (
      <div className="cyber-ops-surface">
        <div className="cyber-unavailable">
          <h2>No threat waves available</h2>
          <p>Something went wrong loading this mission's content.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="cyber-ops-surface command-mode">
      {screenFlash ? <div className={`cyber-screen-flash is-${screenFlash}`} aria-hidden="true" /> : null}

      <div className="compare-hud">
        <div className="compare-hud-timer">
          <span className="kicker">Time</span>
          <strong className={timeLeft <= 10 ? "is-danger" : ""}>{timeLeft}s</strong>
        </div>
        <div className="compare-hud-progress">
          <span className="kicker">Wave</span>
          <strong>{waveIndex + 1} / {waves.length}</strong>
        </div>
        {streak >= 2 ? <span className="seq-streak-pip">🔥×{streak}</span> : null}
      </div>

      {showTutorial ? (
        <TutorialBanner
          onSkip={() => setTutorialDismissed(true)}
          text="Match the resource to the threat · charges are limited · spend them wisely"
        />
      ) : null}

      <div className="call-transcript">
        <span className="call-role">Incoming threat</span>
        <p className="call-line">{wave.headline}</p>
        <span className="maze-door-detail">{wave.detail}</span>
      </div>

      <div className="command-resource-grid">
        {DEFENSE_RESOURCES.map((resource) => {
          const isPicked = pickedType === resource.type;
          const depleted = charges[resource.type] <= 0;
          return (
            <button
              key={resource.type}
              className={[
                "word-option-btn",
                "command-resource-btn",
                pickedType || depleted ? "" : "is-idle",
                isPicked && pickedCorrect ? "is-correct" : "",
                isPicked && pickedCorrect === false ? "is-wrong" : "",
                depleted ? "is-eliminated" : ""
              ].filter(Boolean).join(" ")}
              disabled={Boolean(pickedType) || depleted}
              onClick={() => allocate(resource.type)}
              type="button"
            >
              <span className="command-resource-icon" aria-hidden="true">{resource.icon}</span>
              <strong>{resource.label}</strong>
              <span className="maze-door-detail">{charges[resource.type]} charge{charges[resource.type] === 1 ? "" : "s"} left</span>
            </button>
          );
        })}
      </div>

      {effectivePowerMovesUnlocked ? (
        <div className="word-power-bar">
          <button className="reveal-step-btn" disabled={usedHint || Boolean(pickedType)} onClick={grantTimeBonus} type="button">
            ⏱️ +8s Thinking Time
          </button>
        </div>
      ) : null}

      {streakBonus ? (
        <div className="streak-bonus-toast" aria-live="polite">🔥 Streak Bonus — +8 seconds!</div>
      ) : null}

      {finished ? <MissionFinale outcome={finished} stars={finaleStars} /> : null}
    </div>
  );
}

/* ─── THE CALL (Social Pressure) ─────────────────────────────── */

function CallMission({
  stage,
  onComplete,
  powerMovesUnlocked,
  assistActive,
  seed
}: {
  stage: GameStage;
  onComplete: (result: Match3Result) => void;
  powerMovesUnlocked: boolean;
  assistActive: boolean;
  seed?: string;
}) {
  const effectivePowerMovesUnlocked = powerMovesUnlocked || assistActive;
  const allScripts = useMemo(() => getCallScripts(), []);
  // Ten scripts in the pool, five drawn per playthrough — two people (or
  // one person on two attempts) now genuinely get a different handful of
  // pretexts, not the same five every time just reordered.
  const rounds = useMemo(
    () =>
      (seed ? seededShuffle(allScripts, `${seed}:call`) : shuffle(allScripts)).slice(
        0,
        Math.min(5, allScripts.length)
      ),
    [stage, allScripts, seed]
  );

  const maxMistakes = assistActive ? 4 : 3;
  const zoneOrder = Math.max(0, stage.levelNumber - 1);
  const totalTime = Math.max(50, 100 - zoneOrder * 6);

  const [roundIndex, setRoundIndex] = useState(0);
  const [turnPhase, setTurnPhase] = useState<"opening" | "escalation">("opening");
  const [correct, setCorrect] = useState(0);
  const [mistakes, setMistakes] = useState<Array<Record<string, unknown>>>([]);
  const [streak, setStreak] = useState(0);
  const [streakBonus, setStreakBonus] = useState(false);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [pickedRisky, setPickedRisky] = useState<boolean | null>(null);
  const [revealExplain, setRevealExplain] = useState(false);
  const [screenFlash, setScreenFlash] = useState<"hit" | "miss" | null>(null);
  const [telemetryEvents, setTelemetryEvents] = useState<GameTelemetryEvent[]>([]);
  const [finished, setFinished] = useState<"PASSED" | "FAILED" | null>(null);
  const [finaleStars, setFinaleStars] = useState<number | undefined>(undefined);
  const [timeLeft, setTimeLeft] = useState(totalTime);
  const [usedHint, setUsedHint] = useState(false);
  const startedAt = useRef(Date.now());
  const finishedRef = useRef(false);
  const round = rounds[roundIndex];
  const currentTurn = round ? (turnPhase === "opening" ? round.opening : round.escalation) : null;

  const isTutorialLevel = stage.levelNumber === 1;
  const [tutorialDismissed, setTutorialDismissed] = useState(false);
  const showTutorial =
    isTutorialLevel && roundIndex === 0 && turnPhase === "opening" && !pickedId && !tutorialDismissed;

  useEffect(() => {
    speakLine(
      "Someone's on the line applying pressure. Read what they're asking, then pick how you respond. Give in once, and the call is compromised — hold firm through both parts of the call to clear it safely."
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function triggerFlash(type: "hit" | "miss") {
    setScreenFlash(type);
    if (type === "hit") playCorrect(); else playWrong();
    window.setTimeout(() => setScreenFlash(null), 480);
  }

  function finish(
    outcome: "PASSED" | "FAILED",
    finalCorrect = correct,
    finalMistakes = mistakes,
    finalTelemetry = telemetryEvents
  ) {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const stars = outcome === "FAILED" ? 0 : finalMistakes.length === 0 ? 3 : finalMistakes.length === 1 ? 2 : 1;
    setFinished(outcome);
    setFinaleStars(stars);
    if (outcome === "PASSED") playMissionClear(); else playMissionFail();
    const completionEvent = telemetryEvent(
      outcome === "PASSED" ? "OBJECTIVE_COMPLETED" : "OBJECTIVE_FAILED",
      stage.topic,
      outcome === "PASSED" ? "LOW" : "MEDIUM",
      startedAt.current,
      { callsCleared: finalCorrect, mistakes: finalMistakes.length }
    );
    window.setTimeout(() => {
      const timeTaken = Math.round((Date.now() - startedAt.current) / 1000);
      onComplete({
        outcome,
        clientScore: Math.max(0, finalCorrect * 260 + timeLeft * 4 - finalMistakes.length * 100),
        movesUsed: roundIndex + 1,
        timeTaken,
        boostersUsed: usedHint ? ["READ_TIME_BONUS"] : [],
        mistakes: finalMistakes,
        telemetryEvents: [...finalTelemetry, completionEvent]
      });
    }, 1600);
  }

  const finishRef = useRef(finish);
  finishRef.current = finish;

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (finishedRef.current) return;
      setTimeLeft((t) => {
        if (t <= 1) {
          window.clearInterval(timer);
          finishRef.current("FAILED");
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (streak === 3 && !usedHint && !finishedRef.current) {
      grantTimeBonus();
      setStreakBonus(true);
      playStreakHit();
      window.setTimeout(() => setStreakBonus(false), 1800);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streak]);

  function grantTimeBonus() {
    if (usedHint || pickedId) return;
    setUsedHint(true);
    setTimeLeft((t) => t + 8);
  }

  function choose(option: CallResponseOption) {
    if (finished || pickedId || !round || !currentTurn) return;
    setPickedId(option.id);
    setPickedRisky(option.risky);

    const nextTelemetry = [
      ...telemetryEvents,
      telemetryEvent(
        option.risky ? "RISKY_CHOICE_SELECTED" : "SECURE_CHOICE_SELECTED",
        stage.topic,
        option.risky ? "HIGH" : "LOW",
        startedAt.current,
        { picked: option.label, turn: turnPhase, call: round.id }
      )
    ];
    setTelemetryEvents(nextTelemetry);

    if (option.risky) {
      triggerFlash("miss");
      setStreak(0);
      const nextMistakes = [...mistakes, { type: "GAVE_IN_TO_PRESSURE", call: round.id, turn: turnPhase, picked: option.label }];
      setMistakes(nextMistakes);
      setRevealExplain(true);
      window.setTimeout(() => {
        setPickedId(null);
        setPickedRisky(null);
        setRevealExplain(false);
        setTurnPhase("opening");
        const nextIndex = roundIndex + 1;
        if (nextMistakes.length >= maxMistakes) {
          finish("FAILED", correct, nextMistakes, nextTelemetry);
        } else if (nextIndex >= rounds.length) {
          finish(correct >= Math.ceil(rounds.length * 0.6) ? "PASSED" : "FAILED", correct, nextMistakes, nextTelemetry);
        } else {
          setRoundIndex(nextIndex);
        }
      }, 2400);
      return;
    }

    triggerFlash("hit");
    setRevealExplain(true);
    window.setTimeout(() => {
      setPickedId(null);
      setPickedRisky(null);
      setRevealExplain(false);
      if (turnPhase === "opening") {
        setTurnPhase("escalation");
        return;
      }
      // Cleared both turns of this call safely.
      const nextCorrect = correct + 1;
      setCorrect(nextCorrect);
      setStreak((s) => s + 1);
      setTurnPhase("opening");
      const nextIndex = roundIndex + 1;
      if (nextIndex >= rounds.length) {
        finish(nextCorrect >= Math.ceil(rounds.length * 0.6) ? "PASSED" : "FAILED", nextCorrect, mistakes, nextTelemetry);
      } else {
        setRoundIndex(nextIndex);
      }
    }, 1400);
  }

  if (!round || !currentTurn) {
    return (
      <div className="cyber-ops-surface">
        <div className="cyber-unavailable">
          <h2>No call scripts available</h2>
          <p>Something went wrong loading this mission's content.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="cyber-ops-surface call-mode">
      {screenFlash ? <div className={`cyber-screen-flash is-${screenFlash}`} aria-hidden="true" /> : null}

      <div className="compare-hud">
        <div className="compare-hud-timer">
          <span className="kicker">Time</span>
          <strong className={timeLeft <= 10 ? "is-danger" : ""}>{timeLeft}s</strong>
        </div>
        <div className="compare-hud-progress">
          <span className="kicker">Call</span>
          <strong>{roundIndex + 1} / {rounds.length}</strong>
        </div>
        <div className="compare-hud-progress">
          <span className="kicker">Part</span>
          <strong>{turnPhase === "opening" ? "Opening" : "Escalation"}</strong>
        </div>
        {streak >= 2 ? <span className="seq-streak-pip">🔥×{streak}</span> : null}
      </div>

      {showTutorial ? (
        <TutorialBanner
          onSkip={() => setTutorialDismissed(true)}
          text="Read the pressure tactic · pick the safe response · hold firm through both parts"
        />
      ) : null}

      <div className="call-transcript">
        <span className="call-role">{round.callerRole}</span>
        <p className="call-line">"{currentTurn.callerLine}"</p>
      </div>

      <div className="call-options">
        {currentTurn.options.map((option) => {
          const isPicked = pickedId === option.id;
          const showAsSafe = revealExplain && isPicked && !option.risky;
          const showAsRisky = revealExplain && isPicked && option.risky;
          return (
            <button
              key={option.id}
              className={[
                "compare-card",
                pickedId ? "is-locked" : "is-idle",
                isPicked ? "is-picked" : "",
                showAsSafe ? "is-real" : "",
                showAsRisky ? "is-fake" : ""
              ].filter(Boolean).join(" ")}
              disabled={Boolean(pickedId)}
              onClick={() => choose(option)}
              type="button"
            >
              <strong className="compare-card-subject">{option.label}</strong>
              {revealExplain && isPicked ? <span className="compare-card-clue">{option.explain}</span> : null}
            </button>
          );
        })}
      </div>

      {effectivePowerMovesUnlocked ? (
        <div className="word-power-bar">
          <button className="reveal-step-btn" disabled={usedHint || Boolean(pickedId)} onClick={grantTimeBonus} type="button">
            ⏱️ +8s Thinking Time
          </button>
        </div>
      ) : null}

      {streakBonus ? (
        <div className="streak-bonus-toast" aria-live="polite">🔥 Streak Bonus — +8 seconds!</div>
      ) : null}

      {finished ? <MissionFinale outcome={finished} stars={finaleStars} /> : null}
    </div>
  );
}

/* ─── COMPARE MISSION (Which one's real?) ───────────────────── */

type CompareRound = {
  key: string;
  left: TriageScenario;
  right: TriageScenario;
  realSide: "left" | "right";
};

// Two real scenarios per round — one genuine, one a lookalike — drawn from
// the same pooled scenario content Squash mode uses. Pairing an unused real
// one with an unused fake one each round (falling back to reuse once a side
// runs out) keeps rounds from repeating the exact same pair within a level.
function buildCompareRounds(
  realPool: TriageScenario[],
  fakePool: TriageScenario[],
  count: number,
  seed?: string
): CompareRound[] {
  const reals = seed ? seededShuffle(realPool, `${seed}:compare-real`) : shuffle(realPool);
  const fakes = seed ? seededShuffle(fakePool, `${seed}:compare-fake`) : shuffle(fakePool);
  const rounds: CompareRound[] = [];

  for (let i = 0; i < count; i++) {
    const real = reals[i % reals.length];
    const fake = fakes[i % fakes.length];
    if (!real || !fake) break;
    const realSide: "left" | "right" = (seed ? seededBool(`${seed}:compare-side-${i}`) : Math.random() < 0.5)
      ? "left"
      : "right";
    rounds.push({
      key: `${real.id}-${fake.id}-${i}`,
      left: realSide === "left" ? real : fake,
      right: realSide === "left" ? fake : real,
      realSide
    });
  }

  return rounds;
}

function CompareMission({
  stage,
  onComplete,
  powerMovesUnlocked,
  assistActive,
  allStages,
  seed
}: {
  stage: GameStage;
  onComplete: (result: Match3Result) => void;
  powerMovesUnlocked: boolean;
  assistActive: boolean;
  allStages?: GameStage[];
  seed?: string;
}) {
  const effectivePowerMovesUnlocked = powerMovesUnlocked || assistActive;
  const pool = useMemo(() => getTriageScenarioPool(stage, allStages), [stage, allStages]);
  const realPool = useMemo(() => pool.filter((scenario) => !scenario.isThreat), [pool]);
  const fakePool = useMemo(() => pool.filter((scenario) => scenario.isThreat), [pool]);
  const roundCount = Math.max(3, Math.min(6, Math.min(realPool.length, fakePool.length)));
  const rounds = useMemo(
    () => buildCompareRounds(realPool, fakePool, roundCount, seed),
    [realPool, fakePool, roundCount, seed]
  );

  const maxMistakes = assistActive ? 4 : 3;
  const totalTime = Math.max(30, 60 - Math.max(0, stage.levelNumber - 1) * 2);

  const [roundIndex, setRoundIndex] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [mistakes, setMistakes] = useState<Array<Record<string, unknown>>>([]);
  const [streak, setStreak] = useState(0);
  const [streakBonus, setStreakBonus] = useState(false);
  const [pickedSide, setPickedSide] = useState<"left" | "right" | null>(null);
  const [revealClue, setRevealClue] = useState(false);
  const [screenFlash, setScreenFlash] = useState<"hit" | "miss" | null>(null);
  const [telemetryEvents, setTelemetryEvents] = useState<GameTelemetryEvent[]>([]);
  const [finished, setFinished] = useState<"PASSED" | "FAILED" | null>(null);
  const [finaleStars, setFinaleStars] = useState<number | undefined>(undefined);
  const [timeLeft, setTimeLeft] = useState(totalTime);
  const [usedHint, setUsedHint] = useState(false);
  const startedAt = useRef(Date.now());
  const finishedRef = useRef(false);
  const livesLeft = Math.max(0, maxMistakes - mistakes.length);
  const round = rounds[roundIndex];

  // This is this mode's first scheduled appearance for a phishing-topic
  // level, so it carries its own written-and-spoken walkthrough.
  const [tutorialDismissed, setTutorialDismissed] = useState(false);
  const isTutorialLevel = roundIndex === 0 && !pickedSide && !tutorialDismissed;

  useEffect(() => {
    speakLine(
      "Two messages, only one is genuine. Read both, then tap the real one. The fake one usually has a tell — a lookalike sender, a rushed request, an odd link."
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (finishedRef.current) return;
      setTimeLeft((t) => {
        if (t <= 1) {
          window.clearInterval(timer);
          finishRef.current("FAILED");
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (streak === 3 && !usedHint && !finishedRef.current) {
      grantTimeBonus();
      setStreakBonus(true);
      playStreakHit();
      window.setTimeout(() => setStreakBonus(false), 1800);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streak]);

  // A power move that names which side is fake would just be handing over
  // the answer outright — with only two options, "narrowing it down" isn't
  // a real thing the way it is elsewhere with 3+ choices. Extra reading
  // time is a genuine assist that can't be exploited into an auto-win.
  function grantTimeBonus() {
    if (usedHint || pickedSide) return;
    setUsedHint(true);
    setTimeLeft((t) => t + 8);
  }

  function triggerFlash(type: "hit" | "miss") {
    setScreenFlash(type);
    if (type === "hit") playCorrect(); else playWrong();
    window.setTimeout(() => setScreenFlash(null), 480);
  }

  function finish(
    outcome: "PASSED" | "FAILED",
    finalCorrect = correct,
    finalMistakes = mistakes,
    finalTelemetry = telemetryEvents
  ) {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const stars = outcome === "FAILED" ? 0 : finalMistakes.length === 0 ? 3 : finalMistakes.length === 1 ? 2 : 1;
    setFinished(outcome);
    setFinaleStars(stars);
    if (outcome === "PASSED") playMissionClear(); else playMissionFail();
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
        clientScore: Math.max(0, finalCorrect * 220 + timeLeft * 4 - finalMistakes.length * 90),
        movesUsed: roundIndex + 1,
        timeTaken,
        boostersUsed: usedHint ? ["READ_TIME_BONUS"] : [],
        mistakes: finalMistakes,
        telemetryEvents: [...finalTelemetry, completionEvent]
      });
    }, 1600);
  }

  // The countdown timer's effect was set up once on mount, so its callback
  // would otherwise keep calling that mount-time `finish` closure — one
  // that only ever sees round 0's empty starting stats. Routing through a
  // ref that's kept pointed at the latest `finish` keeps a time-out failure
  // reporting real progress instead of zeroes (same pattern as Sequence
  // mode's finishRef).
  const finishRef = useRef(finish);
  finishRef.current = finish;

  function choose(side: "left" | "right") {
    if (finished || pickedSide || !round) return;
    const chosen = side === "left" ? round.left : round.right;
    const wasCorrect = !chosen.isThreat;

    // Computed once, up front, so both the state updates below and the
    // possible finish() call in the timeout use the exact same fresh
    // values — reading the mistakes/correct/telemetry *state* instead
    // inside that timeout would still show last round's numbers, since
    // this closure captures this render's values, not next render's.
    const nextTelemetry = [
      ...telemetryEvents,
      telemetryEvent(
        wasCorrect ? "SECURE_CHOICE_SELECTED" : "RISKY_CHOICE_SELECTED",
        stage.topic,
        wasCorrect ? "LOW" : "MEDIUM",
        startedAt.current,
        { picked: chosen.subject, realSide: round.realSide }
      )
    ];
    const nextCorrect = wasCorrect ? correct + 1 : correct;
    const nextMistakes = wasCorrect
      ? mistakes
      : [...mistakes, { type: "PICKED_FAKE_EMAIL", subject: chosen.subject, clue: chosen.clue }];
    const nextLives = wasCorrect ? livesLeft : livesLeft - 1;

    setPickedSide(side);
    setTelemetryEvents(nextTelemetry);
    if (wasCorrect) {
      triggerFlash("hit");
      setCorrect(nextCorrect);
      setStreak((s) => s + 1);
    } else {
      triggerFlash("miss");
      setStreak(0);
      setMistakes(nextMistakes);
    }

    setRevealClue(true);
    window.setTimeout(() => {
      const nextIndex = roundIndex + 1;
      setPickedSide(null);
      setRevealClue(false);
      if (nextLives <= 0 || nextIndex >= rounds.length) {
        finish(
          nextCorrect >= Math.ceil(rounds.length * 0.6) ? "PASSED" : "FAILED",
          nextCorrect,
          nextMistakes,
          nextTelemetry
        );
      } else {
        setRoundIndex(nextIndex);
      }
    }, 2000);
  }

  if (!round) {
    return (
      <div className="cyber-ops-surface">
        <div className="cyber-unavailable">
          <h2>No comparison pairs available</h2>
          <p>Not enough seeded scenarios were found for this topic yet.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="cyber-ops-surface compare-mode">
      {screenFlash ? <div className={`cyber-screen-flash is-${screenFlash}`} aria-hidden="true" /> : null}

      <div className="compare-hud">
        <div className="compare-hud-timer">
          <span className="kicker">Time</span>
          <strong className={timeLeft <= 10 ? "is-danger" : ""}>{timeLeft}s</strong>
        </div>
        <div className="compare-hud-progress">
          <span className="kicker">Round</span>
          <strong>{roundIndex + 1} / {rounds.length}</strong>
        </div>
        <div className="compare-hud-lives">
          <span className="kicker">Lives</span>
          <div className="seq-hearts">
            {Array.from({ length: maxMistakes }, (_, i) => (
              <span key={i} className={i < livesLeft ? "heart is-alive" : "heart is-lost"}>
                {i < livesLeft ? "♥" : "♡"}
              </span>
            ))}
          </div>
        </div>
        {streak >= 2 ? <span className="seq-streak-pip">🔥×{streak}</span> : null}
      </div>

      {isTutorialLevel ? (
        <TutorialBanner
          onSkip={() => setTutorialDismissed(true)}
          text="Read both messages · tap the genuine one · the fake one has a tell"
        />
      ) : null}

      <div className="compare-grid">
        {(["left", "right"] as const).map((side) => {
          const scenario = side === "left" ? round.left : round.right;
          const isPicked = pickedSide === side;
          const showAsReal = revealClue && !scenario.isThreat;
          const showAsFake = revealClue && scenario.isThreat;
          return (
            <button
              key={side}
              className={[
                "compare-card",
                pickedSide ? "is-locked" : "is-idle",
                isPicked ? "is-picked" : "",
                showAsReal ? "is-real" : "",
                showAsFake ? "is-fake" : ""
              ].filter(Boolean).join(" ")}
              disabled={Boolean(pickedSide)}
              onClick={() => choose(side)}
              type="button"
            >
              <span className="compare-card-sender">{scenario.sender}</span>
              <strong className="compare-card-subject">{scenario.subject}</strong>
              {revealClue ? <span className="compare-card-clue">{scenario.clue}</span> : null}
            </button>
          );
        })}
      </div>

      {effectivePowerMovesUnlocked ? (
        <div className="word-power-bar">
          <button className="reveal-step-btn" disabled={usedHint || Boolean(pickedSide)} onClick={grantTimeBonus} type="button">
            ⏱️ +8s Reading Time
          </button>
        </div>
      ) : null}

      {streakBonus ? (
        <div className="streak-bonus-toast" aria-live="polite">🔥 Streak Bonus — +8 seconds to read!</div>
      ) : null}

      {finished ? <MissionFinale outcome={finished} stars={finaleStars} /> : null}
    </div>
  );
}

/* ─── CYBER WORD GAME (MATCH3 mode) ─────────────────────────── */

// Multiple-choice, not letter-by-letter: spelling a word blind from a bank
// of loose letters barely uses the clues at all. Presenting whole-word
// options (the answer plus two same-topic decoys) makes the clue icons and
// hint actually do their job — you're matching a clue to a word, not
// guessing letters. Decoys are picked closest in length to the answer
// first, so word length alone never gives it away.
function buildWordOptions(puzzles: CyberWordPuzzle[], index: number): string[] {
  const target = puzzles[index];
  if (!target) return [];
  const candidates = shuffle(puzzles.filter((_, i) => i !== index).map((p) => p.word));
  const byCloseness = [...candidates].sort(
    (a, b) => Math.abs(a.length - target.word.length) - Math.abs(b.length - target.word.length)
  );
  const decoys = byCloseness.slice(0, 2);
  return shuffle([target.word, ...decoys]);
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
  const [options, setOptions] = useState<string[]>(() => buildWordOptions(puzzles, 0));
  const [eliminated, setEliminated] = useState<string[]>([]);
  const [selectedWrong, setSelectedWrong] = useState<string | null>(null);
  const [lives, setLives] = useState(startingLives);
  const [wordsCorrect, setWordsCorrect] = useState(0);
  const [streak, setStreak] = useState(0);
  const [streakBonus, setStreakBonus] = useState(false);
  const [screenFlash, setScreenFlash] = useState<"hit" | "miss" | null>(null);
  const [phase, setPhase] = useState<"playing" | "word-win" | "word-fail" | "done">("playing");
  const [timeLeft, setTimeLeft] = useState(config.timeLimitSec);
  const [revealUsed, setRevealUsed] = useState(false);
  const [finaleStars, setFinaleStars] = useState<number | undefined>(undefined);
  const [telemetryEvents, setTelemetryEvents] = useState<GameTelemetryEvent[]>([]);
  const [finished, setFinished] = useState<"PASSED" | "FAILED" | null>(null);
  const startedAt = useRef(Date.now());
  const totalMistakes = useRef(0);

  // Level numbers are zone-local — a Word-puzzle zone's own level 1 carries
  // this mode's walkthrough, same pattern as the other modes.
  const isTutorialLevel = stage.levelNumber === 1;
  const [tutorialDismissed, setTutorialDismissed] = useState(false);
  const showWordTutorial =
    isTutorialLevel && wordIndex === 0 && phase === "playing" && !selectedWrong && !tutorialDismissed;

  useEffect(() => {
    if (!isTutorialLevel) return;
    speakLine(
      "Read the clues, then tap the word they describe. A wrong guess costs a life."
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  // New set of word options each time the target word changes
  useEffect(() => {
    if (!puzzle) return;
    setOptions(buildWordOptions(puzzles, wordIndex));
    setEliminated([]);
    setSelectedWrong(null);
    setRevealUsed(false);
    setPhase("playing");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wordIndex]);

  // Streak reward: a 3-in-a-row streak eliminates a wrong option for free
  useEffect(() => {
    if (streak === 3 && !revealUsed && !finished && phase === "playing") {
      eliminateOne();
      setStreakBonus(true);
      playStreakHit();
      window.setTimeout(() => setStreakBonus(false), 1800);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
        boostersUsed: revealUsed ? ["ELIMINATE_OPTION"] : [],
        mistakes: Array.from({ length: totalMistakes.current }, (_, i) => ({ type: "WRONG_WORD", index: i })),
        telemetryEvents: [...telemetryEvents, ev]
      });
    }, 1600);
  }

  // One tap decides the word — right or wrong, no partial credit, so the
  // clue icons and hint are what actually carry the round.
  function chooseWord(word: string) {
    if (phase !== "playing" || !puzzle || eliminated.includes(word)) return;

    if (word === targetWord) {
      triggerFlash("hit");
      setPhase("word-win");
      const nextCorrect = wordsCorrect + 1;
      const nextStreak = streak + 1;
      setWordsCorrect(nextCorrect);
      setStreak(nextStreak);

      setTelemetryEvents((prev) => [...prev, telemetryEvent(
        "SECURE_CHOICE_SELECTED", stage.topic, "LOW", startedAt.current,
        { word: targetWord }
      )]);

      window.setTimeout(() => {
        const nextIdx = wordIndex + 1;
        if (nextIdx >= puzzles.length) {
          endGame(nextCorrect >= passThreshold ? "PASSED" : "FAILED");
        } else {
          setWordIndex(nextIdx);
        }
      }, 1200);
    } else {
      triggerFlash("miss");
      totalMistakes.current += 1;
      setSelectedWrong(word);
      setPhase("word-fail");
      const nextLives = lives - 1;
      setLives(nextLives);
      setStreak(0);

      setTelemetryEvents((prev) => [...prev, telemetryEvent(
        "RISKY_CHOICE_SELECTED", stage.topic, "MEDIUM", startedAt.current,
        { word: word, expected: targetWord }
      )]);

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

  // Fifty-fifty style hint: takes one wrong option off the board, never the
  // answer itself. One use per word.
  function eliminateOne() {
    if (!puzzle || revealUsed || phase !== "playing") return;
    const wrongOptions = options.filter((word) => word !== targetWord && !eliminated.includes(word));
    if (wrongOptions.length === 0) return;
    setRevealUsed(true);
    setEliminated((prev) => [...prev, pickRandom(wrongOptions)]);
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

      {showWordTutorial ? (
        <TutorialBanner
          onSkip={() => setTutorialDismissed(true)}
          text="Read the clues · tap the word they describe · a wrong guess costs a life"
        />
      ) : null}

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

      {/* Word options — one clue, three same-length words, one right answer */}
      <div className="word-options-grid">
        {options.map((word) => {
          const isTarget = word === targetWord;
          const isEliminated = eliminated.includes(word);
          const revealAnswer = phase !== "playing" && isTarget;
          const showWrong = phase === "word-fail" && selectedWrong === word;
          return (
            <button
              key={word}
              className={[
                "word-option-btn",
                phase === "playing" && !isEliminated ? "is-idle" : "",
                isEliminated ? "is-eliminated" : "",
                revealAnswer ? "is-correct" : "",
                showWrong ? "is-wrong" : "",
                phase !== "playing" && !revealAnswer && !showWrong ? "is-dimmed" : ""
              ].filter(Boolean).join(" ")}
              disabled={phase !== "playing" || isEliminated}
              onClick={() => chooseWord(word)}
              type="button"
            >
              {word}
            </button>
          );
        })}
      </div>

      {/* Power move */}
      {phase === "playing" && effectivePowerMovesUnlocked ? (
        <div className="word-power-bar">
          <button
            className="reveal-step-btn"
            disabled={revealUsed}
            onClick={eliminateOne}
            type="button"
          >
            💡 Eliminate One
          </button>
        </div>
      ) : null}

      {streakBonus ? (
        <div className="streak-bonus-toast" aria-live="polite">🔥 Streak Bonus — a wrong option eliminated!</div>
      ) : null}

      {finished ? <MissionFinale outcome={finished} stars={finaleStars} /> : null}
    </div>
  );
}

/* ─── MYSTERY CHALLENGE (cross-zone capstone) ─────────────────
   Not wired through completeGameSession — there's no real GameStage
   behind a challenge, so GameLandingPage gives this its own onComplete
   that just computes a local result. Everything else (timer, lives,
   streak, reveal-then-advance) mirrors Sort & Escalate's single-card-at-
   a-time pattern, generalized to a variable 2-4 option card instead of
   the fixed three sort actions. */

export type MysteryResult = {
  outcome: "PASSED" | "FAILED";
  stars: number;
  correct: number;
  total: number;
};

export function MysteryMission({
  title,
  cards,
  onComplete
}: {
  title: string;
  cards: MysteryCard[];
  onComplete: (result: MysteryResult) => void;
}) {
  const perCardSeconds = 22;
  const maxMistakes = 3;

  const [cardIndex, setCardIndex] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [mistakeCount, setMistakeCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [screenFlash, setScreenFlash] = useState<"hit" | "miss" | null>(null);
  const [finished, setFinished] = useState<"PASSED" | "FAILED" | null>(null);
  const [finaleStars, setFinaleStars] = useState<number | undefined>(undefined);
  const [timeLeft, setTimeLeft] = useState(perCardSeconds);
  const finishedRef = useRef(false);
  const pausedRef = useRef(false);
  const timeLeftRef = useRef(perCardSeconds);
  const card = cards[cardIndex];

  useEffect(() => {
    speakLine(`${title}. Mixed scenarios from every zone in this challenge — read each one carefully.`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function triggerFlash(type: "hit" | "miss") {
    setScreenFlash(type);
    if (type === "hit") playCorrect(); else playWrong();
    window.setTimeout(() => setScreenFlash(null), 480);
  }

  function finish(outcome: "PASSED" | "FAILED", finalCorrect = correct) {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const stars = outcome === "FAILED" ? 0 : mistakeCount === 0 ? 3 : mistakeCount <= 1 ? 2 : 1;
    setFinished(outcome);
    setFinaleStars(stars);
    if (outcome === "PASSED") playMissionClear(); else playMissionFail();
    window.setTimeout(() => {
      onComplete({ outcome, stars, correct: finalCorrect, total: cards.length });
    }, 1600);
  }

  useEffect(() => {
    timeLeftRef.current = perCardSeconds;
    setTimeLeft(perCardSeconds);
    pausedRef.current = false;
    const timer = window.setInterval(() => {
      if (finishedRef.current || pausedRef.current) return;
      timeLeftRef.current = Math.max(0, timeLeftRef.current - 1);
      setTimeLeft(timeLeftRef.current);
      if (timeLeftRef.current <= 0) {
        pausedRef.current = true;
        handleTimeout();
      }
    }, 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardIndex]);

  function advance(nextCorrect: number, nextMistakeCount: number) {
    window.setTimeout(() => {
      setPickedId(null);
      setTimedOut(false);
      const nextIndex = cardIndex + 1;
      if (nextMistakeCount >= maxMistakes) {
        finish("FAILED", nextCorrect);
      } else if (nextIndex >= cards.length) {
        finish(nextCorrect >= Math.ceil(cards.length * 0.6) ? "PASSED" : "FAILED", nextCorrect);
      } else {
        setCardIndex(nextIndex);
      }
    }, 1800);
  }

  function handleTimeout() {
    if (finished || !card) return;
    setTimedOut(true);
    triggerFlash("miss");
    setStreak(0);
    const nextMistakeCount = mistakeCount + 1;
    setMistakeCount(nextMistakeCount);
    advance(correct, nextMistakeCount);
  }

  function choose(optionId: string) {
    if (finished || pickedId || pausedRef.current || !card) return;
    pausedRef.current = true;
    setPickedId(optionId);
    const wasCorrect = optionId === card.correctOptionId;

    if (wasCorrect) {
      triggerFlash("hit");
      const nextCorrect = correct + 1;
      setCorrect(nextCorrect);
      setStreak((s) => s + 1);
      advance(nextCorrect, mistakeCount);
    } else {
      triggerFlash("miss");
      setStreak(0);
      const nextMistakeCount = mistakeCount + 1;
      setMistakeCount(nextMistakeCount);
      advance(correct, nextMistakeCount);
    }
  }

  if (!card) {
    return (
      <div className="cyber-ops-surface">
        <div className="cyber-unavailable">
          <h2>No challenge cards available</h2>
          <p>Clear a few more levels across this challenge's zones first, then try again.</p>
        </div>
      </div>
    );
  }

  const timerPct = perCardSeconds > 0 ? (timeLeft / perCardSeconds) * 100 : 0;
  const timerCircumference = 2 * Math.PI * 40;
  const timerDanger = timeLeft <= Math.max(3, Math.floor(perCardSeconds * 0.3));
  const revealNow = Boolean(pickedId) || timedOut;

  return (
    <div className="cyber-ops-surface sort-mode">
      {screenFlash ? <div className={`cyber-screen-flash is-${screenFlash}`} aria-hidden="true" /> : null}

      <div className="compare-hud">
        <div className="sort-hud-timer">
          <svg viewBox="0 0 90 90" width="46" height="46" aria-label={`${timeLeft} seconds remaining on this card`}>
            <circle cx="45" cy="45" r="40" className="timer-track-circle" />
            <circle
              cx="45" cy="45" r="40"
              className="timer-fill-circle"
              style={{
                strokeDasharray: timerCircumference,
                strokeDashoffset: timerCircumference * (1 - timerPct / 100),
                stroke: timerDanger ? "#ff6b6b" : "#5fd0c5",
                transition: "stroke-dashoffset 0.9s linear, stroke 0.5s"
              }}
            />
          </svg>
          <span className={timerDanger ? "is-danger" : ""}>{timeLeft}s</span>
        </div>
        <div className="compare-hud-progress">
          <span className="kicker">{card.zone} · {card.mechanicLabel}</span>
          <strong>{cardIndex + 1} / {cards.length}</strong>
        </div>
        {streak >= 2 ? <span className="seq-streak-pip">🔥×{streak}</span> : null}
      </div>

      <div className="call-transcript">
        <span className="call-role">{card.zone}</span>
        <p className="call-line">{card.prompt}</p>
        {revealNow ? <span className="maze-door-detail">{card.explanation}</span> : null}
      </div>

      <div className="sort-actions-grid mystery-options-grid">
        {card.options.map((option) => {
          const isPicked = pickedId === option.id;
          const showAsCorrect = revealNow && option.id === card.correctOptionId;
          const showAsWrong = revealNow && isPicked && option.id !== card.correctOptionId;
          return (
            <button
              key={option.id}
              className={[
                "word-option-btn",
                "mystery-option-btn",
                pickedId || timedOut ? "" : "is-idle",
                showAsCorrect ? "is-correct" : "",
                showAsWrong ? "is-wrong" : ""
              ].filter(Boolean).join(" ")}
              disabled={Boolean(pickedId) || timedOut}
              onClick={() => choose(option.id)}
              type="button"
            >
              {option.label}
            </button>
          );
        })}
      </div>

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
