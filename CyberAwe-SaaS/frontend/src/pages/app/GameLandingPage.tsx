import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import { BatteryCharging, Gamepad2, Lock, Play, ShieldCheck, Sparkles, Star } from "lucide-react";
import { type Match3Result } from "../../game/gameTypes";
import {
  type GameProfile,
  type GameSession,
  type GameStage,
  completeGameSession,
  getGameProfile,
  getGameStages,
  startGameSession
} from "../../lib/api";
import { MetricCard } from "../shared/MetricCard";
import { PageHeader } from "../shared/PageHeader";

const Match3PhaserGame = lazy(() =>
  import("../../game/Match3PhaserGame").then((module) => ({ default: module.Match3PhaserGame }))
);

export function GameLandingPage({ token }: { token: string }) {
  const [profile, setProfile] = useState<GameProfile | null>(null);
  const [stages, setStages] = useState<GameStage[]>([]);
  const [activeSession, setActiveSession] = useState<GameSession | null>(null);
  const [activeStage, setActiveStage] = useState<GameStage | null>(null);
  const [notice, setNotice] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  const totalStars = useMemo(
    () => Object.values(profile?.stars ?? {}).reduce((total, stars) => total + stars, 0),
    [profile]
  );

  async function refresh() {
    const [profileResponse, stagesResponse] = await Promise.all([
      getGameProfile(token),
      getGameStages(token)
    ]);
    setProfile(profileResponse.profile);
    setStages(stagesResponse.stages);
  }

  useEffect(() => {
    refresh().catch((error: Error) => setNotice(error.message));
  }, [token]);

  async function launch(stage: GameStage) {
    setIsBusy(true);
    setNotice("");

    try {
      const response = await startGameSession(token, stage.id);
      setActiveSession(response.session);
      setActiveStage(stage);
      await refresh();
      setNotice("Game session started. Phaser will plug into this session next.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to start game session.");
    } finally {
      setIsBusy(false);
    }
  }

  const completeFromGame = useCallback(async (result: Match3Result) => {
    if (!activeSession) return;

    setIsBusy(true);
    setNotice("");

    try {
      const response = await completeGameSession(token, {
        sessionId: activeSession.id,
        outcome: result.outcome,
        clientScore: result.clientScore,
        movesUsed: result.movesUsed,
        timeTaken: result.timeTaken,
        boostersUsed: [],
        mistakes: result.mistakes
      });

      setActiveSession(null);
      setActiveStage(null);
      await refresh();
      setNotice(
        `${result.outcome === "PASSED" ? "Stage passed" : "Stage recorded"}: ${response.session.score} score, ${response.session.stars} star(s), ${response.session.xpEarned} XP.`
      );
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to complete game session.");
    } finally {
      setIsBusy(false);
    }
  }, [activeSession, token]);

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
        mistakes: [{ type: "PLAYER_EXITED_STAGE" }]
      });
      setActiveSession(null);
      setActiveStage(null);
      await refresh();
      setNotice("Stage abandoned and session recorded.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to abandon game session.");
    } finally {
      setIsBusy(false);
    }
  }, [activeSession, token]);

  return (
    <>
      <PageHeader
        eyebrow="CyberAw3h Game"
        title="Cyber Chips now power real game sessions"
        description="This vertical slice connects Phaser gameplay, chips, stage unlocks, session logging, XP, stars, and risk signals."
      />

      <section className="metric-grid">
        <MetricCard
          label="Cyber Chips"
          value={profile ? `${profile.chips}/${profile.maxChips}` : "0/0"}
          icon={BatteryCharging}
          tone="cyan"
        />
        <MetricCard label="XP" value={(profile?.xp ?? 0).toString()} icon={Sparkles} tone="green" />
        <MetricCard label="Stars" value={totalStars.toString()} icon={Star} tone="violet" />
        <MetricCard
          label="Sessions"
          value={(profile?.completedSessions ?? 0).toString()}
          icon={ShieldCheck}
          tone="blue"
        />
      </section>

      {notice ? <div className="notice">{notice}</div> : null}

      {activeSession && activeStage ? (
        <section className="glass-panel playable-stage-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">{activeStage.world}</span>
              <h2>{activeStage.title}</h2>
            </div>
            <button
              className="secondary-action"
              disabled={isBusy}
              onClick={abandonSession}
              type="button"
            >
              Exit Stage
            </button>
          </div>
          <Suspense fallback={<div className="playable-loading">Loading Phaser engine...</div>}>
            <Match3PhaserGame stage={activeStage} onComplete={completeFromGame} />
          </Suspense>
        </section>
      ) : null}

      <section className="game-shell">
        <div className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">World Map</span>
              <h2>Stage catalog</h2>
            </div>
            <Gamepad2 size={22} />
          </div>

          <div className="game-stage-list">
            {stages.map((stage) => (
              <StageRow
                isBusy={isBusy || Boolean(activeSession)}
                key={stage.id}
                onLaunch={launch}
                profile={profile}
                stage={stage}
              />
            ))}
          </div>
        </div>

        <aside className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Session Control</span>
              <h2>{activeStage?.title ?? "Ready to launch"}</h2>
            </div>
            <Play size={22} />
          </div>

          <div className="risk-list">
            <div className="risk-item">
              <span>Next Regen</span>
              <strong>{formatNextRegen(profile?.nextRegenerationAt)}</strong>
            </div>
            <div className="risk-item">
              <span>Backend Status</span>
              <strong>Connected</strong>
            </div>
            <div className="risk-item">
              <span>Engine</span>
              <strong>{activeSession ? "Phaser 3 Active" : "Ready"}</strong>
            </div>
            <p className="panel-copy">
              Select a stage to reserve a Cyber Chip, mount Phaser, and submit the result to the server.
            </p>
          </div>
        </aside>
      </section>
    </>
  );
}

function StageRow({
  stage,
  profile,
  isBusy,
  onLaunch
}: {
  stage: GameStage;
  profile: GameProfile | null;
  isBusy: boolean;
  onLaunch: (stage: GameStage) => void;
}) {
  const canPlay = stage.unlocked && (profile?.chips ?? 0) > 0;
  const objectives = Array.isArray(stage.objectives)
    ? stage.objectives
        .map((objective) => {
          if (typeof objective !== "object" || objective === null) return "";
          const item = objective as { tile?: string; count?: number };
          return `${item.count ?? ""} ${item.tile ?? "objective"}`.trim();
        })
        .filter(Boolean)
        .join(", ")
    : "Cyber mission objectives";

  return (
    <article className={stage.unlocked ? "game-stage-row" : "game-stage-row is-locked"}>
      <div>
        <span className="kicker">{stage.world}</span>
        <h3>{stage.title}</h3>
        <p>{objectives}</p>
      </div>
      <div className="game-stage-meta">
        <strong>{stage.difficulty}</strong>
        <span>{stage.topic}</span>
        <span>{stage.best.stars} star(s)</span>
      </div>
      <button disabled={!canPlay || isBusy} onClick={() => onLaunch(stage)} type="button">
        {stage.unlocked ? <Play size={16} /> : <Lock size={16} />}
        {canPlay ? "Launch" : stage.unlocked ? "No Chips" : "Locked"}
      </button>
    </article>
  );
}

function formatNextRegen(value: string | null | undefined) {
  if (!value) return "Full";
  return new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
