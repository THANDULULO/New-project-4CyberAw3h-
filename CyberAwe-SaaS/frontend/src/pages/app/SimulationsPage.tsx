import { useEffect, useState } from "react";
import { MailWarning } from "lucide-react";
import {
  type LoginResponse,
  type PhishingSimulation,
  getPhishingSimulations,
  submitPhishingSimulationEvent
} from "../../lib/api";
import { PageHeader } from "../shared/PageHeader";

export function SimulationsPage({ session }: { session: LoginResponse }) {
  const [simulations, setSimulations] = useState<PhishingSimulation[]>([]);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    getPhishingSimulations(session.accessToken)
      .then((result) => setSimulations(result.simulations))
      .catch((error: Error) => setNotice(error.message));
  }, [session.accessToken]);

  async function recordEvent(simulationId: string, action: "CLICKED_LINK" | "REPORTED") {
    const result = await submitPhishingSimulationEvent(session.accessToken, {
      simulationId,
      action
    });

    setNotice(result.recommendation);
  }

  return (
    <>
      <PageHeader
        eyebrow="Simulations"
        title="Assigned cyber scenarios"
        description="Simulations measure how users respond to realistic phishing, social-engineering, and reporting situations."
      />
      {notice ? <div className="notice">{notice}</div> : null}
      <section className="content-grid">
        {simulations.map((simulation) => (
          <article className="glass-panel" key={simulation.id}>
            <div className="panel-heading">
              <div>
                <span className="kicker">{simulation.topic}</span>
                <h2>{simulation.title}</h2>
              </div>
              <MailWarning size={22} />
            </div>
            <p className="panel-copy">
              {simulation.difficulty}. {simulation.reason}
            </p>
            <div className="button-row">
              <button className="secondary-action" type="button" onClick={() => recordEvent(simulation.id, "REPORTED")}>
                Reported
              </button>
              <button className="secondary-action" type="button" onClick={() => recordEvent(simulation.id, "CLICKED_LINK")}>
                Clicked Link
              </button>
            </div>
          </article>
        ))}
      </section>
    </>
  );
}
