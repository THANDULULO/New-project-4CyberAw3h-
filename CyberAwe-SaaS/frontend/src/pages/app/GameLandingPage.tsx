import { type CSSProperties, type ReactNode, Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import { JourneyBar } from "../../components/JourneyBar";
import { ReviewTopicLinks } from "../../components/ReviewTopicLink";
import {
  Activity,
  ArrowLeft,
  BadgeCheck,
  BatteryCharging,
  ChevronRight,
  Crosshair,
  Gamepad2,
  Layers3,
  Lock,
  MailWarning,
  Medal,
  Menu,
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
import {
  type EffectiveGameMode,
  type Match3Result,
  type MysteryChallengeDefinition,
  type ZoneMysteryLevelDefinition,
  MYSTERY_CHALLENGES,
  ZONE_ICON,
  ZONE_MYSTERY_LEVELS,
  buildMysteryCards,
  getEffectiveGameMode,
  getMissionConfig,
  getMysteryProgress,
  getStageConcept,
  getZoneMysteryProgress,
  isVoiceMuted,
  setVoiceMuted
} from "../../game/gameTypes";
import { type MysteryResult } from "../../game/CyberGameEngine";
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
import { CoachmarkTour, type CoachmarkStep } from "../../components/CoachmarkTour";

const CyberGameEngine = lazy(() =>
  import("../../game/CyberGameEngine").then((module) => ({ default: module.CyberGameEngine }))
);
const MysteryMission = lazy(() =>
  import("../../game/CyberGameEngine").then((module) => ({ default: module.MysteryMission }))
);

const SELECTED_STAGE_STORAGE_KEY = "cyberaw3h-game-selected-stage";

const GAME_TOUR_STEPS: CoachmarkStep[] = [
  {
    targetId: "game-hub-menu-button",
    title: "Your Menu",
    text: "Zones, Mystery Challenges, and the Leaderboard all live here — any time, not just mid-level."
  },
  {
    targetId: "game-zone-map",
    title: "Zones",
    text: "Each zone only shows its own levels — tap an unlocked one to go inside, clear levels there, then come back for the next zone."
  },
  {
    targetId: "recommended-path",
    title: "Your Recommended Path",
    text: "We picked where to start based on your baseline result. Clear enough of a zone and the next ones open up."
  },
  {
    targetId: "sidebar-nav-mystery",
    title: "Mystery Challenges",
    text: "Clear a combination of zones to unlock a bonus mashup challenge — and every zone hides its own bonus level too, once you hit Gold."
  },
  {
    targetId: "sidebar-nav-leaderboard",
    title: "Leaderboard",
    text: "See how you rank, any time — it stays out of your way until you want it."
  },
  {
    targetId: "game-stats-pills",
    title: "Your Stats",
    text: "Keep an eye on your Lives — losing a level costs one, so use them wisely."
  }
];

type MissionOutcome = Match3Result["outcome"] | "ABANDONED";
type GameIntelTab = "mission" | "analytics";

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
  // The actual stage "Next Level" launches — prefers the next level inside
  // the SAME zone the player just cleared, over getContinueStage's global
  // pick, so finishing a level and tapping Next stays inside that zone
  // instead of possibly jumping elsewhere.
  nextStage: GameStage | null;
};

export function GameLandingPage({
  token,
  userId,
  onNavigate
}: {
  token: string;
  userId: string;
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
  const [activeSeed, setActiveSeed] = useState<string | null>(null);
  const [activeMysteryChallenge, setActiveMysteryChallenge] = useState<MysteryChallengeDefinition | null>(null);
  const [mysterySeed, setMysterySeed] = useState<string | null>(null);
  const [mysteryResultSummary, setMysteryResultSummary] = useState<{
    challenge: MysteryChallengeDefinition;
    result: MysteryResult;
  } | null>(null);
  // The sidebar replaces the old centered popup menu — "zones"/"mystery"/
  // "leaderboard" are full dedicated views (only one renders at a time),
  // not sections stacked on one long scrolling page.
  const [gameView, setGameView] = useState<"zones" | "mystery" | "leaderboard">("zones");
  const [detailZone, setDetailZone] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [unlockBanner, setUnlockBanner] = useState<string[] | null>(null);
  const [missionResult, setMissionResult] = useState<MissionResultState | null>(null);
  const [leaderboard, setLeaderboard] = useState<GameLeaderboard | null>(null);
  const [leaderboardScope, setLeaderboardScope] = useState<GameLeaderboardScope>("global");
  const [leaderboardPeriod, setLeaderboardPeriod] = useState<GameLeaderboardPeriod>("weekly");
  const [notice, setNotice] = useState("");
  const [activeIntelTab, setActiveIntelTab] = useState<GameIntelTab>("mission");
  const [isBusy, setIsBusy] = useState(false);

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
  const powerMovesUnlocked = clearedStageCount >= 10;

  const refresh = useCallback(async () => {
    const [profileResponse, stagesResponse, leaderboardResponse] = await Promise.all([
      getGameProfile(token),
      getGameStages(token),
      getGameLeaderboard(token, { scope: leaderboardScope, period: leaderboardPeriod })
    ]);
    const campaignStages = normalizeCampaignStages(stagesResponse.stages);
    setProfile(profileResponse.profile);
    setStages(campaignStages);
    setLeaderboard(leaderboardResponse.leaderboard);
    return { profile: profileResponse.profile, stages: campaignStages };
  }, [leaderboardPeriod, leaderboardScope, token]);

  useEffect(() => {
    refresh().catch((error: Error) => setNotice(error.message));
  }, [refresh]);

  // The unlock banner is a heads-up, not something to act on — it never
  // navigates anywhere on its own, so it shouldn't need a manual dismiss
  // either. Auto-clears after 5 seconds; the dismiss button stays for
  // anyone who wants it gone sooner.
  useEffect(() => {
    if (!unlockBanner) return;
    const timeout = window.setTimeout(() => setUnlockBanner(null), 5000);
    return () => window.clearTimeout(timeout);
  }, [unlockBanner]);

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
      setActiveSeed(response.seed);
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
    const completedStage = activeStage;
    const completedSessionId = activeSession.id;
    // Captured before refresh() overwrites `stages`, so the zone-unlock
    // banner can diff "unlocked before" vs "unlocked after" this result.
    const previouslyUnlockedZones = new Set(stages.filter((stage) => stage.unlocked).map((stage) => stage.world));

    // Close the game shell immediately so the user isn't stuck on the
    // finale screen with a disabled button while the API call runs.
    setActiveSession(null);
    setActiveStage(null);
    setActiveSeed(null);

    try {
      const response = await completeGameSession(token, {
        sessionId: completedSessionId,
        outcome: result.outcome,
        clientScore: result.clientScore,
        movesUsed: result.movesUsed,
        timeTaken: result.timeTaken,
        boostersUsed: result.boostersUsed ?? [],
        mistakes: result.mistakes,
        telemetryEvents: result.telemetryEvents ?? []
      });
      const nextState = await refresh();

      const newlyUnlockedZones = [
        ...new Set(nextState.stages.filter((stage) => stage.unlocked).map((stage) => stage.world))
      ].filter((world) => !previouslyUnlockedZones.has(world));
      if (newlyUnlockedZones.length) setUnlockBanner(newlyUnlockedZones);

      // "Next Level" should stay inside the zone just played, not jump
      // elsewhere — only falls back to the global continue-stage pick when
      // this zone has no next level (it was the zone's last one).
      const sameZoneStages = nextState.stages
        .filter((stage) => stage.world === completedStage.world)
        .sort((a, b) => a.levelNumber - b.levelNumber);
      const completedIndex = sameZoneStages.findIndex((stage) => stage.id === completedStage.id);
      const nextInZone = completedIndex >= 0 ? sameZoneStages[completedIndex + 1] : undefined;
      const nextStage = nextInZone?.unlocked ? nextInZone : getContinueStage(nextState.stages);

      if (nextStage) setSelectedStageId(nextStage.id);
      setMissionResult({
        session: response.session,
        stage: completedStage,
        outcome: result.outcome,
        mistakes: result.mistakes.length,
        behavior: getBehaviorTested(completedStage, nextState.stages),
        recommendation:
          response.coachingFeedback?.summary ??
          getPostMissionRecommendation(completedStage, result.outcome, result.mistakes.length),
        badgeLabel: getBadgeLabel(completedStage, response.session.stars),
        coachingFeedback: response.coachingFeedback,
        nextStageId: nextStage?.id ?? null,
        nextStageTitle: nextStage?.title ?? null,
        nextStage: nextStage ?? null
      });
      setNotice("Mission evidence captured. Your game result is now part of the human-risk model.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to complete game session.");
    } finally {
      setIsBusy(false);
    }
  }, [activeSession, activeStage, refresh, stages, token]);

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
      setActiveSeed(null);
      await refresh();
      setNotice("Stage abandoned. Your campaign map is still saved.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to abandon game session.");
    } finally {
      setIsBusy(false);
    }
  }, [activeSession, refresh, token]);

  // Mystery Challenges don't have a real backend GameStage behind them —
  // they're a client-side mashup of existing zone content, gated by
  // combined star progress across the zones they draw from (see
  // getMysteryProgress in gameTypes.ts). So this whole flow runs outside
  // startGameSession/completeGameSession: no session to abandon, and the
  // result is a local bonus badge rather than XP or a leaderboard entry.
  const mysteryCards = useMemo(() => {
    if (!activeMysteryChallenge || !mysterySeed) return [];
    // A single-zone "challenge" is really a per-zone Mystery Level (see
    // launchZoneMystery) — it draws more cards from its one zone for a
    // meatier "final exam" feel, instead of the 2-per-zone a real
    // multi-zone capstone draws.
    const perZoneCount = activeMysteryChallenge.sourceZones.length === 1 ? 5 : 2;
    return buildMysteryCards(activeMysteryChallenge, stages, mysterySeed, perZoneCount);
  }, [activeMysteryChallenge, mysterySeed, stages]);

  function launchMystery(challenge: MysteryChallengeDefinition) {
    setActiveMysteryChallenge(challenge);
    setMysterySeed(`mystery:${challenge.id}:${Date.now()}`);
  }

  function launchZoneMystery(zoneLevel: ZoneMysteryLevelDefinition) {
    launchMystery({ id: zoneLevel.id, title: `${zoneLevel.zone}: Mystery Level`, tagline: "", sourceZones: [zoneLevel.zone] });
  }

  function exitMystery() {
    setActiveMysteryChallenge(null);
    setMysterySeed(null);
  }

  function completeMystery(result: MysteryResult) {
    if (!activeMysteryChallenge) return;
    const challenge = activeMysteryChallenge;
    try {
      const key = `cyberaw3h-mystery-${challenge.id}-best-stars`;
      const previousBest = Number(window.localStorage.getItem(key) ?? "0");
      if (result.stars > previousBest) window.localStorage.setItem(key, String(result.stars));
    } catch {
      // Best-effort only — a private-browsing session that blocks
      // localStorage just won't remember a best score between visits.
    }
    setActiveMysteryChallenge(null);
    setMysterySeed(null);
    setMysteryResultSummary({ challenge, result });
  }

  // The persistent sidebar is for getting around the game — it has nothing
  // to do once a fullscreen session (briefing, an active level, or a mystery
  // challenge) takes over the screen, and each of those already has its own
  // exit control. Keeping it mounted underneath just left it sitting there,
  // unmoving, instead of getting out of the way while the user is actually
  // playing.
  const isFullscreenOverlayActive = Boolean(
    briefingStage || (activeSession && activeStage) || (activeMysteryChallenge && mysterySeed)
  );

  return (
    <section className={sidebarOpen ? "game-world-page has-sidebar-open" : "game-world-page"}>
      <CoachmarkTour
        ariaLabel="Game tour"
        ready={stages.length > 0}
        steps={GAME_TOUR_STEPS}
        storageKey={`cyberaw3h-game-tour-seen:${userId}`}
      />
      <div className="game-world-gridlines" aria-hidden="true" />

      {!isFullscreenOverlayActive ? (
        <GameSidebar
          activeView={gameView}
          mobileOpen={sidebarOpen}
          onBriefing={
            selectedStage
              ? () => {
                  setSidebarOpen(false);
                  setBriefingStage(selectedStage);
                }
              : null
          }
          onCloseMobile={() => setSidebarOpen(false)}
          onNavigate={onNavigate}
          onSelectView={(view) => {
            setGameView(view);
            setDetailZone(null);
            setSidebarOpen(false);
          }}
        />
      ) : null}

      <div className="game-world-content">
        <header className="game-world-topbar">
          <div className="game-world-topbar-start">
            <button aria-label="Open game menu" className="game-hub-menu-button" id="game-hub-menu-button" onClick={() => setSidebarOpen(true)} type="button">
              <Menu size={18} />
            </button>
          </div>

          <div className="game-world-title">
            <span className="kicker">CyberAw3h Game</span>
            <h1>Cyber Training Game</h1>
          </div>

          <div className="game-world-status" aria-label="Game profile status" id="game-stats-pills">
            <StatusPill icon={<BatteryCharging size={17} />} label="Lives" value={profile ? `${profile.chips}/${profile.maxChips}` : "--"} />
            <StatusPill icon={<Sparkles size={17} />} label="Points" value={(profile?.xp ?? 0).toString()} />
            <StatusPill icon={<Star size={17} />} label="Stars" value={totalStars.toString()} />
          </div>
        </header>

        {unlockBanner ? (
          <div className="zone-unlock-banner" role="status">
            <Sparkles size={18} />
            <span>
              Unlocked: <strong>{unlockBanner.join(" & ")}</strong>!
            </span>
            <button aria-label="Dismiss" onClick={() => setUnlockBanner(null)} type="button">
              <X size={14} />
            </button>
          </div>
        ) : null}

        {notice ? (
          <div className="game-world-notice">
            <span>{notice}</span>
            <button aria-label="Dismiss notice" onClick={() => setNotice("")} type="button">
              <X size={16} />
            </button>
          </div>
        ) : null}
        {!stages.length && !activeSession ? (
          <div className="game-world-notice">
            Loading your levels — matched to your role and department.
          </div>
        ) : null}

        <JourneyBar
          current="game"
          onNavigate={onNavigate}
          refreshKey={clearedStageCount}
          token={token}
          variant="compact"
        />

        {gameView === "zones" ? (
          <>
            <RecommendedPathCallout stages={stages} />

            <GameHeroHub
              clearedStageCount={clearedStageCount}
              continueStage={continueStage}
              isBusy={isBusy}
              onBriefing={() => selectedStage && setBriefingStage(selectedStage)}
              onStart={() => selectedStage && void launch(selectedStage)}
              powerMovesUnlocked={powerMovesUnlocked}
              profile={profile}
              progressPercent={progressPercent}
              selectedStage={selectedStage}
              stages={stages}
              totalStars={totalStars}
            />

            {detailZone ? (
              <ZoneDetailPath
                continueStage={continueStage}
                onBack={() => setDetailZone(null)}
                onSelectStage={setSelectedStageId}
                profile={profile}
                selectedStage={selectedStage}
                stages={stages}
                zone={detailZone}
              />
            ) : (
              <ZoneHubGrid onOpenZone={setDetailZone} stages={stages} />
            )}
          </>
        ) : gameView === "mystery" ? (
          <>
            <MysteryChallengesStrip onLaunch={launchMystery} stages={stages} />
            <ZoneMysteryStrip onLaunch={launchZoneMystery} stages={stages} />
          </>
        ) : (
          <LeaderboardPanel
            leaderboard={leaderboard}
            onPeriodChange={setLeaderboardPeriod}
            onScopeChange={setLeaderboardScope}
            period={leaderboardPeriod}
            scope={leaderboardScope}
          />
        )}

      {mysteryResultSummary ? (
        <div className="confirmation-backdrop" aria-label="Mystery challenge result" aria-modal="true" role="dialog">
          <div className="confirmation-modal game-menu-modal">
            <h2>{mysteryResultSummary.result.outcome === "PASSED" ? "Challenge cleared!" : "Challenge failed"}</h2>
            <p>
              {mysteryResultSummary.challenge.title} — {mysteryResultSummary.result.correct}/
              {mysteryResultSummary.result.total} correct
              {mysteryResultSummary.result.stars > 0 ? ` — ${"⭐".repeat(mysteryResultSummary.result.stars)}` : ""}
            </p>
            <p className="mystery-result-note">
              Bonus challenge — this result is saved on this device only and doesn't affect your XP or leaderboard
              rank.
            </p>
            <div className="confirmation-actions">
              <button className="secondary-action is-complete" onClick={() => setMysteryResultSummary(null)} type="button">
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {activeMysteryChallenge && mysterySeed ? (
        <MysteryFullscreenShell onExit={exitMystery} tagline={activeMysteryChallenge.tagline} title={activeMysteryChallenge.title}>
          <Suspense fallback={<div className="playable-loading">Loading challenge...</div>}>
            <MysteryMission cards={mysteryCards} onComplete={completeMystery} title={activeMysteryChallenge.title} />
          </Suspense>
        </MysteryFullscreenShell>
      ) : null}

      {missionResult ? (
        <MissionResultPanel
          result={missionResult}
          onNavigate={onNavigate}
          onClose={() => setMissionResult(null)}
          onReplay={() => {
            setSelectedStageId(missionResult.stage.id);
            setBriefingStage(missionResult.stage);
            setMissionResult(null);
          }}
          onNext={() => {
            const next = missionResult.nextStage;
            setMissionResult(null);
            if (next) void launch(next);
          }}
        />
      ) : null}

      {briefingStage ? (
        <GameFullscreenShell
          allStages={stages}
          isBusy={isBusy}
          leaderboard={leaderboard}
          onExit={() => setBriefingStage(null)}
          powerMovesUnlocked={powerMovesUnlocked}
          stage={briefingStage}
          title="Mission Briefing"
        >
          <MissionBriefing
            allStages={stages}
            onExit={() => setBriefingStage(null)}
            onNavigate={onNavigate}
            onSkip={() => void launch(briefingStage)}
            onStart={() => void launch(briefingStage)}
            powerMovesUnlocked={powerMovesUnlocked}
            stage={briefingStage}
          />
        </GameFullscreenShell>
      ) : null}

      {activeSession && activeStage ? (
        <GameFullscreenShell
          allStages={stages}
          isBusy={isBusy}
          leaderboard={leaderboard}
          onExit={abandonSession}
          powerMovesUnlocked={powerMovesUnlocked}
          stage={activeStage}
          title="Mission Active"
        >
          <Suspense fallback={<div className="playable-loading">Loading game engine...</div>}>
            <CyberGameEngine
              allStages={stages}
              onComplete={completeFromGame}
              powerMovesUnlocked={powerMovesUnlocked}
              seed={activeSeed ?? undefined}
              stage={activeStage}
            />
          </Suspense>
        </GameFullscreenShell>
      ) : null}

      {gameView === "zones" ? (
        <main className="game-landing-focus">
          <section className="game-focus-panel">
            {selectedStage ? (
              <>
                <IntelTabs activeTab={activeIntelTab} onChange={setActiveIntelTab} />
                {activeIntelTab === "mission" ? (
                  <CompactMissionInfo
                    clearedStageCount={clearedStageCount}
                    nextChip={formatNextRegen(profile?.nextRegenerationAt)}
                    powerMovesUnlocked={powerMovesUnlocked}
                    selectedStage={selectedStage}
                    stages={stages}
                    unlockedStageCount={unlockedStageCount}
                  />
                ) : null}
                {activeIntelTab === "analytics" ? (
                  <div className="game-analytics-panel">
                    <span className="kicker">Player Analytics</span>
                    <div className="analytics-grid">
                      <AnalyticsTile icon={<BadgeCheck size={18} />} label="Average stars" value={averageStars} />
                      <AnalyticsTile icon={<Activity size={18} />} label="Sessions" value={(profile?.completedSessions ?? 0).toString()} />
                      <AnalyticsTile icon={<Layers3 size={18} />} label="Unlocked" value={unlockedStageCount.toString()} />
                      <AnalyticsTile icon={<ShieldCheck size={18} />} label="Cleared" value={clearedStageCount.toString()} />
                    </div>
                  </div>
                ) : null}
              </>
            ) : (
              <div className="game-intel-empty">Loading mission data...</div>
            )}
          </section>
        </main>
      ) : null}
      </div>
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

function AnalyticsTile({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="analytics-tile">
      {icon}
      <span>{label}</span>
      <strong><AnimatedNumber value={value} /></strong>
    </div>
  );
}

function IntelTabs({ activeTab, onChange }: { activeTab: GameIntelTab; onChange: (tab: GameIntelTab) => void }) {
  const tabs: Array<{ id: GameIntelTab; label: string }> = [
    { id: "mission", label: "Mission Info" },
    { id: "analytics", label: "Analytics" }
  ];

  return (
    <div className="game-intel-tabs" role="tablist" aria-label="Game detail panels">
      {tabs.map((tab) => (
        <button
          aria-selected={activeTab === tab.id}
          className={activeTab === tab.id ? "is-active" : ""}
          key={tab.id}
          onClick={() => onChange(tab.id)}
          role="tab"
          type="button"
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

// Shows the player's ACTUAL personalized zone order — stages already arrive
// from the backend sorted by this user's own risk ranking (see
// rankWorldsByRisk/orderStagesByWorldRank in game.service.ts), so this just
// reads that real order off the data instead of describing a separate,
// possibly-wrong "suggested" sequence.
function RecommendedPathCallout({ stages }: { stages: GameStage[] }) {
  const zoneOrder = useMemo(() => {
    const seen = new Set<string>();
    const order: string[] = [];
    for (const stage of stages) {
      if (!seen.has(stage.world)) {
        seen.add(stage.world);
        order.push(stage.world);
      }
    }
    return order;
  }, [stages]);

  const recommendedWorld = useMemo(() => stages.find((stage) => stage.isRecommendedZone)?.world ?? null, [stages]);

  if (zoneOrder.length < 2) return null;

  return (
    <section aria-label="Your recommended play order" className="recommended-path-callout" id="recommended-path">
      <span className="kicker">{recommendedWorld ? "Your recommended path" : "Zone order"}</span>
      <div className="recommended-path-track">
        {zoneOrder.map((zone, index) => (
          <span className="recommended-path-step" key={zone}>
            {index > 0 ? <span aria-hidden="true" className="recommended-path-arrow">→</span> : null}
            <span className={zone === recommendedWorld ? "recommended-path-zone is-start" : "recommended-path-zone"}>
              <span aria-hidden="true">{ZONE_ICON[zone] ?? "🔹"}</span> {zone}
            </span>
          </span>
        ))}
      </div>
      {recommendedWorld ? (
        <p>
          <strong>{recommendedWorld}</strong> is first because your baseline flagged it as your biggest gap — clear
          enough of it and the next zones open, most-relevant first.
        </p>
      ) : null}
    </section>
  );
}

function GameHeroHub({
  selectedStage,
  continueStage,
  profile,
  stages,
  clearedStageCount,
  progressPercent,
  totalStars,
  powerMovesUnlocked,
  isBusy,
  onBriefing,
  onStart
}: {
  selectedStage: GameStage | null;
  continueStage: GameStage | null;
  profile: GameProfile | null;
  stages: GameStage[];
  clearedStageCount: number;
  progressPercent: number;
  totalStars: number;
  powerMovesUnlocked: boolean;
  isBusy: boolean;
  onBriefing: () => void;
  onStart: () => void;
}) {
  const mode = selectedStage ? getEffectiveGameMode(selectedStage, stages) : "WORD";
  const modeCopy = getModeCopy(mode);
  const canPlay = selectedStage ? canPlayStage(selectedStage, profile) : false;
  const status = selectedStage ? getStageStatus(selectedStage, continueStage) : "locked";
  const audienceRole = selectedStage ? getStageAudienceRole(selectedStage) : null;
  const gate = selectedStage?.worldGatePending;
  // gate.world is one zone name for most users, but can be several joined
  // with " & " — a zone unlocked via the fan-out tiers (see
  // computeWorldGatedUnlocks) needs combined stars from more than one
  // previous zone, not just one.
  const gateIsMultiZone = Boolean(gate?.world.includes(" & "));
  const missionStory = gate
    ? `Earn ${Math.max(0, gate.minStarsToAdvance - gate.earnedStars)} more star(s) across ${gate.world} to unlock ${gateIsMultiZone ? "these zones" : "this zone"} — replay earlier levels for a better score.`
    : selectedStage
      ? getRoleMissionStory(audienceRole, selectedStage)
      : "CyberAw3h is preparing your levels from your role, department, and current progress.";
  const selectedLevel = selectedStage ? `Level ${selectedStage.levelNumber}` : "Syncing";
  const totalStages = stages.length || 0;
  const nextChip = formatNextRegen(profile?.nextRegenerationAt);
  const complete = Boolean(totalStages && clearedStageCount >= totalStages);

  return (
    <section className="game-hero-hub" aria-label="Game launch overview">
      <div className="game-hero-primary">
        <div className="game-hero-copy">
          <span className="kicker">Your Next Level</span>
          <h2>{complete ? "You've cleared every level" : selectedStage?.title ?? "Loading your next level"}</h2>
          <p>{complete ? "Replay levels to improve your score or try harder ones." : missionStory}</p>

          <div className="game-hero-actions">
            <button className="game-primary-action" disabled={!selectedStage || !canPlay || isBusy} onClick={onStart} type="button">
              <Play size={18} />
              {selectedStage ? `Play Level ${selectedStage.levelNumber}` : "Play"}
            </button>
            <button className="game-secondary-action" disabled={!selectedStage || !canPlay || isBusy} onClick={onBriefing} type="button">
              <Target size={18} />
              How to play
            </button>
          </div>
        </div>

        <div className="game-hero-readout">
          <div className="hero-stage-chip">
            <span>{selectedLevel}</span>
            <strong>{formatStageStatus(status)}</strong>
          </div>
          <div className="hero-readout-grid">
            <HeroReadout icon={<Crosshair size={18} />} label="Game" value={modeCopy.label} />
            <HeroReadout icon={<ShieldCheck size={18} />} label="Progress" value={`${progressPercent}%`} />
            <HeroReadout icon={<BatteryCharging size={18} />} label="Lives" value={profile ? `${profile.chips}/${profile.maxChips}` : "--"} />
            <HeroReadout icon={<Star size={18} />} label="Stars" value={totalStars.toString()} />
          </div>
        </div>
      </div>

      <div className="hero-campaign-track">
        <span>Levels cleared</span>
        <strong>
          <AnimatedNumber value={clearedStageCount} />/{totalStages || "--"} levels
        </strong>
        <i style={{ "--progress": progressPercent } as CSSProperties} />
      </div>

      <div className="hero-perk-strip">
        <span>{powerMovesUnlocked ? "Bonus moves unlocked" : "Bonus moves unlock at 10 cleared levels"}</span>
        <span>{nextChip === "Full" ? "Lives full" : `Next life ${nextChip}`}</span>
      </div>

      {selectedStage?.isRecommendedZone ? (
        <div className="hero-zone-badge is-recommended">
          <Target size={14} />
          Recommended for you — your baseline flagged this as your biggest gap
        </div>
      ) : selectedStage?.unlockedByCampaign ? (
        <div className="hero-zone-badge is-campaign">
          <ShieldCheck size={14} />
          Unlocked by an active campaign assigned to you
        </div>
      ) : null}

      {selectedStage?.worldProgress ? (
        <div className="hero-world-progress">
          <span>
            {selectedStage.worldProgress.world}: <AnimatedNumber value={selectedStage.worldProgress.earnedStars} />/
            {selectedStage.worldProgress.totalPossibleStars} stars
            {selectedStage.worldProgress.isGold ? " — Gold ★" : ` (need ${selectedStage.worldProgress.minStarsToAdvance} to advance)`}
          </span>
        </div>
      ) : null}
    </section>
  );
}

function HeroReadout({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="hero-readout-tile">
      {icon}
      <span>{label}</span>
      <strong><AnimatedNumber value={value} /></strong>
    </div>
  );
}

// The zone entrance screen — one card per zone, not per level. Replaces the
// old flat horizontal strip of every level from every zone at once, which
// read as one undifferentiated line: a level unlocking because its WHOLE
// ZONE became reachable (via the fan-out tiers) looked indistinguishable
// from a level unlocking individually, since nothing on screen showed
// where one zone ended and the next began.
function ZoneHubGrid({ stages, onOpenZone }: { stages: GameStage[]; onOpenZone: (zone: string) => void }) {
  const zones = useMemo(() => {
    const byWorld = new Map<string, GameStage[]>();
    for (const stage of stages) {
      if (!byWorld.has(stage.world)) byWorld.set(stage.world, []);
      byWorld.get(stage.world)!.push(stage);
    }
    // Already arrives in this user's personalized risk order (see
    // orderStagesByWorldRank) — Map preserves first-insertion order, so no
    // re-sort needed here.
    return [...byWorld.values()];
  }, [stages]);

  if (!stages.length) {
    return (
      <div className="linear-stage-empty">
        <strong>Mission route loading</strong>
        <span>CyberAw3h is checking your saved campaign progress.</span>
      </div>
    );
  }

  return (
    <div className="zone-hub-grid" aria-label="Zones" id="game-zone-map">
      {zones.map((zoneStages) => {
        const world = zoneStages[0].world;
        const unlocked = zoneStages.some((stage) => stage.unlocked);
        const clearedCount = zoneStages.filter((stage) => stage.best.stars >= 1).length;
        const progress = zoneStages[0]?.worldProgress;
        const percent = progress?.totalPossibleStars
          ? Math.min(100, Math.round((progress.earnedStars / progress.totalPossibleStars) * 100))
          : 0;
        const isRecommended = zoneStages.some((stage) => stage.isRecommendedZone);
        const gate = zoneStages[0]?.worldGatePending;

        return (
          <button
            className={unlocked ? "zone-hub-card is-unlocked" : "zone-hub-card is-locked"}
            disabled={!unlocked}
            key={world}
            onClick={() => onOpenZone(world)}
            type="button"
          >
            <span aria-hidden="true" className="zone-hub-icon">
              {unlocked ? ZONE_ICON[world] ?? "🔹" : <Lock size={20} />}
            </span>
            <strong>{world}</strong>
            {isRecommended ? <span className="zone-hub-recommended">Start here</span> : null}
            <span className="zone-hub-levels">
              {clearedCount}/{zoneStages.length} levels cleared
            </span>
            <div className="mystery-progress-bar">
              <i style={{ "--progress": percent } as CSSProperties} />
            </div>
            {!unlocked && gate ? (
              <span className="zone-hub-gate">
                {gate.earnedStars}/{gate.minStarsToAdvance} stars needed
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

// Inside a zone: only that zone's own levels, in their own zone-local
// order — the thing actually requested ("a zone only has levels related to
// it inside only"). Keeps the original per-level card rendering, just
// scoped and with a way back out to the Zone Hub.
function ZoneDetailPath({
  zone,
  stages,
  selectedStage,
  continueStage,
  profile,
  onSelectStage,
  onBack
}: {
  zone: string;
  stages: GameStage[];
  selectedStage: GameStage | null;
  continueStage: GameStage | null;
  profile: GameProfile | null;
  onSelectStage: (stageId: string) => void;
  onBack: () => void;
}) {
  const zoneStages = useMemo(
    () => stages.filter((stage) => stage.world === zone).sort((a, b) => a.levelNumber - b.levelNumber),
    [stages, zone]
  );

  return (
    <div className="zone-detail-wrap" id="game-zone-map">
      <button className="zone-detail-back" onClick={onBack} type="button">
        <ArrowLeft size={16} />
        All zones
      </button>
      <h3 className="zone-detail-title">
        <span aria-hidden="true">{ZONE_ICON[zone] ?? "🔹"}</span> {zone}
      </h3>

      <div className="zone-detail-levels" aria-label={`${zone} levels`}>
        {zoneStages.map((stage) => {
          const status = getStageStatus(stage, continueStage);
          const mode = getEffectiveGameMode(stage, stages);
          const Icon = getModeIcon(mode);
          const isSelected = selectedStage?.id === stage.id;
          const canPlay = canPlayStage(stage, profile);
          const className = [
            "linear-stage-node",
            `is-${status}`,
            isSelected ? "is-selected" : "",
            canPlay ? "can-play" : ""
          ]
            .filter(Boolean)
            .join(" ");

          return (
            <button className={className} key={stage.id} onClick={() => onSelectStage(stage.id)} type="button">
              <span className="linear-stage-status">{formatStageStatus(status)}</span>
              <span className="linear-stage-icon">
                {status === "locked" ? <Lock size={20} /> : <Icon size={20} />}
              </span>
              <strong>Level {stage.levelNumber}</strong>
              <small>{stage.title}</small>
              <span className="stage-node-stars" aria-label={`${stage.best.stars} stars`}>
                {renderStars(stage.best.stars)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function CompactMissionInfo({
  selectedStage,
  stages,
  clearedStageCount,
  unlockedStageCount,
  powerMovesUnlocked,
  nextChip
}: {
  selectedStage: GameStage;
  stages: GameStage[];
  clearedStageCount: number;
  unlockedStageCount: number;
  powerMovesUnlocked: boolean;
  nextChip: string;
}) {
  const mode = getEffectiveGameMode(selectedStage, stages);
  const objectives = formatObjectives(selectedStage, stages).slice(0, 3);
  const nextStage = stages.find((stage) => stage.levelNumber === selectedStage.levelNumber + 1);

  return (
    <div className="compact-mission-info">
      <div className="compact-mission-card">
        <span className="kicker">Selected Mission</span>
        <h3>Level {selectedStage.levelNumber}: {selectedStage.title}</h3>
        <p>{getModeCopy(mode).description}</p>
      </div>

      <div className="compact-mission-card">
        <span className="kicker">Quick Objectives</span>
        <div className="compact-objective-row">
          {objectives.map((objective) => (
            <span key={objective}>{objective}</span>
          ))}
        </div>
      </div>

      <div className="compact-mission-stats" aria-label="Campaign status">
        <HeroReadout icon={<Layers3 size={18} />} label="Unlocked" value={`${unlockedStageCount}/${stages.length || "--"}`} />
        <HeroReadout icon={<ShieldCheck size={18} />} label="Cleared" value={`${clearedStageCount}/${stages.length || "--"}`} />
        <HeroReadout icon={<Zap size={18} />} label="Power Moves" value={powerMovesUnlocked ? "Online" : `${clearedStageCount}/10`} />
        <HeroReadout icon={<BatteryCharging size={18} />} label="Next Chip" value={nextChip} />
      </div>

      <div className="compact-next-route">
        <ChevronRight size={18} />
        <span>
          {nextStage
            ? `Next route: Level ${nextStage.levelNumber}, ${nextStage.title}.`
            : "Final visible mission in the current campaign."}
        </span>
      </div>
    </div>
  );
}

function normalizeCampaignStages(stages: GameStage[]) {
  const byLevel = new Map<number, GameStage>();

  for (const stage of [...stages].sort(compareStagesForCampaign)) {
    const current = byLevel.get(stage.levelNumber);
    if (!current || shouldPreferStage(stage, current)) {
      byLevel.set(stage.levelNumber, stage);
    }
  }

  return [...byLevel.values()]
    .sort(compareStagesForCampaign)
    .map((stage, index) => ({ ...stage, levelNumber: index + 1 }));
}

function compareStagesForCampaign(left: GameStage, right: GameStage) {
  return left.levelNumber - right.levelNumber || left.title.localeCompare(right.title) || left.id.localeCompare(right.id);
}

function shouldPreferStage(candidate: GameStage, current: GameStage) {
  if (candidate.best.stars !== current.best.stars) return candidate.best.stars > current.best.stars;
  if (candidate.unlocked !== current.unlocked) return candidate.unlocked;
  if (candidate.isPlatform !== current.isPlatform) return candidate.isPlatform;
  return candidate.id.localeCompare(current.id) < 0;
}

function MissionResultPanel({
  result,
  onNavigate,
  onClose,
  onReplay,
  onNext
}: {
  result: MissionResultState;
  onNavigate: (path: string) => void;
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

      <div className="mission-result-metrics">
        <ResultMetric label="Score" value={result.session.score.toString()} />
        <ResultMetric label="Stars" value={`${result.session.stars}/3`} />
        <ResultMetric label="XP" value={`+${result.session.xpEarned}`} />
        <ResultMetric label="Mistakes" value={result.mistakes.toString()} />
      </div>

      {!passed ? (
        <ReviewTopicLinks
          heading="Brush up on this topic"
          onNavigate={onNavigate}
          topics={[result.stage.topic]}
        />
      ) : null}

      <details className="result-more">
        <summary>More detail</summary>
      {!passed && result.coachingFeedback ? (
        <div className="mission-recommendation-top">
          <Target size={18} />
          <div>
            <span>Recommended next</span>
            <strong>{result.coachingFeedback.adaptiveNextStep.label}</strong>
            <p>{result.coachingFeedback.adaptiveNextStep.reason}</p>
          </div>
        </div>
      ) : null}

      <div className={passed ? "mission-verdict-strip is-passed" : "mission-verdict-strip"}>
        <strong>{passed ? "Behavior evidence improved" : "Behavior gap found"}</strong>
        <span>
          {passed
            ? "This result strengthens your department score and unlocks harder practice."
            : "The next replay should focus on the specific decision mistakes listed below."}
        </span>
      </div>

      <div className="mission-result-reward">
        <BadgeCheck size={18} />
        <div>
          <strong>{passed ? "Reward feedback captured" : "Micro-remediation unlocked"}</strong>
          <span>
            {passed
              ? `You earned ${result.session.stars} star(s), ${result.session.xpEarned} experience points (XP), and ${result.badgeLabel}.`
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
        {passed ? (
          <div>
            <span>Recommended module</span>
            <strong>{result.coachingFeedback?.adaptiveNextStep.label ?? result.stage.topic}</strong>
          </div>
        ) : null}
        <div>
          <span>Next unlock</span>
          <strong>{result.nextStageTitle ?? "Replay for more stars"}</strong>
        </div>
        {result.coachingFeedback ? (
          <div>
            <span>Team signal</span>
            <strong>{result.coachingFeedback.teamSignal.label}</strong>
          </div>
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

      </details>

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

function GameFullscreenShell({
  children,
  isBusy,
  onExit,
  stage,
  title,
  allStages,
  leaderboard,
  powerMovesUnlocked
}: {
  children: ReactNode;
  isBusy: boolean;
  onExit: () => void;
  stage: GameStage;
  title: string;
  allStages?: GameStage[];
  leaderboard?: GameLeaderboard | null;
  powerMovesUnlocked?: boolean;
}) {
  const mode = getEffectiveGameMode(stage, allStages);
  const modeCopy = getModeCopy(mode);
  const [menuOpen, setMenuOpen] = useState(false);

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
        <div className="game-fullscreen-topbar-actions">
        <button onClick={() => setMenuOpen(true)} type="button">
          <Menu size={18} />
          Menu
        </button>
        <button disabled={isBusy} onClick={onExit} type="button">
          <X size={18} />
          {title === "Mission Active" ? "Abort Stage" : "Back to Map"}
        </button>
        </div>
      </header>
      <div className="game-fullscreen-body">{children}</div>

      {menuOpen ? (
        <InGameMenu
          instructions={getModeInstructions(mode, Boolean(powerMovesUnlocked))}
          leaderboard={leaderboard}
          modeLabel={modeCopy.label}
          onClose={() => setMenuOpen(false)}
          onExit={() => {
            setMenuOpen(false);
            onExit();
          }}
          stage={stage}
        />
      ) : null}
    </section>
  );
}

type GameSidebarView = "zones" | "mystery" | "leaderboard";

// The game's own persistent navigation sidebar — styled and behaving like
// the rest of the system's nav rail (fixed panel on desktop, slide-in
// drawer on mobile via the hamburger button), but with its own dedicated
// destinations rather than mirroring the system rail's own items.
// Leaderboard is deliberately just a link here, not inline data — tap it
// to go to a full dedicated view instead of cramming a table into the menu.
function GameSidebar({
  activeView,
  mobileOpen,
  onCloseMobile,
  onSelectView,
  onBriefing,
  onNavigate
}: {
  activeView: GameSidebarView;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectView: (view: GameSidebarView) => void;
  onBriefing: (() => void) | null;
  onNavigate: (path: string) => void;
}) {
  const navItems: Array<{ id: GameSidebarView; label: string; icon: ReactNode }> = [
    { id: "zones", label: "Zones", icon: <Layers3 size={18} /> },
    { id: "mystery", label: "Mystery Challenges", icon: <Sparkles size={18} /> },
    { id: "leaderboard", label: "Leaderboard", icon: <Medal size={18} /> }
  ];

  return (
    <>
      {mobileOpen ? <div className="game-sidebar-overlay" onClick={onCloseMobile} role="presentation" /> : null}
      <aside aria-label="Game navigation" className={mobileOpen ? "game-sidebar is-mobile-open" : "game-sidebar"}>
        <div className="game-sidebar-brand">
          <Gamepad2 size={20} />
          <span>CyberAw3h Game</span>
          <button aria-label="Close menu" className="game-sidebar-close" onClick={onCloseMobile} type="button">
            <X size={18} />
          </button>
        </div>

        <nav className="game-sidebar-nav">
          {navItems.map((item) => (
            <button
              className={activeView === item.id ? "game-sidebar-link is-active" : "game-sidebar-link"}
              id={`sidebar-nav-${item.id}`}
              key={item.id}
              onClick={() => onSelectView(item.id)}
              type="button"
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="game-sidebar-footer">
          {onBriefing ? (
            <button className="game-sidebar-link" onClick={onBriefing} type="button">
              <Target size={18} />
              <span>How to Play</span>
            </button>
          ) : null}
          <button className="game-sidebar-link" onClick={() => onNavigate("/app/dashboard")} type="button">
            <ArrowLeft size={18} />
            <span>Dashboard</span>
          </button>
        </div>
      </aside>
    </>
  );
}

function InGameMenu({
  onClose,
  onExit,
  stage,
  modeLabel,
  instructions,
  leaderboard
}: {
  onClose: () => void;
  onExit: () => void;
  stage: GameStage;
  modeLabel: string;
  instructions: string[];
  leaderboard?: GameLeaderboard | null;
}) {
  const [voiceMuted, setMuted] = useState(() => isVoiceMuted());
  const topEntries = leaderboard?.entries?.slice(0, 3) ?? [];

  function toggleVoice() {
    const next = !voiceMuted;
    setMuted(next);
    setVoiceMuted(next);
  }

  return (
    <div className="confirmation-backdrop" aria-label="In-game menu" aria-modal="true" role="dialog">
      <div className="confirmation-modal game-menu-modal">
        <h2>Menu</h2>

        {stage.worldProgress ? (
          <div className="game-menu-section">
            <span className="kicker">{stage.worldProgress.world}</span>
            <strong>
              {stage.worldProgress.earnedStars}/{stage.worldProgress.totalPossibleStars} stars
            </strong>
          </div>
        ) : null}

        <div className="game-menu-section">
          <span className="kicker">How to play — {modeLabel}</span>
          <ul className="game-menu-instructions">
            {instructions.map((line, index) => (
              <li key={index}>{line}</li>
            ))}
          </ul>
        </div>

        {topEntries.length ? (
          <div className="game-menu-section">
            <span className="kicker">Leaderboard</span>
            <ul className="game-menu-leaderboard">
              {topEntries.map((entry) => (
                <li className={entry.isCurrentUser ? "is-current" : ""} key={entry.userId}>
                  <span>#{entry.rank} {entry.displayName}</span>
                  <span>{entry.stars} ★</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="game-menu-section game-menu-audio-row">
          <span className="kicker">Audio</span>
          <button className="secondary-action" onClick={toggleVoice} type="button">
            {voiceMuted ? "🔇 Voice tips off" : "🔊 Voice tips on"}
          </button>
        </div>

        <div className="confirmation-actions">
          <button className="secondary-action" onClick={onExit} type="button">
            Exit to Map
          </button>
          <button className="secondary-action is-complete" onClick={onClose} type="button">
            Resume
          </button>
        </div>
      </div>
    </div>
  );
}

function MysteryFullscreenShell({
  children,
  onExit,
  title,
  tagline
}: {
  children: ReactNode;
  onExit: () => void;
  title: string;
  tagline: string;
}) {
  return (
    <section className="game-fullscreen-shell">
      <header className="game-fullscreen-topbar">
        <div>
          <span className="kicker">Mystery Challenge</span>
          <h1>{title}</h1>
          <p>{tagline}</p>
        </div>
        <button onClick={onExit} type="button">
          <X size={18} />
          Exit Challenge
        </button>
      </header>
      <div className="game-fullscreen-body">{children}</div>
    </section>
  );
}

function MysteryChallengesStrip({
  stages,
  onLaunch
}: {
  stages: GameStage[];
  onLaunch: (challenge: MysteryChallengeDefinition) => void;
}) {
  if (!stages.length) return null;

  return (
    <section aria-label="Mystery challenges" className="mystery-strip" id="mystery-challenges">
      <div className="mystery-strip-heading">
        <span className="kicker">Mystery Challenges</span>
        <h3>Cross-zone capstones</h3>
        <p>Clear enough of the zones behind each challenge to unlock a mashup pulling scenarios from all of them at once.</p>
      </div>
      <div className="mystery-card-grid">
        {MYSTERY_CHALLENGES.map((challenge) => {
          const progress = getMysteryProgress(challenge, stages);
          const percent = progress.total ? Math.min(100, Math.round((progress.earned / progress.total) * 100)) : 0;
          return (
            <button
              className={progress.unlocked ? "mystery-challenge-card is-unlocked" : "mystery-challenge-card is-locked"}
              disabled={!progress.unlocked}
              key={challenge.id}
              onClick={() => onLaunch(challenge)}
              type="button"
            >
              <div className="mystery-challenge-head">
                <span aria-hidden="true" className="mystery-challenge-icon">{progress.unlocked ? "🔓" : "🔒"}</span>
                <span aria-hidden="true" className="mystery-challenge-zone-chips">
                  {challenge.sourceZones.map((zone) => (
                    <span className="mystery-zone-chip" key={zone} title={zone}>
                      {ZONE_ICON[zone] ?? "🔹"}
                    </span>
                  ))}
                </span>
              </div>
              <strong>{challenge.title}</strong>
              <span className="mystery-challenge-tagline">{challenge.tagline}</span>
              <div className="mystery-progress-bar">
                <i style={{ "--progress": percent } as CSSProperties} />
              </div>
              <span className="mystery-progress-label">
                {progress.unlocked
                  ? "Unlocked — tap to play"
                  : `${progress.earned}/${progress.required} stars needed across these zones`}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function ZoneMysteryStrip({
  stages,
  onLaunch
}: {
  stages: GameStage[];
  onLaunch: (zoneLevel: ZoneMysteryLevelDefinition) => void;
}) {
  if (!stages.length) return null;

  return (
    <section aria-label="Zone mystery levels" className="mystery-strip" id="zone-mystery-levels">
      <div className="mystery-strip-heading">
        <span className="kicker">Zone Mystery Levels</span>
        <h3>One bonus level per zone</h3>
        <p>Earn Gold in a zone (80% of its stars) to unlock its own mystery level — a tougher final round built from that zone alone.</p>
      </div>
      <div className="mystery-card-grid">
        {ZONE_MYSTERY_LEVELS.map((zoneLevel) => {
          const progress = getZoneMysteryProgress(zoneLevel.zone, stages);
          if (progress.total === 0) return null;
          const percent = progress.total ? Math.min(100, Math.round((progress.earned / progress.total) * 100)) : 0;
          return (
            <button
              className={progress.unlocked ? "mystery-challenge-card is-unlocked" : "mystery-challenge-card is-locked"}
              disabled={!progress.unlocked}
              key={zoneLevel.id}
              onClick={() => onLaunch(zoneLevel)}
              type="button"
            >
              <div className="mystery-challenge-head">
                <span aria-hidden="true" className="mystery-challenge-icon">{progress.unlocked ? "🔓" : "🔒"}</span>
                <span aria-hidden="true">{ZONE_ICON[zoneLevel.zone] ?? "🔹"}</span>
              </div>
              <strong>{zoneLevel.zone}</strong>
              <span className="mystery-challenge-tagline">Mystery Level — that zone's own final exam</span>
              <div className="mystery-progress-bar">
                <i style={{ "--progress": percent } as CSSProperties} />
              </div>
              <span className="mystery-progress-label">
                {progress.unlocked ? "Unlocked — tap to play" : `${progress.earned}/${progress.required} stars needed for Gold`}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function MissionBriefing({
  stage,
  powerMovesUnlocked,
  onStart,
  onSkip,
  onExit,
  onNavigate,
  allStages
}: {
  stage: GameStage;
  powerMovesUnlocked: boolean;
  onStart: () => void;
  onSkip: () => void;
  onExit: () => void;
  onNavigate: (path: string) => void;
  allStages?: GameStage[];
}) {
  const assistActive = !stage.relatedQuizPassed;
  const config = getMissionConfig(stage, { assistActive });
  const mode = getEffectiveGameMode(stage, allStages);
  const modeCopy = getModeCopy(mode);
  const audienceRole = getStageAudienceRole(stage);
  const concept = getStageConcept(stage);

  return (
    <div className="mission-briefing">
      <div className="mission-briefing-card">
        <span className="kicker">{modeCopy.label}</span>
        <h2>{modeCopy.title}</h2>
        <p>{modeCopy.description}</p>
        <div className="mission-concept-card">
          <strong>Quick concept: {concept.label}</strong>
          <span>{concept.tip}</span>
          <span className="mission-concept-example">{concept.example}</span>
        </div>
        <div className="mission-scenario-card">
          <strong>{audienceRole ? `${formatAudienceRole(audienceRole)} scenario` : "General awareness scenario"}</strong>
          <span>{getRoleMissionStory(audienceRole, stage)}</span>
        </div>
        {assistActive ? (
          <div className="mission-quiz-nudge">
            <strong>New to {stage.topic}?</strong>
            <span>
              Take the baseline check or your {stage.topic} training quiz first for a head start — until you
              pass one, this mission runs in Easier Mode with extra time, an extra life, and a free hint.
            </span>
            <div className="mission-quiz-nudge-actions">
              <button
                className="secondary-action"
                onClick={() => onNavigate("/app/baseline")}
                type="button"
              >
                Take the baseline check
              </button>
              <button
                className="secondary-action"
                onClick={() => onNavigate("/app/training")}
                type="button"
              >
                Go to training quizzes
              </button>
            </div>
          </div>
        ) : null}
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
            <strong>{powerMovesUnlocked || assistActive ? "Available" : "Locked"}</strong>
          </div>
          <div>
            <span>Difficulty</span>
            <strong>{assistActive ? "Easier Mode" : "Standard"}</strong>
          </div>
        </div>
        <div className="briefing-instructions">
          {getModeInstructions(mode, powerMovesUnlocked || assistActive).map((instruction) => (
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

function getModeCopy(mode: EffectiveGameMode) {
  if (mode === "TRIAGE") {
    return {
      label: "Squash the Threat",
      mapLabel: "Slash the fakes",
      title: "Slash the threats before they slip through",
      description:
        "Threats launch up the screen. Swipe across the dangerous ones — one continuous slash can chain several at once — and leave the safe ones alone to fall."
    };
  }

  if (mode === "SEQUENCE") {
    return {
      label: "Protocol Puzzle",
      mapLabel: "Order the response",
      title: "Build the secure response sequence",
      description:
        "Tap the right security actions in the right order. One strong chain can stop a breach from spreading."
    };
  }

  if (mode === "COMPARE") {
    return {
      label: "Which One's Real",
      mapLabel: "Spot the fake",
      title: "Compare two messages — tap the genuine one",
      description:
        "Two messages, only one is real. Read both — sender, subject, tone — then tap the genuine one before time runs out."
    };
  }

  if (mode === "MAZE") {
    return {
      label: "Breach Maze",
      mapLabel: "Escape the network",
      title: "Navigate the breach — pick the right protocol at each junction",
      description:
        "You're inside a compromised network. Pick the right protocol at each junction to clear a path to the exit before the clock runs out. A wrong door costs time, not the run."
    };
  }

  if (mode === "CALL") {
    return {
      label: "The Call",
      mapLabel: "Hold the line",
      title: "Someone's applying pressure — pick your response",
      description:
        "A caller or message pushes for something they shouldn't get. Read the ask, pick the safe response, and hold firm through their follow-up push to clear the call."
    };
  }

  if (mode === "COMMAND") {
    return {
      label: "Command Center",
      mapLabel: "Defend the network",
      title: "Match the right resource to each incoming threat",
      description:
        "Threats are inbound. Each one needs a specific resource to neutralize it — but every resource has limited charges, so use the right tool for the right threat, not the same one every time."
    };
  }

  if (mode === "SORT") {
    return {
      label: "Sort & Escalate",
      mapLabel: "Triage the queue",
      title: "Approve, deny, or escalate each request",
      description:
        "Requests are queued up. Decide if each one is fine as-is, needs to be blocked outright, or isn't a simple yes-or-no and needs specialist review — each request has its own clock."
    };
  }

  return {
    label: "Cyber Word",
    mapLabel: "Decode the term",
    title: "Crack the cyber security term",
    description:
      "Four clue icons reveal a hidden cyber term. Tap the word they describe from three options before time runs out."
  };
}

function getModeInstructions(mode: EffectiveGameMode, powerMovesUnlocked: boolean) {
  if (mode === "TRIAGE") {
    return [
      "Threats launch up the screen — swipe across the dangerous ones to slash them, chaining several in one stroke.",
      "Leave real, safe ones alone. Doing nothing is the right move for those — a disguised threat has a small red wire tell.",
      powerMovesUnlocked ? "💡 Analyst Hint briefly highlights every threat on screen." : "Analyst Hint unlocks after 10 cleared stages."
    ];
  }

  if (mode === "SEQUENCE") {
    return [
      "Tap the response steps in the order they belong.",
      "One wrong order can let a breach spread — take your time.",
      powerMovesUnlocked ? "💡 Reveal Next Step is available once per mission." : "Reveal Next Step unlocks after 10 cleared stages."
    ];
  }

  if (mode === "COMPARE") {
    return [
      "Read both messages — the sender address, the subject, the tone.",
      "Tap the genuine one. The fake one usually has a tell: a lookalike domain, a rushed request, an odd link.",
      powerMovesUnlocked ? "⏱️ +8s Reading Time is available once per mission." : "+8s Reading Time unlocks after 10 cleared stages."
    ];
  }

  if (mode === "MAZE") {
    return [
      "Each junction shows a few doors — tap the one naming the right protocol to move forward.",
      "A wrong door doesn't end the run, but it costs real time off the clock — choose fast, but choose right.",
      powerMovesUnlocked ? "⏱️ +8s Thinking Time is available once per mission." : "+8s Thinking Time unlocks after 10 cleared stages."
    ];
  }

  if (mode === "CALL") {
    return [
      "Read the caller's ask, then pick the response that doesn't give anything away.",
      "Hold firm on their follow-up push too — caving on either part compromises the whole call.",
      powerMovesUnlocked ? "⏱️ +8s Thinking Time is available once per mission." : "+8s Thinking Time unlocks after 10 cleared stages."
    ];
  }

  if (mode === "COMMAND") {
    return [
      "Read what the incoming threat needs, then tap the matching resource.",
      "Each resource has limited charges — a wrong pick wastes one you might need later.",
      powerMovesUnlocked ? "⏱️ +8s Thinking Time is available once per mission." : "+8s Thinking Time unlocks after 10 cleared stages."
    ];
  }

  if (mode === "SORT") {
    return [
      "Read each request, then tap Approve, Deny, or Escalate before its own clock runs out.",
      "Not every request is a clean yes or no — some need specialist review, not a snap decision.",
      powerMovesUnlocked ? "⏱️ +5s on This Request is available once per mission." : "+5s on This Request unlocks after 10 cleared stages."
    ];
  }

  return [
    "Study the 4 icon clues — they reveal a cyber security term.",
    "Tap the word the clues describe from three options. One wrong tap fails it.",
    powerMovesUnlocked ? "💡 Eliminate One removes a wrong option, once per word." : "Eliminate One unlocks after 10 cleared stages."
  ];
}

function getPracticeGoals(mode: EffectiveGameMode) {
  if (mode === "TRIAGE") {
    return [
      "Swipe across the fake ones fast to slash them",
      "Let safe ones fall — no slash needed",
      "Hit the squash target before the timer runs out"
    ];
  }

  if (mode === "SEQUENCE") {
    return [
      "Tap each step in the right order",
      "Getting the order right matters more than speed",
      "One clean chain stops the breach from spreading"
    ];
  }

  if (mode === "COMPARE") {
    return [
      "Read both messages before tapping either one",
      "Look for the lookalike sender or the rushed ask",
      "Tap the genuine message — one wrong tap costs a life"
    ];
  }

  if (mode === "MAZE") {
    return [
      "Pick the door naming the right protocol at each junction",
      "A wrong door costs time, not the run — you can retry",
      "Reach the exit before the clock runs out"
    ];
  }

  if (mode === "CALL") {
    return [
      "Read the pressure tactic before picking a response",
      "The safe response never gives anything away, even under pushback",
      "Hold firm through both parts of the call to clear it"
    ];
  }

  if (mode === "COMMAND") {
    return [
      "Match each incoming threat to the resource that actually stops it",
      "Charges are limited — don't burn one on the wrong threat",
      "Neutralize enough waves before the clock runs out"
    ];
  }

  if (mode === "SORT") {
    return [
      "Approve, deny, or escalate each request before its own timer runs out",
      "Escalate anything that isn't a clean yes-or-no call",
      "Get through enough of the queue correctly to clear the mission"
    ];
  }

  return [
    "Read the 4 icon clues to identify the cyber term",
    "Tap the matching word fast — streak bonus for 3 in a row",
    "One wrong tap costs a life"
  ];
}

function getModeIcon(_mode: EffectiveGameMode) {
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

function getRoleMissionStory(audienceRole: string | null, stage: GameStage) {
  const normalized = audienceRole?.trim().toUpperCase() ?? "";

  if (normalized === "FINANCE") {
    return `You are reviewing a finance request tied to ${stage.topic}. Verify banking details, urgency pressure, and approval evidence before acting.`;
  }

  if (normalized === "HR") {
    return `You are handling staff or applicant information tied to ${stage.topic}. Check attachments, data requests, and identity context before sharing.`;
  }

  if (normalized === "IT" || normalized === "ICT") {
    return `You are handling an access or support workflow tied to ${stage.topic}. Confirm device health, Multi-Factor Authentication (MFA) status, and identity proofing before granting access.`;
  }

  if (normalized === "STUDENTS" || normalized === "STUDENT") {
    return `You are navigating a student-facing account or portal issue tied to ${stage.topic}. Watch for fake login pages, QR code traps, and scholarship pressure.`;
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

function formatObjectives(stage: GameStage, allStages?: GameStage[]) {
  const mode = getEffectiveGameMode(stage, allStages);

  if (mode === "TRIAGE") return getPracticeGoals(mode);
  if (mode === "SEQUENCE") return getPracticeGoals(mode);
  if (mode === "COMPARE") return getPracticeGoals(mode);
  if (mode === "MAZE") return getPracticeGoals(mode);
  if (mode === "CALL") return getPracticeGoals(mode);
  if (mode === "COMMAND") return getPracticeGoals(mode);
  if (mode === "SORT") return getPracticeGoals(mode);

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

function getBehaviorTested(stage: GameStage, allStages?: GameStage[]) {
  const mode = getEffectiveGameMode(stage, allStages);
  const topic = stage.topic || "Cybersecurity Awareness";

  if (mode === "TRIAGE") return `${topic} recognition and reporting judgment`;
  if (mode === "SEQUENCE") return `${topic} response sequencing`;
  if (mode === "COMPARE") return `${topic} authenticity judgment — spotting the lookalike`;
  if (mode === "MAZE") return `${topic} incident response under time pressure`;
  if (mode === "CALL") return `${topic} resistance to social pressure`;
  if (mode === "COMMAND") return `${topic} resource triage under pressure`;
  if (mode === "SORT") return `${topic} judgment — approve, deny, or escalate`;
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

function renderStars(count: number) {
  return Array.from({ length: 3 }, (_, index) => (
    <Star className={index < count ? "is-earned" : ""} key={index} size={13} />
  ));
}

function formatNextRegen(value: string | null | undefined) {
  if (!value) return "Full";
  return new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
