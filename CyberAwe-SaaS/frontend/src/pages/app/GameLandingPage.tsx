import { type CSSProperties, type ReactNode, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowLeft,
  BadgeCheck,
  BatteryCharging,
  ChevronRight,
  Crosshair,
  Flame,
  Gamepad2,
  Layers3,
  Lock,
  MailWarning,
  Map as MapIcon,
  Medal,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Star,
  Target,
  Trophy,
  X,
  Zap
} from "lucide-react";
import { type GameMode, type Match3Result, getMissionConfig } from "../../game/gameTypes";
import {
  type GameLeaderboard,
  type GameLeaderboardEntry,
  type GameLeaderboardPeriod,
  type GameLeaderboardScope,
  type GameCoachingFeedback,
  type GameProfile,
  type GameSession,
  type GameStage,
  completeGameSession,
  getGameLeaderboard,
  getGameProfile,
  getGameStages,
  startGameSession
} from "../../lib/api";
import { AnimatedNumber } from "../../components/AnimatedNumber";

const CyberGameEngine = lazy(() =>
  import("../../game/CyberGameEngine").then((module) => ({ default: module.CyberGameEngine }))
);

const SELECTED_STAGE_STORAGE_KEY = "cyberaw3h-game-selected-stage";

type MissionOutcome = Match3Result["outcome"] | "ABANDONED";

// ── XP Level System ────────────────────────────────────────────────
const LEVEL_THRESHOLDS = [
  { level: 1,  xp: 0,      title: "Initiate"    },
  { level: 2,  xp: 200,    title: "Scout"        },
  { level: 3,  xp: 500,    title: "Analyst"      },
  { level: 4,  xp: 900,    title: "Responder"    },
  { level: 5,  xp: 1500,   title: "Defender"     },
  { level: 6,  xp: 2500,   title: "Engineer"     },
  { level: 7,  xp: 4000,   title: "Specialist"   },
  { level: 8,  xp: 6000,   title: "Guardian"     },
  { level: 9,  xp: 9000,   title: "Architect"    },
  { level: 10, xp: 13000,  title: "Sentinel"     },
  { level: 11, xp: 18000,  title: "Commander"    },
  { level: 12, xp: 25000,  title: "Director"     },
  { level: 13, xp: 34000,  title: "Operator"     },
  { level: 14, xp: 45000,  title: "Warden"       },
  { level: 15, xp: 60000,  title: "Vanguard"     },
  { level: 16, xp: 78000,  title: "Enforcer"     },
  { level: 17, xp: 100000, title: "Paragon"      },
  { level: 18, xp: 126000, title: "Phantom"      },
  { level: 19, xp: 158000, title: "Oracle"       },
  { level: 20, xp: 200000, title: "Omega Sentinel" }
] as const;

type LevelThreshold = (typeof LEVEL_THRESHOLDS)[number];

function getPlayerLevel(xp: number) {
  let current: LevelThreshold = LEVEL_THRESHOLDS[0];
  let next: LevelThreshold | null = LEVEL_THRESHOLDS[1];
  for (let i = LEVEL_THRESHOLDS.length - 1; i >= 0; i--) {
    if (xp >= LEVEL_THRESHOLDS[i].xp) {
      current = LEVEL_THRESHOLDS[i];
      next = LEVEL_THRESHOLDS[i + 1] ?? null;
      break;
    }
  }
  const span = next ? next.xp - current.xp : 1;
  const earned = xp - current.xp;
  return {
    level: current.level,
    title: current.title,
    progress: next ? Math.min(100, Math.round((earned / span) * 100)) : 100,
    nextLevelXp: next?.xp ?? null
  };
}

function getPlayStreak(recentSessions: unknown[]): number {
  let streak = 0;
  for (const s of recentSessions) {
    const session = s as { outcome?: string };
    if (session?.outcome === "PASSED") {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}

// ── Milestone Celebration ──────────────────────────────────────────
type MilestoneType = "LEVEL_UP" | "PERFECT_SCORE" | "FIRST_MISSION" | "STREAK";
type MilestoneData = {
  type: MilestoneType;
  level?: number;
  levelTitle?: string;
  stars?: number;
  streakCount?: number;
  xpEarned?: number;
};

function MilestoneCelebration({ milestone, onClose }: { milestone: MilestoneData; onClose: () => void }) {
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    timerRef.current = window.setTimeout(onClose, 3400);
    return () => { if (timerRef.current) window.clearTimeout(timerRef.current); };
  }, [onClose]);

  const config = {
    LEVEL_UP: {
      icon: <Zap size={36} />,
      headline: `LEVEL ${milestone.level}`,
      sub: `You are now a Cyber ${milestone.levelTitle}`,
      className: "is-levelup"
    },
    PERFECT_SCORE: {
      icon: <Trophy size={36} />,
      headline: "PERFECT SCORE",
      sub: "3 stars — flawless mission execution",
      className: "is-perfect"
    },
    FIRST_MISSION: {
      icon: <BadgeCheck size={36} />,
      headline: "FIRST BLOOD",
      sub: milestone.xpEarned ? `+${milestone.xpEarned} XP unlocked` : "First mission cleared — you're on the board",
      className: "is-first"
    },
    STREAK: {
      icon: <Flame size={36} />,
      headline: `${milestone.streakCount}-MISSION STREAK`,
      sub: "Consecutive correct decisions recorded",
      className: "is-streak"
    }
  }[milestone.type];

  return (
    <div className={`milestone-celebration ${config.className}`} aria-live="assertive" onClick={onClose}>
      <div className="milestone-burst" aria-hidden="true" />
      <div className="milestone-burst milestone-burst-2" aria-hidden="true" />
      <div className="milestone-inner">
        <div className="milestone-icon">{config.icon}</div>
        <strong className="milestone-headline">{config.headline}</strong>
        <span className="milestone-sub">{config.sub}</span>
        <div className="milestone-stars">
          {[0, 1, 2].map((i) => (
            <Star key={i} size={20} className={milestone.stars && i < milestone.stars ? "ms-star earned" : "ms-star"} style={{ animationDelay: `${0.2 + i * 0.15}s` }} />
          ))}
        </div>
        <button className="milestone-dismiss" type="button" onClick={onClose}>Tap to continue</button>
      </div>
    </div>
  );
}

