import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Eye,
  Flag,
  Inbox,
  Link,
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

export function SimulationsPage({ token }: { token: string }) {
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
        const firstUnread = response.simulations.find((s) => s.status === "ASSIGNED" && !s.completedAt);
        setActiveSimulationId(firstUnread?.id ?? response.simulations[0]?.id ?? null);
        setIsLoading(false);
      })
      .catch((error: Error) => {
        setNotice(error.message);
        setIsLoading(false);
      });
  }, [token]);

  const activeSimulation = simulations.find((s) => s.id === activeSimulationId) ?? simulations[0];
  const assignedCount = useMemo(() => simulations.filter((s) => s.status === "ASSIGNED").length, [simulations]);
  const completedCount = useMemo(
    () => simulations.filter((s) => s.status === "COMPLETED" || s.completedAt).length,
    [simulations]
  );
  const isActiveCompleted = Boolean(activeSimulation?.completedAt || activeSimulation?.status === "COMPLETED");

  useEffect(() => {
    if (!activeSimulationId || openedSimulationsRef.current.has(activeSimulationId)) return;
    openedSimulationsRef.current.add(activeSimulationId);
    openPhishingSimulation(token, activeSimulationId).catch(() => undefined);
    setPhase("inbox");
    setLastResult(null);
  }, [activeSimulationId, token]);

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
      targetId: activeSimulation.id,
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
      const result = await submitPhishingSimulationEvent(token, { simulationId, action });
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
        return updatedSimulations;
      });

      window.setTimeout(() => {
        const nextUnresolved = updatedSimulations.find(
          (s) => s.id !== simulationId && s.status !== "COMPLETED" && !s.completedAt
        );
        if (nextUnresolved) {
          setActiveSimulationId(nextUnresolved.id);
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
        title="Realistic phishing & social engineering scenarios"
        description="Each scenario is delivered as a real-looking email. Decide what you'd do — your response is measured and feeds your risk profile."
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
              : simulations.map((sim) => (
                  <button
                    key={sim.id}
                    className={[
                      "sim-inbox-item",
                      sim.id === activeSimulation?.id ? "is-active" : "",
                      sim.completedAt ? "is-read" : "is-unread"
                    ].filter(Boolean).join(" ")}
                    type="button"
                    onClick={() => {
                      setActiveSimulationId(sim.id);
                      setPhase("inbox");
                      setLastResult(null);
                    }}
                  >
                    <span className="sim-inbox-dot" />
                    <div>
                      <strong>{sim.title}</strong>
                      <small>{sim.topic} · {sim.difficulty}</small>
                    </div>
                    {sim.completedAt
                      ? <ShieldCheck size={14} className="sim-inbox-done" />
                      : <ChevronRight size={14} />}
                  </button>
                ))}
        </aside>

        <div className="sim-email-pane">
          {!activeSimulation
            ? <div className="sim-no-selection">
                <Inbox size={36} />
                <strong>Select a scenario from your inbox</strong>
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
                    onNext={() => {
                      const next = simulations.find(
                        (s) => s.id !== activeSimulation.id && s.status !== "COMPLETED" && !s.completedAt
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
                <small>Send to IT security</small>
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
  onNext
}: {
  simulation: PhishingSimulation;
  result: { action: string; topic: string; score: number; recommendation: string; wasCorrect: boolean } | null;
  onNext: () => void;
}) {
  const redFlags = inferRedFlags(simulation);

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
          <strong>Report to IT security</strong>
        </div>
      </div>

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
          <Shield size={16} /> Next scenario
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
      explanation: "Legitimate IT departments never ask for your password via email. This is a classic social engineering tactic."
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
