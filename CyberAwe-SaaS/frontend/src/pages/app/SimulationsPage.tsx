import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  MailWarning,
  MousePointerClick,
  ShieldAlert,
  Target,
  TimerReset,
  Volume2
} from "lucide-react";
import {
  type PhishingSimulation,
  getPhishingSimulations,
  openPhishingSimulation,
  recordLearnerEvent,
  submitPhishingSimulationEvent
} from "../../lib/api";
import { MetricCard } from "../shared/MetricCard";
import { PageHeader } from "../shared/PageHeader";

export function SimulationsPage({ token }: { token: string }) {
  const [simulations, setSimulations] = useState<PhishingSimulation[]>([]);
  const [activeSimulationId, setActiveSimulationId] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<{
    action: string;
    topic: string;
    score: number;
    recommendation: string;
  } | null>(null);
  const [notice, setNotice] = useState("");
  const [recordingAction, setRecordingAction] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const openedSimulationsRef = useRef(new Set<string>());

  useEffect(() => {
    getPhishingSimulations(token)
      .then((response) => {
        setSimulations(response.simulations);
        setActiveSimulationId(response.simulations[0]?.id ?? null);
        setIsLoading(false);
      })
      .catch((error: Error) => {
        setNotice(error.message);
        setIsLoading(false);
      });
  }, [token]);

  const activeSimulation =
    simulations.find((simulation) => simulation.id === activeSimulationId) ?? simulations[0];
  const assignedCount = useMemo(
    () => simulations.filter((simulation) => simulation.status === "ASSIGNED").length,
    [simulations]
  );
  const completedCount = useMemo(
    () => simulations.filter((simulation) => simulation.status === "COMPLETED" || simulation.completedAt).length,
    [simulations]
  );
  const isActiveCompleted = Boolean(
    activeSimulation?.completedAt || activeSimulation?.status === "COMPLETED"
  );

  useEffect(() => {
    if (!activeSimulationId || openedSimulationsRef.current.has(activeSimulationId)) return;

    openedSimulationsRef.current.add(activeSimulationId);
    openPhishingSimulation(token, activeSimulationId).catch(() => undefined);
  }, [activeSimulationId, token]);

  function playScenarioBriefing() {
    if (!activeSimulation || typeof window === "undefined" || !("speechSynthesis" in window)) {
      setNotice("Scenario audio is not available in this browser.");
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(
      `${activeSimulation.title}. ${activeSimulation.reason}. Scenario: ${activeSimulation.scenario}. Choose whether to report, click, ignore, or submit credentials.`
    );
    utterance.rate = 0.92;
    utterance.pitch = 1;
    window.speechSynthesis.speak(utterance);
    void recordLearnerEvent(token, {
      eventType: "AUDIO_BRIEFING_PLAYED",
      targetType: "SimulationTemplate",
      targetId: activeSimulation.id,
      topic: activeSimulation.topic,
      durationSeconds: 35,
      metadata: {
        surface: "simulation_lab",
        difficulty: activeSimulation.difficulty,
        title: activeSimulation.title
      }
    }).catch(() => undefined);
  }

  async function record(
    simulationId: string,
    action: "CLICKED_LINK" | "REPORTED" | "IGNORED" | "SUBMITTED_CREDENTIALS"
  ) {
    setNotice("");
    setRecordingAction(action);

    try {
      const result = await submitPhishingSimulationEvent(token, { simulationId, action });
      setLastResult({
        action,
        topic: result.risk.topic,
        score: result.risk.score,
        recommendation: result.recommendation
      });

      let updatedSimulations: PhishingSimulation[] = [];
      setSimulations((current) => {
        updatedSimulations = current.map((simulation) =>
          simulation.id === simulationId
            ? {
                ...simulation,
                status: result.attempt.status,
                lastAction: action,
                completedAt: result.attempt.completedAt
              }
            : simulation
        );
        return updatedSimulations;
      });

      setNotice(`${result.recommendation} ${result.risk.topic} risk is now ${result.risk.score}/100.`);

      window.setTimeout(() => {
        const nextUnresolved = updatedSimulations.find(
          (sim) =>
            sim.id !== simulationId &&
            sim.status !== "COMPLETED" &&
            !sim.completedAt
        );
        if (nextUnresolved) setActiveSimulationId(nextUnresolved.id);
      }, 1400);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to record this simulation action right now.");
    } finally {
      setRecordingAction(null);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Simulations"
        title="Assigned cyber scenarios"
        description="Simulations measure realistic phishing, social-engineering, and reporting behavior."
      />
      {notice ? <div className="notice">{notice}</div> : null}

      <section className="metric-grid">
        {isLoading ? (
          Array.from({ length: 4 }, (_, i) => (
            <div className="metric-card skeleton-card" key={i} aria-hidden="true">
              <span className="skeleton skeleton-line short" />
              <span className="skeleton skeleton-line medium" />
            </div>
          ))
        ) : (
          <>
            <MetricCard label="Scenarios" value={simulations.length.toString()} icon={MailWarning} tone="cyan" />
            <MetricCard label="Assigned" value={assignedCount.toString()} icon={Target} tone="green" />
            <MetricCard label="Completed" value={completedCount.toString()} icon={CheckCircle2} tone="violet" />
            <MetricCard label="Last Score" value={lastResult ? `${lastResult.score}/100` : "Pending"} icon={TimerReset} tone="blue" />
          </>
        )}
      </section>

      <section className="content-grid">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Simulation Queue</span>
              <h2>Scenario decision lab</h2>
            </div>
            <MailWarning size={22} />
          </div>
          <div className="module-list">
            {simulations.map((simulation) => (
              <button
                className={simulation.id === activeSimulation?.id ? "scenario-row is-active" : "scenario-row"}
                key={simulation.id}
                onClick={() => setActiveSimulationId(simulation.id)}
                type="button"
              >
                <span>
                  <strong>{simulation.title}</strong>
                  <small>{simulation.topic} / {simulation.difficulty}</small>
                  {simulation.lastAction ? <small>Last action: {formatAction(simulation.lastAction)}</small> : null}
                </span>
                <span className={simulation.status === "ASSIGNED" ? "status-pill warning" : "status-pill"}>
                  {simulation.status}
                </span>
              </button>
            ))}
          </div>
        </article>

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Active Scenario</span>
              <h2>{activeSimulation?.topic ?? "No scenario"}</h2>
            </div>
            <Eye size={22} />
          </div>
          {activeSimulation ? (
            <>
              <p className="panel-copy">{activeSimulation.reason}</p>
              {activeSimulation.scenario ? (
                <div className="simulation-scenario-card">
                  <strong>Scenario</strong>
                  <span>{activeSimulation.scenario}</span>
                </div>
              ) : null}
              <div className="simulation-threat-board" aria-label="Scenario decision evidence">
                <div>
                  <span>Pressure</span>
                  <strong>{inferScenarioPressure(activeSimulation)}</strong>
                </div>
                <div>
                  <span>Signal</span>
                  <strong>{activeSimulation.riskTags?.[0] ?? activeSimulation.topic}</strong>
                </div>
                <div>
                  <span>Best action</span>
                  <strong>Report and verify</strong>
                </div>
              </div>
              <button className="secondary-action full-button" onClick={playScenarioBriefing} type="button">
                <Volume2 size={16} />
                Play Scenario Briefing
              </button>
              {isActiveCompleted ? (
                <div className="simulation-completed-state">
                  <CheckCircle2 size={20} />
                  <div>
                    <strong>Scenario recorded</strong>
                    <span>Your response to this scenario has been captured as a risk signal.</span>
                    {activeSimulation.lastAction ? (
                      <small>Your choice: {formatAction(activeSimulation.lastAction)}</small>
                    ) : null}
                  </div>
                </div>
              ) : (
                <div className="simulation-actions stacked">
                  <button
                    aria-busy={recordingAction === "REPORTED"}
                    disabled={recordingAction !== null}
                    type="button"
                    onClick={() => record(activeSimulation.id, "REPORTED")}
                  >
                    <CheckCircle2 size={16} /> {recordingAction === "REPORTED" ? "Recording..." : "Reported"}
                  </button>
                  <button
                    aria-busy={recordingAction === "CLICKED_LINK"}
                    disabled={recordingAction !== null}
                    type="button"
                    onClick={() => record(activeSimulation.id, "CLICKED_LINK")}
                  >
                    <MousePointerClick size={16} /> {recordingAction === "CLICKED_LINK" ? "Recording..." : "Clicked"}
                  </button>
                  <button
                    aria-busy={recordingAction === "IGNORED"}
                    disabled={recordingAction !== null}
                    type="button"
                    onClick={() => record(activeSimulation.id, "IGNORED")}
                  >
                    <ShieldAlert size={16} /> {recordingAction === "IGNORED" ? "Recording..." : "Ignored"}
                  </button>
                  <button
                    aria-busy={recordingAction === "SUBMITTED_CREDENTIALS"}
                    disabled={recordingAction !== null}
                    type="button"
                    onClick={() => record(activeSimulation.id, "SUBMITTED_CREDENTIALS")}
                  >
                    <AlertTriangle size={16} />{" "}
                    {recordingAction === "SUBMITTED_CREDENTIALS" ? "Recording..." : "Submitted"}
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="empty-state compact">
              <MailWarning size={24} />
              <strong>No simulations assigned</strong>
              <span>Your simulation lab will populate when scenarios are available.</span>
            </div>
          )}
        </article>
      </section>

      <section className="content-grid stack-section">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Response Coaching</span>
              <h2>{lastResult ? `${lastResult.topic} updated` : "Awaiting your first action"}</h2>
            </div>
            <ShieldAlert size={22} />
          </div>
          {lastResult ? (
            <div className="timeline-list horizontal">
              <div className="timeline-item">
                <strong>{formatAction(lastResult.action)}</strong>
                <span>Recorded behavior</span>
              </div>
              <div className="timeline-item">
                <strong>{lastResult.score}/100</strong>
                <span>Current topic risk</span>
              </div>
              <div className="timeline-item">
                <strong>Recommendation</strong>
                <span>{lastResult.recommendation}</span>
              </div>
            </div>
          ) : (
            <p className="panel-copy">
              Simulation results will update this coaching panel and feed the adaptive risk engine.
            </p>
          )}
        </article>
      </section>
    </>
  );
}

function formatAction(action: string) {
  return action
    .split("_")
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(" ");
}

function inferScenarioPressure(simulation: PhishingSimulation) {
  const text = `${simulation.title} ${simulation.reason} ${simulation.scenario ?? ""}`.toLowerCase();
  if (text.includes("password") || text.includes("credential")) return "Credential request";
  if (text.includes("urgent") || text.includes("immediately")) return "Urgency";
  if (text.includes("file") || text.includes("attachment")) return "File lure";
  if (text.includes("payment") || text.includes("invoice")) return "Financial request";
  return "Trust verification";
}
