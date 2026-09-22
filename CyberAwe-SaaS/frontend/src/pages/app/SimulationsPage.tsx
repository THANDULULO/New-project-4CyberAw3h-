import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Eye,
  Flag,
  Inbox,
  Link,
  Lock,
  MailWarning,
  MousePointerClick,
  Paperclip,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Target,
  TimerReset,
  Trash2,
  Volume2,
  XCircle,
  Zap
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

type RedFlag = { icon: typeof Zap; label: string; explanation: string };

type RunGroup = {
  runId: string | null;
  runName: string | null;
  runType: string;
  stages: PhishingSimulation[];
};

function groupIntoRuns(simulations: PhishingSimulation[]): RunGroup[] {
  const runMap = new Map<string, RunGroup>();
  for (const sim of simulations) {
    const key = sim.runId ?? `standalone:${sim.id}`;
    if (!runMap.has(key)) {
      runMap.set(key, { runId: sim.runId ?? null, runName: sim.runName ?? null, runType: sim.runType ?? "PRACTICE", stages: [] });
    }
    runMap.get(key)!.stages.push(sim);
  }
  for (const group of runMap.values()) {
    group.stages.sort((a, b) => (a.stageIndex ?? 0) - (b.stageIndex ?? 0));
  }
  // Sort: REMEDIATION first, then CAMPAIGN, then PRACTICE
  return Array.from(runMap.values()).sort((a, b) => {
    const order = { REMEDIATION: 0, CAMPAIGN: 1, PRACTICE: 2 };
    return (order[a.runType as keyof typeof order] ?? 2) - (order[b.runType as keyof typeof order] ?? 2);
  });
}

