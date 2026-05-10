import { MailWarning } from "lucide-react";
import { PageHeader } from "../shared/PageHeader";

export function SimulationsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Simulations"
        title="Assigned cyber scenarios"
        description="Simulations measure how users respond to realistic phishing, social-engineering, and reporting situations."
      />
      <section className="content-grid">
        {[
          ["Suspicious Email Drill", "Phishing", "Due this week"],
          ["Fake Login Page Check", "Credential Theft", "Not started"]
        ].map(([title, topic, status]) => (
          <article className="glass-panel" key={title}>
            <div className="panel-heading">
              <div>
                <span className="kicker">{topic}</span>
                <h2>{title}</h2>
              </div>
              <MailWarning size={22} />
            </div>
            <p className="panel-copy">{status}. Results will update your risk profile and recommendations.</p>
          </article>
        ))}
      </section>
    </>
  );
}