type MissionResultState = {
  session: GameSession;
  stage: GameStage;
  outcome: MissionOutcome;
  mistakes: number;
  behavior: string;
  recommendation: string;
  badgeLabel: string;
  coachingFeedback: GameCoachingFeedback | null;
  nextStageId: string | null;
  nextStageTitle: string | null;
};

export function GameLandingPage({
  token,
  onNavigate
}: {
  token: string;
  onNavigate: (path: string) => void;
}) {
  const [profile, setProfile] = useState<GameProfile | null>(null);
  const [stages, setStages] = useState<GameStage[]>([]);
  const [selectedStageId, setSelectedStageId] = useState(() =>
    localStorage.getItem(SELECTED_STAGE_STORAGE_KEY)
  );
  const [briefingStage, setBriefingStage] = useState<GameStage | null>(null);
  const [activeSession, setActiveSession] = useState<GameSession | null>(null);
  const [activeStage, setActiveStage] = useState<GameStage | null>(null);
  const [missionResult, setMissionResult] = useState<MissionResultState | null>(null);
  const [leaderboard, setLeaderboard] = useState<GameLeaderboard | null>(null);
  const [leaderboardScope, setLeaderboardScope] = useState<GameLeaderboardScope>("global");
  const [leaderboardPeriod, setLeaderboardPeriod] = useState<GameLeaderboardPeriod>("weekly");
  const [notice, setNotice] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [activeMilestone, setActiveMilestone] = useState<MilestoneData | null>(null);
  const prevXpRef = useRef<number | null>(null);
  const prevCompletedRef = useRef<number | null>(null);

  const totalStars = useMemo(
    () => Object.values(profile?.stars ?? {}).reduce((total, stars) => total + stars, 0),
    [profile]
  );
  const clearedStageCount = useMemo(
    () => Object.values(profile?.stars ?? {}).filter((stars) => stars >= 1).length,
    [profile]
  );
  const unlockedStageCount = useMemo(() => stages.filter((stage) => stage.unlocked).length, [stages]);
  const continueStage = useMemo(() => getContinueStage(stages), [stages]);
  const selectedStage = useMemo(
    () =>
      stages.find((stage) => stage.id === selectedStageId) ??
      continueStage ??
      stages[0] ??
      null,
    [continueStage, selectedStageId, stages]
  );
  const progressPercent = stages.length ? Math.round((clearedStageCount / stages.length) * 100) : 0;
  const averageStars = clearedStageCount ? (totalStars / clearedStageCount).toFixed(1) : "0.0";
  const powerMovesUnlocked = clearedStageCount >= 4;
  const playerLevel = useMemo(() => getPlayerLevel(profile?.xp ?? 0), [profile?.xp]);
  const playStreak = useMemo(() => getPlayStreak((profile as { recentSessions?: unknown[] } | null)?.recentSessions ?? []), [profile]);

  const refresh = useCallback(async () => {
    const [profileResponse, stagesResponse, leaderboardResponse] = await Promise.all([
      getGameProfile(token),
      getGameStages(token),
      getGameLeaderboard(token, { scope: leaderboardScope, period: leaderboardPeriod })
    ]);
    setProfile(profileResponse.profile);
    setStages(stagesResponse.stages);
    setLeaderboard(leaderboardResponse.leaderboard);
    setIsLoadingProfile(false);
    return { profile: profileResponse.profile, stages: stagesResponse.stages };
  }, [leaderboardPeriod, leaderboardScope, token]);

  // Capture XP snapshot before a session completes so we can detect level-ups
  const snapshotBeforeComplete = useCallback(() => {
    prevXpRef.current = profile?.xp ?? null;
    prevCompletedRef.current = profile?.completedSessions ?? null;
  }, [profile]);

  useEffect(() => {
    refresh().catch((error: Error) => setNotice(error.message));
  }, [refresh]);

  useEffect(() => {
    if (!stages.length) return;

    const selectedStillExists = selectedStageId
      ? stages.some((stage) => stage.id === selectedStageId)
      : false;

    if (!selectedStillExists) {
      setSelectedStageId((continueStage ?? stages[0]).id);
    }
  }, [continueStage, selectedStageId, stages]);

  useEffect(() => {
    if (selectedStageId) localStorage.setItem(SELECTED_STAGE_STORAGE_KEY, selectedStageId);
  }, [selectedStageId]);

  async function launch(stage: GameStage) {
    setIsBusy(true);
    setNotice("");
    setMissionResult(null);
    setSelectedStageId(stage.id);

    try {
      const response = await startGameSession(token, stage.id);
      setActiveSession(response.session);
      setActiveStage(stage);
      setBriefingStage(null);
      await refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to start game session.");
    } finally {
      setIsBusy(false);
    }
  }

  const completeFromGame = useCallback(async (result: Match3Result) => {
    if (!activeSession || !activeStage) return;

    setIsBusy(true);
    setNotice("");
    snapshotBeforeComplete();
    const completedStage = activeStage;

    try {
      const response = await completeGameSession(token, {
        sessionId: activeSession.id,
        outcome: result.outcome,
        clientScore: result.clientScore,
        movesUsed: result.movesUsed,
        timeTaken: result.timeTaken,
        boostersUsed: result.boostersUsed ?? [],
        mistakes: result.mistakes,
        telemetryEvents: result.telemetryEvents ?? []
      });
      const nextState = await refresh();
      const nextStage = getContinueStage(nextState.stages);

      setActiveSession(null);
      setActiveStage(null);
      if (nextStage) setSelectedStageId(nextStage.id);

      // Milestone detection
      if (result.outcome === "PASSED") {
        const prevXp = prevXpRef.current ?? 0;
        const prevCompleted = prevCompletedRef.current ?? 0;
        const newXp = prevXp + response.session.xpEarned;
        const prevLevel = getPlayerLevel(prevXp);
        const newLevel = getPlayerLevel(newXp);

        if (newLevel.level > prevLevel.level) {
          window.setTimeout(() => setActiveMilestone({ type: "LEVEL_UP", level: newLevel.level, levelTitle: newLevel.title }), 600);
        } else if (prevCompleted === 0) {
          window.setTimeout(() => setActiveMilestone({ type: "FIRST_MISSION", xpEarned: response.session.xpEarned }), 600);
        } else if (response.session.stars === 3) {
          window.setTimeout(() => setActiveMilestone({ type: "PERFECT_SCORE", stars: 3 }), 600);
        }
      }

      setMissionResult({
        session: response.session,
        stage: completedStage,
        outcome: result.outcome,
        mistakes: result.mistakes.length,
        behavior: getBehaviorTested(completedStage),
        recommendation:
          response.coachingFeedback?.summary ??
          getPostMissionRecommendation(completedStage, result.outcome, result.mistakes.length),
        badgeLabel: getBadgeLabel(completedStage, response.session.stars),
        coachingFeedback: response.coachingFeedback,
        nextStageId: nextStage?.id ?? null,
        nextStageTitle: nextStage?.title ?? null
      });
      setNotice("Mission evidence captured. Your game result is now part of the human-risk model.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to complete game session.");
    } finally {
      setIsBusy(false);
    }
  }, [activeSession, activeStage, refresh, token]);

  const abandonSession = useCallback(async () => {
    if (!activeSession) return;

    setIsBusy(true);
    setNotice("");

    try {
      await completeGameSession(token, {
        sessionId: activeSession.id,
        outcome: "ABANDONED",
        clientScore: 0,
        movesUsed: 0,
        timeTaken: 0,
        boostersUsed: [],
        mistakes: [{ type: "PLAYER_EXITED_STAGE" }],
        telemetryEvents: [
          {
            type: "MISSION_ABANDONED",
            topic: activeSession.topic,
            severity: "LOW",
            timestampOffsetMs: 0,
            details: { reason: "PLAYER_EXITED_STAGE" }
          }
        ]
      });
      setActiveSession(null);
      setActiveStage(null);
      await refresh();
      setNotice("Stage abandoned. Your campaign map is still saved.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to abandon game session.");
    } finally {
      setIsBusy(false);
    }
  }, [activeSession, refresh, token]);

  return (
    <section className="game-world-page">
      <div className="game-world-gridlines" aria-hidden="true" />

      <header className="game-world-topbar">
        <button className="game-exit-button" onClick={() => onNavigate("/app/dashboard")} type="button">
          <ArrowLeft size={18} />
          Dashboard
        </button>

        <div className="game-world-title">
          <span className="kicker">CyberAw3h Game Mode</span>
          <h1>Nexus Defense Map</h1>
        </div>

        <div className="game-world-status" aria-label="Game profile status">
          <div className="game-level-pill">
            <span className="level-badge">Lv {playerLevel.level}</span>
            <div className="level-info">
              <span>Cyber {playerLevel.title}</span>
              <div className="level-bar"><div className="level-bar-fill" style={{ width: `${playerLevel.progress}%` }} /></div>
            </div>
          </div>
          <StatusPill icon={<BatteryCharging size={17} />} label="Chips" value={profile ? `${profile.chips}/${profile.maxChips}` : "--"} />
          <StatusPill icon={<Sparkles size={17} />} label="XP" value={(profile?.xp ?? 0).toString()} />
          <StatusPill icon={<Star size={17} />} label="Stars" value={totalStars.toString()} />
          {playStreak >= 2 ? <StatusPill icon={<Flame size={17} />} label="Streak" value={`${playStreak}🔥`} /> : null}
        </div>
      </header>

      {activeMilestone ? (
        <MilestoneCelebration milestone={activeMilestone} onClose={() => setActiveMilestone(null)} />
      ) : null}

      {notice ? <div className="game-world-notice">{notice}</div> : null}
      {!stages.length && !activeSession ? (
        <div className="game-world-notice">
          Loading your department mission map. ICT, Finance, HR, Student, and Executive routes are filtered by your profile.
        </div>
      ) : null}
      {missionResult ? (
        <MissionResultPanel
          result={missionResult}
          onClose={() => setMissionResult(null)}
          onReplay={() => {
            setSelectedStageId(missionResult.stage.id);
            setBriefingStage(missionResult.stage);
            setMissionResult(null);
          }}
          onNext={() => {
            if (missionResult.nextStageId) setSelectedStageId(missionResult.nextStageId);
            setMissionResult(null);
          }}
        />
      ) : null}

      {briefingStage ? (
        <GameFullscreenShell
          isBusy={isBusy}
          onExit={() => setBriefingStage(null)}
          stage={briefingStage}
          title="Mission Briefing"
        >
          <MissionBriefing
            onExit={() => setBriefingStage(null)}
            onSkip={() => void launch(briefingStage)}
            onStart={() => void launch(briefingStage)}
            powerMovesUnlocked={powerMovesUnlocked}
            stage={briefingStage}
          />
        </GameFullscreenShell>
      ) : null}

      {activeSession && activeStage ? (
        <GameFullscreenShell
          isBusy={isBusy}
          onExit={abandonSession}
          stage={activeStage}
          title="Mission Active"
        >
          <Suspense fallback={<div className="playable-loading">Loading game engine...</div>}>
            <CyberGameEngine
              onComplete={completeFromGame}
              powerMovesUnlocked={powerMovesUnlocked}
              stage={activeStage}
            />
          </Suspense>
        </GameFullscreenShell>
      ) : null}

      <main className="game-world-layout">
        <aside className="game-command-panel">
          <div className="game-operator-card">
            <span className="kicker">Current Run</span>
            <h2>{continueStage ? `Level ${continueStage.levelNumber}` : "Syncing"}</h2>
            <p>{continueStage?.title ?? "Loading the campaign map and saved progress."}</p>
          </div>

          <div className="game-progress-ring" style={{ "--progress": progressPercent } as CSSProperties}>
            <div>
              <strong><AnimatedNumber value={`${progressPercent}%`} /></strong>
              <span>Campaign</span>
            </div>
          </div>

          <div className="game-action-stack">
            <button
              className="game-primary-action"
              disabled={!selectedStage || !canPlayStage(selectedStage, profile) || isBusy}
              onClick={() => selectedStage && setBriefingStage(selectedStage)}
              type="button"
            >
              <Play size={18} />
              Mission Briefing
            </button>
            <button
              className="game-secondary-action"
              disabled={!selectedStage || !canPlayStage(selectedStage, profile) || isBusy}
              onClick={() => selectedStage && void launch(selectedStage)}
              type="button"
            >
              <Zap size={18} />
              Quick Deploy
            </button>
            <button
              className="game-secondary-action"
              disabled={!continueStage}
              onClick={() => continueStage && setSelectedStageId(continueStage.id)}
              type="button"
            >
              <ChevronRight size={18} />
              Continue Path
            </button>
          </div>

          <div className="game-systems-list">
            <SystemRow label="Unlocked stages" value={`${unlockedStageCount}/${stages.length || "--"}`} />
            <SystemRow label="Power moves" value={powerMovesUnlocked ? "Online" : `${clearedStageCount}/10`} />
            <SystemRow label="Next chip" value={formatNextRegen(profile?.nextRegenerationAt)} />
          </div>
        </aside>

        <section className="cyber-map-panel" aria-label="Cyber Nexus campaign map">
          <div className="cyber-map-heading">
            <div>
              <span className="kicker">Campaign Map</span>
              <h2>Cyber Nexus</h2>
            </div>
            <div className="map-heading-meta">
              <MapIcon size={20} />
              <span><AnimatedNumber value={clearedStageCount} /> cleared</span>
            </div>
          </div>

          <div className="cyber-map-route">
            {isLoadingProfile
              ? Array.from({ length: 6 }, (_, i) => (
                  <div className="map-stage-node is-loading" key={i} aria-hidden="true">
                    <span className="skeleton skeleton-line short" />
                    <span className="skeleton skeleton-line medium" />
                  </div>
                ))
              : stages.length === 0
                ? (
                  <div className="game-map-empty">
                    <MapIcon size={24} />
                    <strong>Mission map loading</strong>
                    <span>CyberAw3h is checking your department and role before showing playable stages.</span>
                  </div>
                )
                : stages.map((stage) => (
                  <StageNode
                    isSelected={selectedStage?.id === stage.id}
                    key={stage.id}
                    onSelect={() => setSelectedStageId(stage.id)}
                    profile={profile}
                    stage={stage}
                    status={getStageStatus(stage, continueStage)}
                  />
                ))}
          </div>
        </section>

        <aside className="game-intel-panel">
          {selectedStage ? (
            <>
              <SelectedStagePanel
                profile={profile}
                powerMovesUnlocked={powerMovesUnlocked}
                selectedStage={selectedStage}
                stages={stages}
              />
              <div className="game-analytics-panel">
                <span className="kicker">Player Analytics</span>
                <div className="analytics-grid">
                  <AnalyticsTile icon={<BadgeCheck size={18} />} label="Average stars" value={averageStars} />
                  <AnalyticsTile icon={<Activity size={18} />} label="Sessions" value={(profile?.completedSessions ?? 0).toString()} />
                  <AnalyticsTile icon={<Layers3 size={18} />} label="Unlocked" value={unlockedStageCount.toString()} />
                  <AnalyticsTile icon={<ShieldCheck size={18} />} label="Cleared" value={clearedStageCount.toString()} />
                </div>
              </div>
              <LeaderboardPanel
                leaderboard={leaderboard}
                period={leaderboardPeriod}
                scope={leaderboardScope}
                onPeriodChange={setLeaderboardPeriod}
                onScopeChange={setLeaderboardScope}
              />
            </>
          ) : (
            <div className="game-intel-empty">Loading mission data...</div>
          )}
        </aside>
      </main>
    </section>
  );
}