export function SimulationsPage({ token }: { token: string }) {
  const wasCaught = new URLSearchParams(window.location.search).get("caught") === "1";
  const wasReported = new URLSearchParams(window.location.search).get("reported") === "1";

  const [simulations, setSimulations] = useState<PhishingSimulation[]>([]);
  const [activeSimulationId, setActiveSimulationId] = useState<string | null>(null);
  const [phase, setPhase] = useState<"inbox" | "email" | "reveal">("inbox");
  const [lastResult, setLastResult] = useState<{
    action: string;
    topic: string;
    score: number;
    recommendation: string;
    wasCorrect: boolean;
  } | null>(null);
  const [notice, setNotice] = useState("");
  const [recordingAction, setRecordingAction] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const openedSimulationsRef = useRef(new Set<string>());

  useEffect(() => {
    getPhishingSimulations(token)
      .then((response) => {
        setSimulations(response.simulations);
        setNotice("");
        const firstActive = response.simulations.find(
          (s) => s.status === "ASSIGNED" && !s.completedAt && !s.isLocked
        );
        setActiveSimulationId(firstActive?.id ?? response.simulations[0]?.id ?? null);
        setIsLoading(false);
      })
      .catch((error: Error) => {
        setNotice(error.message);
        setIsLoading(false);
      });
  }, [token]);

  const runs = useMemo(() => groupIntoRuns(simulations), [simulations]);
  const activeSimulation = simulations.find((s) => s.id === activeSimulationId) ?? simulations[0];

  const activeRun = useMemo(() => {
    if (!activeSimulation?.runId) return null;
    return runs.find((r) => r.runId === activeSimulation.runId) ?? null;
  }, [activeSimulation, runs]);

  const assignedCount = useMemo(
    () => simulations.filter((s) => s.status === "ASSIGNED" && !s.completedAt && !s.isLocked).length,
    [simulations]
  );
  const completedCount = useMemo(
    () => simulations.filter((s) => s.completedAt).length,
    [simulations]
  );
  const hasRemediation = useMemo(
    () => runs.some((r) => r.runType === "REMEDIATION" && r.stages.some((s) => !s.completedAt)),
    [runs]
  );
  const isActiveCompleted = Boolean(activeSimulation?.completedAt || activeSimulation?.status === "COMPLETED");
  const isActiveLocked = Boolean(activeSimulation?.isLocked);
  const isActiveRemediation = activeSimulation?.runType === "REMEDIATION";

  useEffect(() => {
    if (!activeSimulationId || openedSimulationsRef.current.has(activeSimulationId)) return;
    if (isActiveLocked) return;
    openedSimulationsRef.current.add(activeSimulationId);
    openPhishingSimulation(token, activeSimulation?.templateId ?? activeSimulationId).catch(() => undefined);
    setPhase("inbox");
    setLastResult(null);
  }, [activeSimulationId, token, isActiveLocked, activeSimulation?.templateId]);

  function openEmail() {
    setPhase("email");
  }

  function playScenarioBriefing() {
    if (!activeSimulation || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(
      `${activeSimulation.title}. ${activeSimulation.reason}. ${activeSimulation.scenario}. Decide: report, click, ignore, or submit credentials.`
    );
    utterance.rate = 0.92;
    window.speechSynthesis.speak(utterance);
    void recordLearnerEvent(token, {
      eventType: "AUDIO_BRIEFING_PLAYED",
      targetType: "SimulationTemplate",
      targetId: activeSimulation.templateId ?? activeSimulation.id,
      topic: activeSimulation.topic,
      durationSeconds: 35,
      metadata: { surface: "simulation_lab", difficulty: activeSimulation.difficulty }
    }).catch(() => undefined);
  }

  async function record(
    simulationId: string,
    action: "CLICKED_LINK" | "REPORTED" | "IGNORED" | "SUBMITTED_CREDENTIALS"
  ) {
    setNotice("");
    setRecordingAction(action);
    try {
      const result = await submitPhishingSimulationEvent(token, {
        simulationId: activeSimulation?.templateId ?? simulationId,
        attemptId: simulationId,
        action
      });
      const wasCorrect = action === "REPORTED";
      setLastResult({
        action,
        topic: result.risk.topic,
        score: result.risk.score,
        recommendation: result.recommendation,
        wasCorrect
      });
      setPhase("reveal");

      let updatedSimulations: PhishingSimulation[] = [];
      setSimulations((current) => {
        updatedSimulations = current.map((s) =>
          s.id === simulationId
            ? { ...s, status: result.attempt.status, lastAction: action, completedAt: result.attempt.completedAt }
            : s
        );
        // Unlock next stage in the same run after completing current
        return updatedSimulations.map((s) => {
          if (s.runId === activeSimulation?.runId && s.isLocked) {
            const prevStage = updatedSimulations.find(
              (p) => p.runId === s.runId && (p.stageIndex ?? 0) === (s.stageIndex ?? 0) - 1
            );
            if (prevStage?.completedAt) {
              return { ...s, isLocked: false };
            }
          }
          return s;
        });
      });

      window.setTimeout(() => {
        const nextStage = updatedSimulations.find(
          (s) => s.id !== simulationId && !s.completedAt && !s.isLocked &&
            s.runId === activeSimulation?.runId
        );
        const nextAny = updatedSimulations.find(
          (s) => s.id !== simulationId && !s.completedAt && !s.isLocked
        );
        const next = nextStage ?? nextAny;
        if (next) {
          setActiveSimulationId(next.id);
          setPhase("inbox");
          setLastResult(null);
        }
      }, 8000);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to record this simulation action.");
    } finally {
      setRecordingAction(null);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Simulation Lab"
        title={hasRemediation ? "Mandatory training active" : "Phishing Simulation Lab"}
        description={hasRemediation
          ? "You have mandatory training due. Complete your assigned scenarios to clear your remediation flag."
          : "Each scenario mirrors a real threat your department faces. Make the call — report, ignore, or investigate."}
      />

      <section className="metric-grid">
        {isLoading
          ? Array.from({ length: 4 }, (_, i) => (
              <div className="metric-card skeleton-card" key={i} aria-hidden="true">
                <span className="skeleton skeleton-line short" />
                <span className="skeleton skeleton-line medium" />
              </div>
            ))
          : <>
              <MetricCard label="Scenarios" value={simulations.length.toString()} icon={MailWarning} tone="cyan" />
              <MetricCard label="Pending" value={assignedCount.toString()} icon={Target} tone="green" />
              <MetricCard label="Completed" value={completedCount.toString()} icon={CheckCircle2} tone="violet" />
              <MetricCard
                label="Last Score"
                value={lastResult ? `${lastResult.score}/100` : "—"}
                icon={TimerReset}
                tone="blue"
              />
            </>}
      </section>

      {notice ? <div className="notice">{notice}</div> : null}

      {wasCaught && (
        <div className="sim-caught-banner">
          <AlertTriangle size={20} />
          <div>
            <strong>You clicked a simulated phishing link</strong>
            <span>This was a controlled security simulation. No harm done — but this is exactly how real attacks start. Complete your mandatory training below.</span>
          </div>
        </div>
      )}

      {wasReported && !wasCaught && (
        <div className="sim-reported-banner">
          <ShieldCheck size={20} />
          <div>
            <strong>Good catch — you reported that email!</strong>
            <span>You correctly identified and reported a suspicious email directly from your inbox. That is exactly the right response. Your risk score has been updated to reflect this.</span>
          </div>
        </div>
      )}

      {activeRun && (
        <div className={`sim-run-banner${activeRun.runType === "REMEDIATION" ? " is-remediation" : ""}`}>
          <div className="sim-run-banner-left">
            {activeRun.runType === "REMEDIATION" ? <ShieldAlert size={16} /> : <Shield size={16} />}
            <div>
              <strong>{activeRun.runName}</strong>
              <span>{activeRun.runType === "REMEDIATION" ? "Mandatory Training" : activeRun.runType === "CAMPAIGN" ? "Assigned Campaign" : "Practice Run"}</span>
            </div>
          </div>
          <div className="sim-run-stages">
            {activeRun.stages.map((stage, i) => (
              <button
                key={stage.id}
                type="button"
                className={[
                  "sim-run-stage-pip",
                  stage.completedAt ? "is-done" : "",
                  stage.id === activeSimulationId ? "is-active" : "",
                  stage.isLocked ? "is-locked" : ""
                ].filter(Boolean).join(" ")}
                onClick={() => {
                  if (!stage.isLocked) {
                    setActiveSimulationId(stage.id);
                    setPhase("inbox");
                    setLastResult(null);
                  }
                }}
                title={stage.isLocked ? "Complete previous stage first" : stage.title}
              >
                {stage.completedAt
                  ? <CheckCircle2 size={12} />
                  : stage.isLocked
                    ? <Lock size={12} />
                    : <span>{i + 1}</span>}
              </button>
            ))}
          </div>
          <span className="sim-run-progress-label">
            {activeRun.stages.filter((s) => s.completedAt).length} / {activeRun.stages.length} complete
          </span>
        </div>
      )}

      <div className="sim-inbox-layout">
        <aside className="sim-inbox-sidebar">
          <div className="sim-inbox-header">
            <Inbox size={16} />
            <span>Inbox ({assignedCount} pending)</span>
          </div>
          {isLoading
            ? Array.from({ length: 3 }, (_, i) => (
                <div className="sim-inbox-item skeleton-card" key={i} aria-hidden="true">
                  <span className="skeleton skeleton-line medium" />
                  <span className="skeleton skeleton-line short" style={{ marginTop: 6 }} />
                </div>
              ))
            : simulations.length === 0
              ? <div className="sim-inbox-empty">
                  <MailWarning size={24} />
                  <strong>Inbox empty</strong>
                  <span>No simulations assigned yet.</span>
                </div>
              : runs.flatMap((run) =>
                  run.stages.map((sim) => (
                    <button
                      key={sim.id}
                      className={[
                        "sim-inbox-item",
                        sim.id === activeSimulation?.id ? "is-active" : "",
                        sim.completedAt ? "is-read" : "is-unread",
                        sim.isLocked ? "is-locked-item" : "",
                        run.runType === "REMEDIATION" && !sim.completedAt ? "is-mandatory" : ""
                      ].filter(Boolean).join(" ")}
                      type="button"
                      disabled={sim.isLocked}
                      onClick={() => {
                        if (!sim.isLocked) {
                          setActiveSimulationId(sim.id);
                          setPhase("inbox");
                          setLastResult(null);
                        }
                      }}
                    >
                      {sim.isLocked
                        ? <Lock size={14} className="sim-inbox-lock" />
                        : run.runType === "REMEDIATION" && !sim.completedAt
                          ? <ShieldAlert size={14} className="sim-inbox-mandatory-dot" />
                          : <span className="sim-inbox-dot" />}
                      <div>
                        <strong>{sim.title}</strong>
                        <small>
                          {run.runType === "REMEDIATION"
                            ? `MANDATORY · Stage ${(sim.stageIndex ?? 0) + 1} of ${sim.totalInRun}`
                            : run.runType === "CAMPAIGN" && sim.runName
                              ? `${sim.runName} · Stage ${(sim.stageIndex ?? 0) + 1} of ${sim.totalInRun}`
                              : sim.topic}
                          {" · "}{sim.difficulty}
                        </small>
                      </div>
                      {sim.completedAt
                        ? <ShieldCheck size={14} className="sim-inbox-done" />
                        : sim.isLocked
                          ? null
                          : <ChevronRight size={14} />}
                    </button>
                  ))
                )}
        </aside>

        <div className="sim-email-pane">
          {!activeSimulation
            ? <div className="sim-no-selection">
                <Inbox size={36} />
                <strong>Select a scenario from your inbox</strong>
              </div>
            : isActiveLocked
              ? <div className="sim-locked-pane">
                  <Lock size={40} />
                  <h3>Stage locked</h3>
                  <p>Complete the previous stage in this simulation run to unlock this scenario.</p>
                  {activeRun && (
                    <div className="sim-run-stage-pills">
                      {activeRun.stages.map((s, i) => (
                        <span key={s.id} className={`sim-stage-pill ${s.completedAt ? "done" : s.id === activeSimulationId ? "current" : "locked"}`}>
                          {s.completedAt ? <CheckCircle2 size={12} /> : <span>{i + 1}</span>}
                          {s.title}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              : phase === "inbox"
                ? <SimEmailPreview
                    simulation={activeSimulation}
                    isCompleted={isActiveCompleted}
                    onOpen={openEmail}
                    onPlayAudio={playScenarioBriefing}
                  />
                : phase === "email"
                  ? <SimEmailBody
                      simulation={activeSimulation}
                      isCompleted={isActiveCompleted}
                      recordingAction={recordingAction}
                      onRecord={(action) => void record(activeSimulation.id, action)}
                      onPlayAudio={playScenarioBriefing}
                    />
                  : <SimReveal
                      simulation={activeSimulation}
                      result={lastResult}
                      activeRun={activeRun}
                      onNext={() => {
                        const next = simulations.find(
                          (s) => s.id !== activeSimulation.id && !s.completedAt && !s.isLocked
                        );
                        if (next) {
                          setActiveSimulationId(next.id);
                          setPhase("inbox");
                          setLastResult(null);
                        } else {
                          setPhase("inbox");
                        }
                      }}
                    />}
        </div>
      </div>
    </>
  );
}

function SimEmailPreview({
  simulation,
  isCompleted,
  onOpen,
  onPlayAudio
}: {
  simulation: PhishingSimulation;
  isCompleted: boolean;
  onOpen: () => void;
  onPlayAudio: () => void;
}) {
  const sender = inferSender(simulation);
  return (
    <div className="sim-email-preview">
      {simulation.runType === "REMEDIATION" && !simulation.completedAt && (
        <div className="sim-mandatory-header">
          <ShieldAlert size={14} />
          <span>Mandatory training — complete all stages to clear your flag</span>
        </div>
      )}
      {simulation.runName && (
        <div className="sim-stage-breadcrumb">
          {simulation.runType === "REMEDIATION" ? <ShieldAlert size={12} /> : <Shield size={12} />}
          <span>{simulation.runName}</span>
          <ChevronRight size={12} />
          <span>Stage {(simulation.stageIndex ?? 0) + 1} of {simulation.totalInRun ?? 1}</span>
        </div>
      )}
      <div className="sim-email-preview-header">
        <div className="sim-sender-avatar">{sender.name.charAt(0)}</div>
        <div className="sim-email-preview-meta">
          <strong>{sender.name}</strong>
          <span>{sender.address}</span>
        </div>
        <span className="sim-difficulty-badge">{simulation.difficulty}</span>
      </div>
      <h3 className="sim-email-subject">{simulation.title}</h3>
      <p className="sim-email-teaser">{simulation.reason}</p>
      {isCompleted
        ? <div className="sim-completed-banner">
            <ShieldCheck size={18} />
            <div>
              <strong>Scenario completed</strong>
              <span>Your response was recorded as a risk signal. {simulation.lastAction ? `You chose: ${formatAction(simulation.lastAction)}.` : ""}</span>
            </div>
          </div>
        : <div className="sim-open-row">
            <button className="gradient-button" type="button" onClick={onOpen}>
              <Eye size={16} /> Open email
            </button>
            <button className="secondary-action" type="button" onClick={onPlayAudio}>
              <Volume2 size={16} /> Audio briefing
            </button>
          </div>}
    </div>
  );
}

function SimEmailBody({
  simulation,
  isCompleted,
  recordingAction,
  onRecord,
  onPlayAudio
}: {
  simulation: PhishingSimulation;
  isCompleted: boolean;
  recordingAction: string | null;
  onRecord: (action: "CLICKED_LINK" | "REPORTED" | "IGNORED" | "SUBMITTED_CREDENTIALS") => void;
  onPlayAudio: () => void;
}) {
  const sender = inferSender(simulation);
  const redFlags = inferRedFlags(simulation);
  const hasAttachment = simulation.scenario?.toLowerCase().includes("attachment") ||
    simulation.scenario?.toLowerCase().includes("file") || false;
  const hasLink = simulation.scenario?.toLowerCase().includes("link") ||
    simulation.scenario?.toLowerCase().includes("click") ||
    simulation.scenario?.toLowerCase().includes("http") || true;

  return (
    <div className="sim-email-full">
      <div className="sim-email-toolbar">
        <button className="secondary-action compact" type="button" onClick={onPlayAudio}>
          <Volume2 size={14} /> Listen
        </button>
        <span className="sim-topic-tag">{simulation.topic}</span>
        {simulation.runName && (
          <span className="sim-run-tag">
            <Shield size={12} />
            {simulation.runName} · Stage {(simulation.stageIndex ?? 0) + 1}/{simulation.totalInRun ?? 1}
          </span>
        )}
      </div>

      <div className="sim-email-envelope">
        <div className="sim-email-header-row">
          <div className="sim-sender-avatar large">{sender.name.charAt(0)}</div>
          <div className="sim-email-header-info">
            <div className="sim-email-from">
              <strong>{sender.name}</strong>
              <span className="sim-email-address">&lt;{sender.address}&gt;</span>
            </div>
            <div className="sim-email-to">To: me</div>
          </div>
          <time className="sim-email-time">{getSimTime()}</time>
        </div>

        <h2 className="sim-email-subject-line">{simulation.title}</h2>

        <div className="sim-email-body">
          <p>{simulation.scenario ?? simulation.reason}</p>

          {hasLink ? (
            <div className="sim-fake-link">
              <Link size={14} />
              <span>secure-portal-login.{sender.domain}/verify?token=a8f3k2m</span>
            </div>
          ) : null}

          {hasAttachment ? (
            <div className="sim-fake-attachment">
              <Paperclip size={14} />
              <span>Invoice_Payment_Confirmation.pdf</span>
              <small>284 KB</small>
            </div>
          ) : null}

          <p className="sim-email-footer-copy">
            This is an automated message. If you did not request this action, contact your IT helpdesk immediately.
          </p>
        </div>
      </div>

      {isCompleted
        ? <div className="sim-completed-banner">
            <ShieldCheck size={18} />
            <strong>Already responded</strong>
            <span>{simulation.lastAction ? `You chose: ${formatAction(simulation.lastAction)}.` : "Response recorded."}</span>
          </div>
        : <div className="sim-action-panel">
            <p className="sim-action-label">What do you do?</p>
            <div className="sim-action-grid">
              <button
                className="sim-action-btn report"
                aria-busy={recordingAction === "REPORTED"}
                disabled={recordingAction !== null}
                type="button"
                onClick={() => onRecord("REPORTED")}
              >
                <Flag size={18} />
                <strong>{recordingAction === "REPORTED" ? "Recording…" : "Report it"}</strong>
                <small>Report to security team</small>
              </button>
              <button
                className="sim-action-btn click"
                aria-busy={recordingAction === "CLICKED_LINK"}
                disabled={recordingAction !== null}
                type="button"
                onClick={() => onRecord("CLICKED_LINK")}
              >
                <MousePointerClick size={18} />
                <strong>{recordingAction === "CLICKED_LINK" ? "Recording…" : "Click the link"}</strong>
                <small>Follow the instructions</small>
              </button>
              <button
                className="sim-action-btn ignore"
                aria-busy={recordingAction === "IGNORED"}
                disabled={recordingAction !== null}
                type="button"
                onClick={() => onRecord("IGNORED")}
              >
                <Trash2 size={18} />
                <strong>{recordingAction === "IGNORED" ? "Recording…" : "Delete it"}</strong>
                <small>Looks suspicious, ignore</small>
              </button>
              <button
                className="sim-action-btn submit"
                aria-busy={recordingAction === "SUBMITTED_CREDENTIALS"}
                disabled={recordingAction !== null}
                type="button"
                onClick={() => onRecord("SUBMITTED_CREDENTIALS")}
              >
                <AlertTriangle size={18} />
                <strong>{recordingAction === "SUBMITTED_CREDENTIALS" ? "Recording…" : "Enter credentials"}</strong>
                <small>Log in as requested</small>
              </button>
            </div>
          </div>}

      {redFlags.length > 0 ? (
        <details className="sim-red-flags-hint">
          <summary><ShieldAlert size={14} /> Not sure? Check the warning signs</summary>
          <div className="sim-red-flags-list">
            {redFlags.map((flag, i) => (
              <div key={i} className="sim-red-flag">
                <flag.icon size={14} />
                <div>
                  <strong>{flag.label}</strong>
                  <span>{flag.explanation}</span>
                </div>
              </div>
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
}

function SimReveal({
  simulation,
  result,
  activeRun,
  onNext
}: {
  simulation: PhishingSimulation;
  result: { action: string; topic: string; score: number; recommendation: string; wasCorrect: boolean } | null;
  activeRun: RunGroup | null;
  onNext: () => void;
}) {
  const redFlags = inferRedFlags(simulation);
  const runCompleted = activeRun
    ? activeRun.stages.every((s) => s.id === simulation.id || s.completedAt)
    : false;

  return (
    <div className="sim-reveal">
      <div className={`sim-reveal-verdict ${result?.wasCorrect ? "correct" : "incorrect"}`}>
        {result?.wasCorrect
          ? <><ShieldCheck size={32} /><h2>Well done — you reported it!</h2></>
          : <><XCircle size={32} /><h2>This was a simulation</h2></>}
        <p>{result?.recommendation ?? "Your response has been recorded as a behavioral risk signal."}</p>
      </div>

      <div className="sim-reveal-meta">
        <div>
          <span>Your action</span>
          <strong>{result ? formatAction(result.action) : "—"}</strong>
        </div>
        <div>
          <span>{result?.topic} risk score</span>
          <strong className={result && result.score > 50 ? "risk-high" : "risk-ok"}>
            {result?.score ?? "—"}/100
          </strong>
        </div>
        <div>
          <span>Best response</span>
          <strong>Report to security team</strong>
        </div>
      </div>

      {activeRun && (
        <div className="sim-run-reveal-progress">
          <h4><Shield size={14} /> {activeRun.runName}</h4>
          <div className="sim-run-stage-track">
            {activeRun.stages.map((stage, i) => (
              <div
                key={stage.id}
                className={[
                  "sim-run-stage-node",
                  stage.completedAt || stage.id === simulation.id ? "is-done" : "is-pending"
                ].join(" ")}
              >
                <div className="sim-run-stage-dot">
                  {stage.completedAt || stage.id === simulation.id
                    ? <CheckCircle2 size={14} />
                    : <span>{i + 1}</span>}
                </div>
                <span>{stage.title}</span>
              </div>
            ))}
          </div>
          {runCompleted && (
            <div className="sim-run-complete-badge">
              <ShieldCheck size={16} /> Simulation run complete!
            </div>
          )}
        </div>
      )}

      {redFlags.length > 0 ? (
        <div className="sim-red-flags-reveal">
          <h3><ShieldAlert size={16} /> Here's what gave it away</h3>
          <div className="sim-red-flags-list">
            {redFlags.map((flag, i) => (
              <div key={i} className="sim-red-flag">
                <flag.icon size={14} />
                <div>
                  <strong>{flag.label}</strong>
                  <span>{flag.explanation}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="sim-reveal-actions">
        <button className="gradient-button" type="button" onClick={onNext}>
          <Shield size={16} /> {runCompleted ? "Back to inbox" : "Next scenario"}
        </button>
      </div>
    </div>
  );
}

function inferSender(simulation: PhishingSimulation) {
  const text = `${simulation.title} ${simulation.reason} ${simulation.scenario ?? ""}`.toLowerCase();
  if (text.includes("it") || text.includes("helpdesk") || text.includes("support")) {
    return { name: "IT Support Desk", address: "support@it-helpdesk.net", domain: "it-helpdesk.net" };
  }
  if (text.includes("hr") || text.includes("human resource") || text.includes("payroll")) {
    return { name: "HR Department", address: "hr-noreply@hr-portal.co.za", domain: "hr-portal.co.za" };
  }
  if (text.includes("microsoft") || text.includes("office") || text.includes("account")) {
    return { name: "Microsoft Account Team", address: "account-security@microsoft-alerts.com", domain: "microsoft-alerts.com" };
  }
  if (text.includes("bank") || text.includes("payment") || text.includes("invoice")) {
    return { name: "Finance & Payments", address: "noreply@secure-payments-verify.com", domain: "secure-payments-verify.com" };
  }
  if (text.includes("student") || text.includes("university") || text.includes("portal")) {
    return { name: "Student Portal Admin", address: "admin@student-portal-secure.ac.za", domain: "student-portal-secure.ac.za" };
  }
  return { name: "Security Notification", address: "security@verify-account-now.net", domain: "verify-account-now.net" };
}

function inferRedFlags(simulation: PhishingSimulation): RedFlag[] {
  const text = `${simulation.title} ${simulation.reason} ${simulation.scenario ?? ""}`.toLowerCase();
  const flags: RedFlag[] = [];

  if (text.includes("urgent") || text.includes("immediately") || text.includes("expire")) {
    flags.push({
      icon: Zap,
      label: "Urgency language",
      explanation: "Attackers create pressure by saying your account will expire or be locked. Legitimate organizations don't rush you."
    });
  }
  if (text.includes("click") || text.includes("link") || text.includes("http")) {
    flags.push({
      icon: Link,
      label: "Suspicious link",
      explanation: "The link domain doesn't match the organization it claims to be from. Hover before clicking — always."
    });
  }
  if (text.includes("password") || text.includes("credential") || text.includes("login")) {
    flags.push({
      icon: AlertTriangle,
      label: "Credential request",
      explanation: "Legitimate IT departments never ask for your password via email. This is a classic social engineering tactic — attackers impersonate your organisation's IT team to steal your credentials."
    });
  }
  if (text.includes("attachment") || text.includes("file") || text.includes("document")) {
    flags.push({
      icon: Paperclip,
      label: "Unexpected attachment",
      explanation: "Attachments you didn't request are a common delivery method for malware. Verify with the sender directly."
    });
  }
  if (text.includes("payment") || text.includes("invoice") || text.includes("transfer")) {
    flags.push({
      icon: ShieldAlert,
      label: "Financial pressure",
      explanation: "Payment-change requests over email are a major fraud vector. Always verify by phone using a known number."
    });
  }

  if (flags.length === 0) {
    flags.push({
      icon: Eye,
      label: "Sender domain mismatch",
      explanation: "The sender's email address doesn't match the organization it claims to represent. Check the domain carefully."
    });
  }

  return flags.slice(0, 3);
}

function getSimTime() {
  const now = new Date();
  const h = now.getHours().toString().padStart(2, "0");
  const m = now.getMinutes().toString().padStart(2, "0");
  return `${h}:${m}`;
}

function formatAction(action: string) {
  return action
    .split("_")
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(" ");
}
