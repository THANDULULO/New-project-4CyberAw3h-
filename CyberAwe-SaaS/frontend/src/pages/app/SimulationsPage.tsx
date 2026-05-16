import { useEffect, useState } from "react";
import { CheckCircle2, MailWarning, MousePointerClick, ShieldAlert } from "lucide-react";
import {
  type PhishingSimulation,
  getPhishingSimulations,
  submitPhishingSimulationEvent
} from "../../lib/api";
import { PageHeader } from "../shared/PageHeader";

export function SimulationsPage({ token }: { token: string }) {
  const [simulations, setSimulations] = useState<PhishingSimulation[]>([]);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    getPhishingSimulations(token)
      .then((response) => setSimulations(response.simulations))
      .catch((error: Error) => setNotice(error.message));
  }, [token]);

  async function record(simulationId: string, action: "CLICKED_LINK" | "REPORTED" | "IGNORED") {
    const result = await submitPhishingSimulationEvent(token, { simulationId, action });
    setNotice(`${result.recommendation} ${result.risk.topic} risk is now ${result.risk.score}/100.`);
  }

  return (
    <>
      <PageHeader
        eyebrow="Simulations"
        title="Assigned cyber scenarios"
        description="Simulations measure realistic phishing, social-engineering, and reporting behavior."
      />
      {notice ? <div className="notice">{notice}</div> : null}
      <section className="module-grid">
        {simulations.map((simulation) => (
          <article className="glass-panel module-card" key={simulation.id}>
            <MailWarning size={26} />
            <span className="kicker">{simulation.topic}</span>
            <h2>{simulation.title}</h2>
            <p>{simulation.reason}</p>
            <div className="badge-row">
              <span>{simulation.difficulty}</span>
              <span>{simulation.status}</span>
            </div>
            <div className="simulation-actions">
              <button type="button" onClick={() => record(simulation.id, "REPORTED")}>
                <CheckCircle2 size={16} /> Reported
              </button>
              <button type="button" onClick={() => record(simulation.id, "CLICKED_LINK")}>
                <MousePointerClick size={16} /> Clicked
              </button>
              <button type="button" onClick={() => record(simulation.id, "IGNORED")}>
                <ShieldAlert size={16} /> Ignored
              </button>
            </div>
          </article>
        ))}
      </section>
    </>
  );
}
