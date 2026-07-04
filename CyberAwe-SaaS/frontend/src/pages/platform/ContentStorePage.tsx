import { type FormEvent, useEffect, useMemo, useState } from "react";
import { BookOpen, CheckCircle2, ExternalLink, Plus, ShieldCheck, Store } from "lucide-react";
import {
  type PlatformContentModule,
  createPlatformModule,
  getPlatformModules
} from "../../lib/api";
import { PageHeader } from "../shared/PageHeader";

const trustedSources = [
  "CISA",
  "NIST",
  "NCSC UK",
  "NCSC ZA",
  "SANS Institute",
  "OWASP",
  "CIS Controls",
  "MS-ISAC",
  "ISO/IEC 27002",
  "Microsoft Security",
  "Google Security",
  "IBM Security",
  "Proofpoint",
  "KnowBe4",
  "ENISA",
  "ACSC Australia",
  "Vendor Threat Report",
  "Institution Policy",
  "Internal Research"
];

const categoryOptions = [
  "STUDENT",
  "LECTURER",
  "ADMIN_STAFF",
  "IT_STAFF",
  "MANAGEMENT",
  "EXECUTIVE"
];

const categoryLabels: Record<string, string> = {
  STUDENT: "Students",
  LECTURER: "Lecturers",
  ADMIN_STAFF: "Admin staff",
  IT_STAFF: "IT staff",
  MANAGEMENT: "Management",
  EXECUTIVE: "Executives"
};

const blankForm = {
  title: "",
  topic: "",
  summary: "",
  contentType: "MODULE",
  difficulty: "FOUNDATIONAL",
  estimatedMinutes: 10,
  targetCategories: [] as string[],
  riskTags: "",
  sourceName: "CISA",
  sourceUrl: "",
  status: "REVIEW"
};