function StatusPill({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="game-status-pill">
      {icon}
      <span>{label}</span>
      <strong><AnimatedNumber value={value} /></strong>
    </div>
  );
}

function SystemRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="game-system-row">
      <span>{label}</span>
      <strong><AnimatedNumber value={value} /></strong>
    </div>
  );
}

function AnalyticsTile({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="analytics-tile">
      {icon}
      <span>{label}</span>
      <strong><AnimatedNumber value={value} /></strong>
    </div>
  );
}

function MissionResultPanel({
  result,
  onClose,
  onReplay,
  onNext
}: {
  result: MissionResultState;
  onClose: () => void;
  onReplay: () => void;
  onNext: () => void;
}) {
  const passed = result.outcome === "PASSED";

  return (
    <section className={passed ? "mission-result-panel is-passed" : "mission-result-panel"} aria-label="Mission results">
      <div className="mission-result-hero">
        <span className="result-emblem">
          {passed ? <Trophy size={26} /> : <Target size={26} />}
        </span>
        <div>
          <span className="kicker">{passed ? "Mission Cleared" : "Mission Debrief"}</span>
          <h2>{result.stage.title}</h2>
          <p>{result.recommendation}</p>
        </div>
      </div>

      <div className={passed ? "mission-verdict-strip is-passed" : "mission-verdict-strip"}>
        <strong>{passed ? "Behavior evidence improved" : "Behavior gap found"}</strong>
        <span>
          {passed
            ? "This result strengthens your department score and unlocks harder practice."
            : "The next replay should focus on the specific decision mistakes listed below."}
        </span>
      </div>

      <div className="mission-result-metrics">
        <ResultMetric label="Score" value={result.session.score.toString()} />
        <ResultMetric label="Stars" value={`${result.session.stars}/3`} />
        <ResultMetric label="XP" value={`+${result.session.xpEarned}`} />
        <ResultMetric label="Mistakes" value={result.mistakes.toString()} />
      </div>

      <div className="mission-result-reward">
        <BadgeCheck size={18} />
        <div>
          <strong>{passed ? "Reward feedback captured" : "Micro-remediation unlocked"}</strong>
          <span>
            {passed
              ? `You earned ${result.session.stars} star(s), ${result.session.xpEarned} XP, and ${result.badgeLabel}.`
              : result.coachingFeedback?.microLesson.retryPrompt ??
                "Mistakes were logged as coaching evidence so the next recommendation can target the weak behavior."}
          </span>
        </div>
      </div>

      {!passed && result.coachingFeedback ? (
        <div className="mission-remediation-panel">
          <div>
            <span>{result.coachingFeedback.microLesson.durationSeconds}s reset</span>
            <strong>{result.coachingFeedback.microLesson.title}</strong>
          </div>
          <ul>
            {result.coachingFeedback.microLesson.bullets.map((bullet) => (
              <li key={bullet}>{bullet}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {result.coachingFeedback?.mistakeInsights.length ? (
        <div className="mission-mistake-panel">
          <strong>Decision feedback</strong>
          {result.coachingFeedback.mistakeInsights.slice(0, 3).map((insight, index) => (
            <div className={`mistake-insight severity-${insight.severity.toLowerCase()}`} key={`${insight.type}-${index}`}>
              <span>{insight.title}</span>
              <p>{insight.detail}</p>
            </div>
          ))}
        </div>
      ) : null}

      <div className="mission-result-learning">
        <div>
          <span>Behavior tested</span>
          <strong>{result.behavior}</strong>
        </div>
        <div>
          <span>Badge moment</span>
          <strong>{result.badgeLabel}</strong>
        </div>
        <div>
          <span>Evidence captured</span>
          <strong>Score, mistakes, telemetry</strong>
        </div>
        <div>
          <span>Recommended module</span>
          <strong>{result.coachingFeedback?.adaptiveNextStep.label ?? result.stage.topic}</strong>
        </div>
        <div>
          <span>Next unlock</span>
          <strong>{result.nextStageTitle ?? "Replay for more stars"}</strong>
        </div>
        {result.coachingFeedback ? (
          <>
            <div>
              <span>Adaptive reason</span>
              <strong>{result.coachingFeedback.adaptiveNextStep.reason}</strong>
            </div>
            <div>
              <span>Team signal</span>
              <strong>{result.coachingFeedback.teamSignal.label}</strong>
            </div>
          </>
        ) : null}
      </div>

      {result.coachingFeedback?.rolePractice.length ? (
        <div className="mission-role-practice">
          <strong>Role-based practice ideas</strong>
          <div>
            {result.coachingFeedback.rolePractice.slice(0, 4).map((practice) => (
              <span key={`${practice.role}-${practice.scenario}`}>
                <b>{practice.role}</b> {practice.scenario}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      <div className="mission-result-actions">
        <button className="game-primary-action" disabled={!result.nextStageId} onClick={onNext} type="button">
          <ChevronRight size={18} />
          Next Mission
        </button>
        <button className="game-secondary-action" onClick={onReplay} type="button">
          <RotateCcw size={18} />
          Replay
        </button>
        <button className="game-secondary-action" onClick={onClose} type="button">
          Close
        </button>
      </div>
    </section>
  );
}

function ResultMetric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span>{label}</span>
      <strong><AnimatedNumber value={value} /></strong>
    </div>
  );
}

function LeaderboardPanel({
  leaderboard,
  scope,
  period,
  onScopeChange,
  onPeriodChange
}: {
  leaderboard: GameLeaderboard | null;
  scope: GameLeaderboardScope;
  period: GameLeaderboardPeriod;
  onScopeChange: (scope: GameLeaderboardScope) => void;
  onPeriodChange: (period: GameLeaderboardPeriod) => void;
}) {
  const entries = leaderboard?.entries ?? [];
  const currentUser = leaderboard?.currentUser ?? null;
  const podiumEntries = entries.slice(0, 3);
  const listedEntries = entries.slice(0, 8);

  return (
    <div className="game-leaderboard-panel">
      <div className="leaderboard-heading">
        <div>
          <span className="kicker">Leaderboard</span>
          <h3>Cyber Chips rankings</h3>
        </div>
        <Medal size={22} />
      </div>

      <div className="leaderboard-controls" aria-label="Leaderboard filters">
        {(["global", "department"] as GameLeaderboardScope[]).map((item) => (
          <button className={scope === item ? "is-active" : ""} key={item} onClick={() => onScopeChange(item)} type="button">
            {item === "global" ? "Global" : "Department"}
          </button>
        ))}
        {(["weekly", "monthly", "all"] as GameLeaderboardPeriod[]).map((item) => (
          <button className={period === item ? "is-active" : ""} key={item} onClick={() => onPeriodChange(item)} type="button">
            {formatLeaderboardPeriod(item)}
          </button>
        ))}
      </div>

      <div className="leaderboard-summary">
        <span><AnimatedNumber value={leaderboard?.summary.participants ?? 0} /> ranked</span>
        <span><AnimatedNumber value={leaderboard?.summary.sessions ?? 0} /> mission(s)</span>
        {leaderboard?.summary.department ? <span>{leaderboard.summary.department}</span> : null}
      </div>

      {podiumEntries.length > 0 ? (
        <div className="leaderboard-podium" aria-label="Top leaderboard positions">
          {podiumEntries.map((entry) => (
            <LeaderboardPodiumCard entry={entry} key={entry.userId} />
          ))}
        </div>
      ) : null}

      <div className="leaderboard-list">
        {entries.length > 0 ? (
          listedEntries.map((entry) => (
            <div className={entry.isCurrentUser ? "leaderboard-row is-current" : "leaderboard-row"} key={entry.userId}>
              <strong className="leaderboard-rank">#<AnimatedNumber value={entry.rank} /></strong>
              <div>
                <span>{entry.displayName}</span>
                <small>{entry.department ?? "Unassigned"} / <AnimatedNumber value={`${entry.passRate}%`} /> pass</small>
              </div>
              <div className="leaderboard-row-stats">
                <b><AnimatedNumber value={entry.leaderboardScore} /> pts</b>
                <small><AnimatedNumber value={entry.xp} /> XP / <AnimatedNumber value={entry.stars} /> stars</small>
              </div>
            </div>
          ))
        ) : (
          <div className="leaderboard-empty">Complete a mission to open the rankings.</div>
        )}
      </div>

      {currentUser && currentUser.rank > 8 ? (
        <div className="leaderboard-current-rank">
          <span>Your rank</span>
          <strong>#<AnimatedNumber value={currentUser.rank} /></strong>
          <small><AnimatedNumber value={currentUser.xp} /> XP / <AnimatedNumber value={currentUser.stars} /> stars</small>
        </div>
      ) : null}
    </div>
  );
}

function LeaderboardPodiumCard({ entry }: { entry: GameLeaderboardEntry }) {
  return (
    <div className={entry.isCurrentUser ? "leaderboard-podium-card is-current" : "leaderboard-podium-card"}>
      <span className={`leaderboard-medal rank-${entry.rank}`}>#{entry.rank}</span>
      <div>
        <strong>{entry.displayName}</strong>
        <small>{entry.department ?? "Unassigned"}</small>
      </div>
      <div className="leaderboard-podium-score">
        <b><AnimatedNumber value={entry.leaderboardScore} /></b>
        <span>score</span>
      </div>
      <div className="leaderboard-podium-meta">
        <span><AnimatedNumber value={`${entry.passRate}%`} /> pass</span>
        <span><AnimatedNumber value={entry.completedMissions} /> cleared</span>
      </div>
    </div>
  );
}

function StageNode({
  stage,
  profile,
  status,
  isSelected,
  onSelect
}: {
  stage: GameStage;
  profile: GameProfile | null;
  status: "cleared" | "current" | "available" | "locked";
  isSelected: boolean;
  onSelect: () => void;
}) {
  const mode = getMissionConfig(stage).mode;
  const modeCopy = getModeCopy(mode);
  const Icon = getModeIcon(mode);
  const canPlay = canPlayStage(stage, profile);
  const audienceRole = getStageAudienceRole(stage);
  const className = [
    "map-stage-node",
    `is-${status}`,
    `difficulty-${normalizeClassName(stage.difficulty)}`,
    audienceRole ? "is-role-drill" : "",
    isSelected ? "is-selected" : "",
    canPlay ? "can-play" : ""
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button className={className} onClick={onSelect} type="button">
      <span className="stage-node-level">Level {stage.levelNumber}</span>
      <span className="stage-node-status">{audienceRole ? `${formatAudienceRole(audienceRole)} Drill` : formatStageStatus(status)}</span>
      <span className="stage-node-emblem">
        {status === "locked" ? <Lock size={24} /> : <Icon size={24} />}
      </span>
      <span className="stage-node-copy">
        <strong>{stage.title}</strong>
        <small>{modeCopy.mapLabel}</small>
      </span>
      {audienceRole ? <span className="stage-node-audience">Assigned to {formatAudienceRole(audienceRole)}</span> : null}
      <span className="stage-node-stars" aria-label={`${stage.best.stars} stars`}>
        {renderStars(stage.best.stars)}
      </span>
    </button>
  );
}

function SelectedStagePanel({
  selectedStage,
  profile,
  powerMovesUnlocked,
  stages
}: {
  selectedStage: GameStage;
  profile: GameProfile | null;
  powerMovesUnlocked: boolean;
  stages: GameStage[];
}) {
  const mode = getMissionConfig(selectedStage).mode;
  const modeCopy = getModeCopy(mode);
  const canPlay = canPlayStage(selectedStage, profile);
  const previousStage = stages.find((stage) => stage.levelNumber === selectedStage.levelNumber - 1);
  const nextStage = stages.find((stage) => stage.levelNumber === selectedStage.levelNumber + 1);
  const isCleared = selectedStage.best.stars >= 1;
  const audienceRole = getStageAudienceRole(selectedStage);

  return (
    <div className="selected-stage-panel">
      <div className="selected-stage-header">
        <span className="kicker">{selectedStage.world}</span>
        <h2>{selectedStage.title}</h2>
        <p>{modeCopy.description}</p>
      </div>

      <div className="selected-stage-meta">
        <SystemRow label="Mode" value={modeCopy.label} />
        <SystemRow label="Audience" value={audienceRole ? formatAudienceRole(audienceRole) : "All users"} />
        <SystemRow label="Difficulty" value={selectedStage.difficulty} />
        <SystemRow label="XP reward" value={selectedStage.xpReward.toString()} />
        <SystemRow label="Best score" value={selectedStage.best.score.toString()} />
      </div>

      {audienceRole ? <DepartmentChallengePanel audienceRole={audienceRole} stage={selectedStage} /> : null}

      <div className="mission-scenario-card">
        <strong>{audienceRole ? `${formatAudienceRole(audienceRole)} realism layer` : "Realistic mission context"}</strong>
        <span>{getRoleMissionStory(audienceRole, selectedStage)}</span>
      </div>

      <div className="stage-objective-list">
        <strong>Mission objectives</strong>
        {formatObjectives(selectedStage).map((objective, index) => (
          <span key={`${objective}-${index}`}>{objective}</span>
        ))}
      </div>

      <div className="stage-next-flow">
        <ChevronRight size={18} />
        <div>
          <strong>{isCleared ? "Next mission route" : "Clear reward"}</strong>
          <span>
            {isCleared
              ? nextStage
                ? `${nextStage.title} is next in the campaign path.`
                : "This is the final visible mission in the current map."
              : nextStage
                ? `Earn at least one star here to unlock ${nextStage.title}.`
                : "Earn stars here to improve your leaderboard and risk evidence."}
          </span>
        </div>
      </div>

      <div className="stage-instruction-list">
        <strong>{isBriefingRecommended(selectedStage) ? "Recommended briefing" : "Quick rules"}</strong>
        {getModeInstructions(mode, powerMovesUnlocked).map((instruction, index) => (
          <span key={`${instruction}-${index}`}>{instruction}</span>
        ))}
      </div>

      {!selectedStage.unlocked ? (
        <div className="stage-lockout">
          <Lock size={18} />
          <span>Clear {previousStage?.title ?? "the previous stage"} with at least one star to unlock this route.</span>
        </div>
      ) : null}

      {selectedStage.unlocked && !canPlay ? (
        <div className="stage-lockout">
          <BatteryCharging size={18} />
          <span>Wait for a Cyber Chip before deploying.</span>
        </div>
      ) : null}
    </div>
  );
}

function DepartmentChallengePanel({ audienceRole, stage }: { audienceRole: string; stage: GameStage }) {
  const label = formatAudienceRole(audienceRole);

  return (
    <div className="department-challenge-panel">
      <div>
        <strong>{label} department challenge</strong>
        <span>{getAudienceChallengeCopy(audienceRole)}</span>
      </div>
      <div className="department-challenge-metrics">
        <span>Team score source</span>
        <strong>Department leaderboard</strong>
        <span>Mission focus</span>
        <strong>{stage.topic}</strong>
      </div>
    </div>
  );
}

function GameFullscreenShell({
  children,
  isBusy,
  onExit,
  stage,
  title
}: {
  children: ReactNode;
  isBusy: boolean;
  onExit: () => void;
  stage: GameStage;
  title: string;
}) {
  const mode = getMissionConfig(stage).mode;
  const modeCopy = getModeCopy(mode);

  return (
    <section className="game-fullscreen-shell">
      <header className="game-fullscreen-topbar">
        <div>
          <span className="kicker">{title}</span>
          <h1>{stage.title}</h1>
          <p>
            {stage.world} / Level {stage.levelNumber} / {modeCopy.label} / {stage.difficulty}
          </p>
        </div>
        <button disabled={isBusy} onClick={onExit} type="button">
          <X size={18} />
          {title === "Mission Active" ? "Abort Stage" : "Back to Map"}
        </button>
      </header>
      <div className="game-fullscreen-body">{children}</div>
    </section>
  );
}

function MissionBriefing({
  stage,
  powerMovesUnlocked,
  onStart,
  onSkip,
  onExit
}: {
  stage: GameStage;
  powerMovesUnlocked: boolean;
  onStart: () => void;
  onSkip: () => void;
  onExit: () => void;
}) {
  const config = getMissionConfig(stage);
  const modeCopy = getModeCopy(config.mode);
  const audienceRole = getStageAudienceRole(stage);

  return (
    <div className="mission-briefing">
      <div className="mission-briefing-card">
        <span className="kicker">{modeCopy.label}</span>
        <h2>{modeCopy.title}</h2>
        <p>{modeCopy.description}</p>
        <div className="mission-scenario-card">
          <strong>{audienceRole ? `${formatAudienceRole(audienceRole)} scenario` : "General awareness scenario"}</strong>
          <span>{getRoleMissionStory(audienceRole, stage)}</span>
        </div>
        <div className="briefing-grid">
          <div>
            <span>Cyber Chip Rule</span>
            <strong>Lost only if failed</strong>
          </div>
          <div>
            <span>Moves / Timer</span>
            <strong>{stage.maxMoves ?? `${config.timeLimitSec}s`}</strong>
          </div>
          <div>
            <span>XP Reward</span>
            <strong>{stage.xpReward}</strong>
          </div>
          <div>
            <span>Audience</span>
            <strong>{audienceRole ? formatAudienceRole(audienceRole) : "All users"}</strong>
          </div>
          <div>
            <span>Power Move</span>
            <strong>{powerMovesUnlocked ? "Available" : "Locked"}</strong>
          </div>
        </div>
        <div className="briefing-instructions">
          {getModeInstructions(config.mode, powerMovesUnlocked).map((instruction) => (
            <span key={instruction}>{instruction}</span>
          ))}
        </div>
        <div className="briefing-actions">
          <button className="gradient-button" onClick={onStart} type="button">
            <Play size={18} />
            Start Mission
          </button>
          <button className="secondary-action" onClick={onSkip} type="button">
            <Zap size={18} />
            Skip Briefing
          </button>
          <button className="secondary-action" onClick={onExit} type="button">
            Back to Map
          </button>
        </div>
      </div>
    </div>
  );
}

function getModeCopy(mode: GameMode) {
  if (mode === "TRIAGE") {
    return {
      label: "Inbox Triage",
      mapLabel: "Report or allow",
      title: "Decide what to report and what to allow",
      description:
        "Analyze senders, subjects, and clues under pressure. Report the threats and allow safe messages before the inbox floods."
    };
  }

  if (mode === "SEQUENCE") {
    return {
      label: "Protocol Puzzle",
      mapLabel: "Order the response",
      title: "Build the secure response sequence",
      description:
        "Assemble the right security actions in the right order. One strong chain can stop a breach from spreading."
    };
  }

  return {
    label: "Symbol Breach",
    mapLabel: "Match security symbols",
    title: "Match security symbols to clear objectives",
    description:
      "Swap adjacent security tiles, form chains of three or more, and clear the mission objectives before your moves run out."
  };
}

function getModeInstructions(mode: GameMode, powerMovesUnlocked: boolean) {
  if (mode === "TRIAGE") {
    return [
      "Report suspicious messages and allow legitimate ones.",
      "Use the sender, urgency, domain, and action request as your evidence.",
      powerMovesUnlocked ? "Analyst Hint can reveal the strongest clue once." : "Analyst Hint unlocks after 10 cleared stages."
    ];
  }

  if (mode === "SEQUENCE") {
    return [
      "Choose each security step in the safest order.",
      "Three wrong choices fail the mission.",
      powerMovesUnlocked ? "Reveal Next Step is available once per mission." : "Sequence hints unlock after 10 cleared stages."
    ];
  }

  return [
    "Swap adjacent tiles to form chains of three or more.",
    "Only objective tiles count toward the stage target.",
    powerMovesUnlocked ? "Firewall Pulse adds extra moves once per mission." : "Firewall Pulse unlocks after 10 cleared stages."
  ];
}

function getModeIcon(mode: GameMode) {
  if (mode === "TRIAGE") return MailWarning;
  if (mode === "SEQUENCE") return Crosshair;
  return Gamepad2;
}

function getContinueStage(stages: GameStage[]) {
  if (!stages.length) return null;
  return (
    stages.find((stage) => stage.unlocked && stage.best.stars < 1) ??
    [...stages].reverse().find((stage) => stage.unlocked) ??
    stages[0]
  );
}

function getStageStatus(stage: GameStage, continueStage: GameStage | null) {
  if (stage.best.stars > 0) return "cleared" as const;
  if (!stage.unlocked) return "locked" as const;
  if (continueStage?.id === stage.id) return "current" as const;
  return "available" as const;
}

function formatStageStatus(status: ReturnType<typeof getStageStatus>) {
  if (status === "cleared") return "Cleared";
  if (status === "current") return "Current";
  if (status === "locked") return "Locked";
  return "Ready";
}

function getStageAudienceRole(stage: GameStage) {
  if (stage.audienceRole) return stage.audienceRole;
  if (!Array.isArray(stage.objectives)) return null;

  for (const objective of stage.objectives) {
    if (typeof objective !== "object" || objective === null) continue;
    const item = objective as { type?: string; audienceRole?: string };
    if (item.type === "MISSION_CONFIG" && item.audienceRole) return item.audienceRole;
  }

  return null;
}

function formatAudienceRole(value: string) {
  const normalized = value.trim().toUpperCase();
  if (normalized === "IT" || normalized === "ICT") return "ICT";
  if (normalized === "HR") return "HR";
  return normalized
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(" ");
}

function getAudienceChallengeCopy(value: string) {
  const normalized = value.trim().toUpperCase();

  if (normalized === "FINANCE") {
    return "Invoice fraud, supplier banking changes, payroll lures, and payment approval pressure.";
  }

  if (normalized === "HR") {
    return "CV malware, staff data requests, onboarding files, and personal-information handling.";
  }

  if (normalized === "IT" || normalized === "ICT") {
    return "MFA resets, device health, helpdesk identity proofing, and least-privilege access.";
  }

  if (normalized === "STUDENTS" || normalized === "STUDENT") {
    return "Fake portals, bursary scams, QR phishing, and classroom account safety.";
  }

  if (normalized === "EXECUTIVES" || normalized === "EXECUTIVE") {
    return "Authority pressure, supplier exceptions, confidential requests, and high-value fraud.";
  }

  return "Department-specific practice based on the learner profile and team risk evidence.";
}

function getRoleMissionStory(audienceRole: string | null, stage: GameStage) {
  const normalized = audienceRole?.trim().toUpperCase() ?? "";

  if (normalized === "FINANCE") {
    return `You are reviewing a finance request tied to ${stage.topic}. Verify banking details, urgency pressure, and approval evidence before acting.`;
  }

  if (normalized === "HR") {
    return `You are handling staff or applicant information tied to ${stage.topic}. Check attachments, data requests, and identity context before sharing.`;
  }

  if (normalized === "IT" || normalized === "ICT") {
    return `You are handling an access or support workflow tied to ${stage.topic}. Confirm device health, MFA context, and identity proofing before granting access.`;
  }

  if (normalized === "STUDENTS" || normalized === "STUDENT") {
    return `You are navigating a student-facing account or portal issue tied to ${stage.topic}. Watch for fake login pages, QR lures, and scholarship pressure.`;
  }

  if (normalized === "EXECUTIVES" || normalized === "EXECUTIVE") {
    return `You are responding to a high-authority request tied to ${stage.topic}. Slow down supplier exceptions, confidential asks, and urgent approvals.`;
  }

  return `This mission turns ${stage.topic} into a practical decision drill, then records choices as behavior evidence.`;
}

function formatLeaderboardPeriod(period: GameLeaderboardPeriod) {
  if (period === "weekly") return "7D";
  if (period === "monthly") return "30D";
  return "All";
}

function canPlayStage(stage: GameStage, profile: GameProfile | null) {
  return stage.unlocked && (profile?.chips ?? 0) >= stage.chipCostOnFail;
}

function isBriefingRecommended(stage: GameStage) {
  const mode = getMissionConfig(stage).mode;
  return stage.best.stars < 1 || stage.levelNumber <= 3 || mode !== "MATCH3";
}

function formatObjectives(stage: GameStage) {
  if (!Array.isArray(stage.objectives)) return ["Clear the cyber mission objectives."];

  const objectives = stage.objectives
    .map((objective) => {
      if (typeof objective !== "object" || objective === null) return "";
      const item = objective as { type?: string; tile?: string; count?: number; minRemaining?: number; withinSec?: number };
      if (item.type === "MISSION_CONFIG" || item.type === "MILESTONE_REWARD") return "";
      if (item.type === "PROTECT") return `Protect ${formatObjectiveTile(item.tile)} with ${item.minRemaining ?? 1} reserve signal(s).`;
      if (item.withinSec) return `${formatObjectiveType(item.type)} ${formatObjectiveTile(item.tile)} within ${item.withinSec}s.`;
      return `${formatObjectiveType(item.type)} ${item.count ?? ""} ${formatObjectiveTile(item.tile)}.`.replace(/\s+/g, " ");
    })
    .filter(Boolean);

  return objectives.length ? objectives : ["Clear the cyber mission objectives."];
}

function formatObjectiveType(value: string | undefined) {
  if (!value) return "Clear";
  return value
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

function formatObjectiveTile(value: string | undefined) {
  if (!value) return "signal";
  return value
    .replace("DATA_FILE", "DATA")
    .replace("SUSPICIOUS_EMAIL", "SUSPICIOUS EMAIL")
    .split("_")
    .join(" ")
    .toLowerCase();
}

function getBehaviorTested(stage: GameStage) {
  const mode = getMissionConfig(stage).mode;
  const topic = stage.topic || "Cybersecurity Awareness";

  if (mode === "TRIAGE") return `${topic} recognition and reporting judgment`;
  if (mode === "SEQUENCE") return `${topic} response sequencing`;
  return `${topic} pattern recognition and secure decision-making`;
}

function getPostMissionRecommendation(stage: GameStage, outcome: MissionOutcome, mistakes: number) {
  const topic = stage.topic || "cybersecurity";

  if (outcome === "PASSED" && mistakes <= 1) {
    return `Strong ${topic} signal. Keep the streak moving with the next mission while the behavior is fresh.`;
  }

  if (outcome === "PASSED") {
    return `Mission cleared, but ${topic} needs a little reinforcement. Review the related microlearning before chasing three stars.`;
  }

  if (outcome === "ABANDONED") {
    return `Mission exited early. Revisit the briefing and retry ${topic} practice when you are ready.`;
  }

  return `Replay this ${topic} mission after a short training review. The mistakes are useful evidence for your next recommendation.`;
}

function getBadgeLabel(stage: GameStage, stars: number) {
  const topic = stage.topic || "Cyber";
  if (stars >= 3) return `${topic} Sentinel`;
  if (stars === 2) return `${topic} Defender`;
  if (stars === 1) return `${topic} Initiate`;
  return "Practice logged";
}

function normalizeClassName(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

function renderStars(count: number) {
  return Array.from({ length: 3 }, (_, index) => (
    <Star className={index < count ? "is-earned" : ""} key={index} size={13} />
  ));
}

function formatNextRegen(value: string | null | undefined) {
  if (!value) return "Full";
  return new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
