import { type FormEvent, useEffect, useMemo, useState } from "react";
import { BookOpen, CheckCircle2, ExternalLink, Plus, ShieldCheck, Store } from "lucide-react";
import {
  type PlatformContentModule,
  createPlatformModule,
  getPlatformModules
} from "../../lib/api";
import { PageHeader } from "../shared/PageHeader";

const trustedSources = [
  "OWASP",
  "CISA",
  "NIST",
  "Microsoft Security",
  "Google Security",
  "Vendor Threat Report",
  "Institution Policy"
];

const categoryOptions = [
  "STUDENT",
  "LECTURER",
  "ADMIN_STAFF",
  "IT_STAFF",
  "MANAGEMENT",
  "EXECUTIVE"
];

export function ContentStorePage({ token }: { token: string }) {
  const [modules, setModules] = useState<PlatformContentModule[]>([]);
  const [notice, setNotice] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [form, setForm] = useState({
    title: "OWASP Top 10 Awareness Brief",
    topic: "Web Application Security",
    summary:
      "A reviewed awareness module that introduces common web application risks and safe reporting behavior for institutional users.",
    contentType: "MODULE",
    difficulty: "FOUNDATIONAL",
    estimatedMinutes: 12,
    targetCategories: ["IT_STAFF", "LECTURER"],
    riskTags: "owasp, web security, secure behavior",
    sourceName: "OWASP",
    sourceUrl: "https://owasp.org/www-project-top-ten/",
    status: "REVIEW"
  });

  const publishedCount = useMemo(
    () => modules.filter((module) => module.status === "PUBLISHED").length,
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
      setNotice(
        response.notificationCount
          ? `Master CyberModStore module published and ${response.notificationCount} workspace manager reminder(s) queued.`
          : "Master CyberModStore module added for review."
      );
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to add this master content right now.");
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
        description="CyberAw3h operations teams add reviewed awareness content, source metadata, and approval status before workspaces can extract modules."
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
          <span>Review queue</span>
          <strong>{modules.length - publishedCount}</strong>
        </article>
        <article className="metric-card blue">
          <ExternalLink size={24} />
          <span>Source types</span>
          <strong>{trustedSources.length}</strong>
        </article>
      </section>

      {notice ? <div className="notice">{notice}</div> : null}

      <section className="content-grid">
        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Add Content</span>
              <h2>Reviewed source module</h2>
            </div>
            <Plus size={22} />
          </div>

          <form className="form-stack" onSubmit={submit}>
            <input
              placeholder="Module title"
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
            />
            <input
              placeholder="Topic"
              value={form.topic}
              onChange={(event) => setForm({ ...form, topic: event.target.value })}
            />
            <textarea
              placeholder="Module summary"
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
                <option value="REVIEW">Review</option>
                <option value="DRAFT">Draft</option>
                <option value="PUBLISHED">Published</option>
              </select>
            </div>

            <div className="category-pills">
              {categoryOptions.map((category) => (
                <button
                  className={form.targetCategories.includes(category) ? "is-selected" : ""}
                  key={category}
                  onClick={() => toggleCategory(category)}
                  type="button"
                >
                  {category.replace("_", " ")}
                </button>
              ))}
            </div>

            <input
              placeholder="Risk tags, separated by commas"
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
                placeholder="Source URL"
                value={form.sourceUrl}
                onChange={(event) => setForm({ ...form, sourceUrl: event.target.value })}
              />
            </div>
            <button
              aria-busy={isSubmitting}
              className="gradient-button"
              disabled={isSubmitting || !form.title.trim() || !form.topic.trim()}
              type="submit"
            >
              {isSubmitting ? "Adding Content..." : "Add to Master Store"}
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
              <p className="panel-copy">
                No master content has been added yet. Add a reviewed source module to start the
                CyberModStore library.
              </p>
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

  return (
    <div className="content-module-row">
      <div>
        <strong>{module.title}</strong>
        <span>{module.topic}</span>
        <p>{module.summary}</p>
      </div>
      <div className="content-module-meta">
        <span>{module.contentType.replace("_", " ")}</span>
        <span>{module.difficulty}</span>
        <span>{source}</span>
        <strong>{module.status}</strong>
      </div>
    </div>
  );
}