export function ContentStorePage({ token }: { token: string }) {
  const [modules, setModules] = useState<PlatformContentModule[]>([]);
  const [notice, setNotice] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [form, setForm] = useState(blankForm);

  const publishedCount = useMemo(
    () => modules.filter((module) => module.status === "PUBLISHED").length,
    [modules]
  );

  const reviewCount = useMemo(
    () => modules.filter((module) => module.status === "REVIEW").length,
    [modules]
  );

  async function refresh() {
    const response = await getPlatformModules(token);
    setModules(response.modules);
  }

  useEffect(() => {
    refresh().catch((error: Error) => setNotice(error.message));
  }, [token]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setNotice("");
    setIsSubmitting(true);

    try {
      const response = await createPlatformModule(token, {
        ...form,
        riskTags: form.riskTags
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean),
        estimatedMinutes: Number(form.estimatedMinutes)
      });

      setModules((current) => [response.module, ...current]);
      setForm(blankForm);
      setNotice(
        response.notificationCount
          ? `Module added and ${response.notificationCount} workspace manager(s) notified.`
          : "Module added to master store."
      );
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to add this module right now.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function toggleCategory(category: string) {
    setForm((current) => ({
      ...current,
      targetCategories: current.targetCategories.includes(category)
        ? current.targetCategories.filter((item) => item !== category)
        : [...current.targetCategories, category]
    }));
  }

  return (
    <>
      <PageHeader
        eyebrow="CyberModStore"
        title="Master content governance"
        description="Add reviewed, authoritative security awareness content to the CyberModStore. Published modules become available for all workspace managers to extract into their libraries. Tenant admins receive in-app and email notifications when new content is published."
      />

      <section className="metric-grid">
        <article className="metric-card cyan">
          <Store size={24} />
          <span>Total modules</span>
          <strong>{modules.length}</strong>
        </article>
        <article className="metric-card green">
          <CheckCircle2 size={24} />
          <span>Published</span>
          <strong>{publishedCount}</strong>
        </article>
        <article className="metric-card violet">
          <ShieldCheck size={24} />
          <span>In review</span>
          <strong>{reviewCount}</strong>
        </article>
        <article className="metric-card blue">
          <ExternalLink size={24} />
          <span>Source types</span>
          <strong>{trustedSources.length}</strong>
        </article>
      </section>

      {notice ? <div className="notice">{notice}</div> : null}

      <section className="content-grid">
        <article className="glass-panel centered-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Add Content</span>
              <h2>New reviewed module</h2>
            </div>
            <Plus size={22} />
          </div>

          <div className="content-ingestion-guide">
            <p>
              <strong>Recommended sources:</strong> CISA alerts, NIST SP 800 series, NCSC guidance,
              SANS reading room, OWASP guides, CIS Controls. Write an original summary — do not paste
              copyrighted text verbatim. Set status to <strong>Review</strong> until a second team
              member approves, then publish to notify all workspace managers.
            </p>
          </div>

          <form className="form-stack" onSubmit={submit}>
            <input
              placeholder="Module title, e.g. Recognising Spear-Phishing Attacks"
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
            />
            <input
              placeholder="Topic, e.g. Phishing Awareness"
              value={form.topic}
              onChange={(event) => setForm({ ...form, topic: event.target.value })}
            />
            <textarea
              placeholder="Write a concise original summary (2–4 sentences) describing what this module covers, the risk it addresses, and what learners will be able to do after completing it."
              value={form.summary}
              onChange={(event) => setForm({ ...form, summary: event.target.value })}
            />
            <div className="form-grid compact-form-grid">
              <select
                value={form.contentType}
                onChange={(event) => setForm({ ...form, contentType: event.target.value })}
              >
                <option value="MODULE">Module</option>
                <option value="QUIZ">Quiz</option>
                <option value="SIMULATION">Simulation</option>
                <option value="GAME_BRIEF">Game Brief</option>
                <option value="POLICY">Policy</option>
              </select>
              <select
                value={form.difficulty}
                onChange={(event) => setForm({ ...form, difficulty: event.target.value })}
              >
                <option value="FOUNDATIONAL">Foundational</option>
                <option value="INTERMEDIATE">Intermediate</option>
                <option value="ADVANCED">Advanced</option>
              </select>
              <input
                min="1"
                max="120"
                placeholder="Est. minutes"
                type="number"
                value={form.estimatedMinutes}
                onChange={(event) =>
                  setForm({ ...form, estimatedMinutes: Number(event.target.value) })
                }
              />
              <select
                value={form.status}
                onChange={(event) => setForm({ ...form, status: event.target.value })}
              >
                <option value="DRAFT">Draft</option>
                <option value="REVIEW">Review</option>
                <option value="PUBLISHED">Published</option>
              </select>
            </div>

            <div>
              <p className="field-hint">Target audience (select all that apply)</p>
              <div className="category-pills">
                {categoryOptions.map((category) => (
                  <button
                    className={form.targetCategories.includes(category) ? "is-selected" : ""}
                    key={category}
                    onClick={() => toggleCategory(category)}
                    type="button"
                  >
                    {categoryLabels[category] ?? category}
                  </button>
                ))}
              </div>
            </div>

            <input
              placeholder="Risk tags, comma-separated, e.g. phishing, credential theft, email security"
              value={form.riskTags}
              onChange={(event) => setForm({ ...form, riskTags: event.target.value })}
            />

            <div className="form-grid compact-form-grid">
              <select
                value={form.sourceName}
                onChange={(event) => setForm({ ...form, sourceName: event.target.value })}
              >
                {trustedSources.map((source) => (
                  <option key={source} value={source}>
                    {source}
                  </option>
                ))}
              </select>
              <input
                placeholder="Source URL (reference link)"
                value={form.sourceUrl}
                onChange={(event) => setForm({ ...form, sourceUrl: event.target.value })}
              />
            </div>

            <button
              aria-busy={isSubmitting}
              className="gradient-button"
              disabled={isSubmitting || !form.title.trim() || !form.topic.trim() || !form.summary.trim()}
              type="submit"
            >
              {isSubmitting ? "Adding to Master Store..." : "Add to Master Store"}
            </button>
          </form>
        </article>

        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Master Store</span>
              <h2>Reviewed content inventory</h2>
            </div>
            <BookOpen size={22} />
          </div>
          <div className="module-list">
            {modules.length === 0 ? (
              <div className="empty-state compact">
                <Store size={24} />
                <strong>No content in the master store yet</strong>
                <span>
                  Add your first reviewed module to make it available to workspace managers. Once
                  published, workspace managers are notified and can extract it into their libraries.
                </span>
              </div>
            ) : (
              modules.map((module) => <ContentModuleRow key={module.id} module={module} />)
            )}
          </div>
        </article>
      </section>
    </>
  );
}

function ContentModuleRow({ module }: { module: PlatformContentModule }) {
  const sourceTag = module.riskTags.find((tag) => tag.startsWith("source:"));
  const source = sourceTag?.replace("source:", "") ?? "Reviewed source";
  const statusClass =
    module.status === "PUBLISHED"
      ? "status-active"
      : module.status === "REVIEW"
        ? "status-review"
        : "status-pilot";

  return (
    <div className="content-module-row">
      <div>
        <strong>{module.title}</strong>
        <span>{module.topic} &middot; {module.difficulty} &middot; ~{module.estimatedMinutes} min</span>
        <p>{module.summary}</p>
        <div className="module-row-tags">
          {module.targetCategories.map((cat) => (
            <span className="tag-pill" key={cat}>{cat.replace("_", " ")}</span>
          ))}
        </div>
      </div>
      <div className="content-module-meta">
        <span>{module.contentType.replace("_", " ")}</span>
        <span>{source}</span>
        <strong className={statusClass}>{module.status}</strong>
      </div>
    </div>
  );
}
