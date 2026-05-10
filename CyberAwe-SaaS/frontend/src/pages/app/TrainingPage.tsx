import { BookOpen } from "lucide-react";
import { type LoginResponse } from "../../lib/api";
import { formatCategory } from "../routeUtils";
import { PageHeader } from "../shared/PageHeader";

export function TrainingPage({ session }: { session: LoginResponse }) {
  const modules = [
    ["Phishing Defence Essentials", "12 min", "Assigned", "Phishing Awareness"],
    ["Password and MFA Hygiene", "9 min", "Recommended", "Password Security"],
    ["Data Handling Basics", "15 min", "Queued", "Data Protection"]
  ];

  return (
    <>
      <PageHeader
        eyebrow="Assigned Training"
        title="Training matched to your role and risk"
        description={`Content can be adapted for ${formatCategory(session.user.institutionCategory).toLowerCase()} users, then assigned by the tenant admin.`}
      />
      <section className="module-grid">
        {modules.map(([title, duration, status, topic]) => (
          <article className="module-card" key={title}>
            <BookOpen size={22} />
            <span>{topic}</span>
            <h2>{title}</h2>
            <p>{duration} learning module with quiz checks and completion tracking.</p>
            <div>
              <strong>{status}</strong>
              <button type="button">Open</button>
            </div>
          </article>
        ))}
      </section>
    </>
  );
}
