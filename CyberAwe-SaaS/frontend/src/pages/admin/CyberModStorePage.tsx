import { type FormEvent, useEffect, useMemo, useState } from "react";
import { Bot, CheckCircle2, Download, Filter, Library, Pencil, Search, Store } from "lucide-react";
import {
  type AiDraft,
  type CyberModStoreModule,
  type PlatformContentModule,
  createAiQuizDraft,
  createAiTailoringDraft,
  extractCyberModStoreModule,
  getAiDrafts,
  getCyberModStoreModules,
  getTenantContentModules,
  updateTenantContentModule
} from "../../lib/api";
import { PageHeader } from "../shared/PageHeader";

export function CyberModStorePage({ token }: { token: string }) {
  const [storeModules, setStoreModules] = useState<CyberModStoreModule[]>([]);
  const [tenantModules, setTenantModules] = useState<PlatformContentModule[]>([]);
  const [aiDrafts, setAiDrafts] = useState<AiDraft[]>([]);
  const [selectedModuleId, setSelectedModuleId] = useState("");
  const [topicFilter, setTopicFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [tailoringPrompt, setTailoringPrompt] = useState(
    "Tailor this module for this institution using local examples, simple language, and a short scenario-based quiz."
  );
  const [quizPrompt, setQuizPrompt] = useState(
    "Create a scenario-based adaptive quiz draft that tests the highest-risk behaviors in this module."
  );
  const [quizWeakTopics, setQuizWeakTopics] = useState("phishing, reporting, credentials");
  const [quizQuestionCount, setQuizQuestionCount] = useState(5);

  const topics = useMemo(
    () => ["ALL", ...Array.from(new Set(storeModules.map((module) => module.topic))).sort()],
    [storeModules]
  );

  const filteredModules = useMemo(() => {
    const query = search.trim().toLowerCase();

    return storeModules.filter((module) => {
      const matchesTopic = topicFilter === "ALL" || module.topic === topicFilter;
      const matchesSearch =
        !query ||
        module.title.toLowerCase().includes(query) ||
        module.topic.toLowerCase().includes(query) ||
        module.riskTags.some((tag) => tag.toLowerCase().includes(query));

      return matchesTopic && matchesSearch;
    });
  }, [search, storeModules, topicFilter]);

  async function refresh() {
    const [storeResponse, tenantResponse, draftsResponse] = await Promise.all([
      getCyberModStoreModules(token),
      getTenantContentModules(token),
      getAiDrafts(token)
    ]);

    setStoreModules(storeResponse.modules);
    setTenantModules(tenantResponse.modules);
    setAiDrafts(draftsResponse.drafts);

    if (!selectedModuleId && tenantResponse.modules.length > 0) {
      setSelectedModuleId(tenantResponse.modules[0].id);
    }
  }

  useEffect(() => {
    refresh().catch((error: Error) => setNotice(error.message));
  }, [token]);

  async function extract(moduleId: string) {
    setNotice("");
    const result = await extractCyberModStoreModule(token, moduleId);
    await refresh();
    setNotice(
      result.alreadyExtracted
        ? "This module already exists in your institution library."
        : "Module extracted into the institution library as a draft."
    );
  }

  const selectedModule = tenantModules.find((module) => module.id === selectedModuleId) ?? tenantModules[0];

  return (
    <>
      <PageHeader
        eyebrow="Institution Content Library"
        title="Browse and extract approved content"
        description="Institution admins can copy reviewed CyberAw3h modules into their own library before tailoring and assigning them."
      />

      <section className="metric-grid">
        <article className="metric-card cyan">
          <Store size={24} />
          <span>Available modules</span>
          <strong>{storeModules.length}</strong>
        </article>
        <article className="metric-card green">
          <Download size={24} />
          <span>Extracted</span>
          <strong>{storeModules.filter((module) => module.isExtracted).length}</strong>
        </article>
        <article className="metric-card violet">
          <Library size={24} />
          <span>Institution library</span>
          <strong>{tenantModules.length}</strong>
        </article>
        <article className="metric-card blue">
          <Filter size={24} />
          <span>Topics</span>
          <strong>{topics.length - 1}</strong>
        </article>
      </section>

      {notice ? <div className="notice">{notice}</div> : null}

      <section className="content-grid">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Master Store</span>
              <h2>Approved modules</h2>
            </div>
            <Store size={22} />
          </div>
          <div className="toolbar-row">
            <label>
              <Search size={16} />
              <input
                placeholder="Search topic, title, or tag"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
            <select value={topicFilter} onChange={(event) => setTopicFilter(event.target.value)}>
              {topics.map((topic) => (
                <option key={topic} value={topic}>
                  {topic === "ALL" ? "All topics" : topic}
                </option>
              ))}
            </select>
          </div>
          <div className="module-list">
            {filteredModules.length === 0 ? (
              <p className="panel-copy">No approved modules match this filter yet.</p>
            ) : (
              filteredModules.map((module) => (
                <StoreModuleRow key={module.id} module={module} onExtract={extract} />
              ))
            )}
          </div>
        </article>

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Institution Library</span>
              <h2>Extracted drafts</h2>
            </div>
            <Library size={22} />
          </div>
          <div className="risk-list">
            {tenantModules.length === 0 ? (
              <p className="panel-copy">Extracted modules will appear here as institution-owned drafts.</p>
            ) : (
              tenantModules.slice(0, 6).map((module) => (
                <div className="risk-item" key={module.id}>
                  <span>{module.title}</span>
                  <strong>{module.status}</strong>
                </div>
              ))
            )}
          </div>
        </article>
      </section>

      <section className="content-grid stack-section">
        <TenantTailoringPanel
          module={selectedModule}
          modules={tenantModules}
          onSelect={setSelectedModuleId}
          onSaved={(message) => {
            setNotice(message);
            refresh();
          }}
          token={token}
        />

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">AI Tailoring</span>
              <h2>Draft requests</h2>
            </div>
            <Bot size={22} />
          </div>
          {selectedModule ? (
            <div className="form-stack">
              <form
                className="form-stack"
                onSubmit={async (event) => {
                  event.preventDefault();
                  const result = await createAiTailoringDraft(token, selectedModule.id, {
                    prompt: tailoringPrompt,
                    tenantRequirements: tailoringPrompt
                  });
                  await refresh();
                  setNotice(`AI tailoring draft created for ${result.draft.module?.title ?? "module"}.`);
                }}
              >
                <textarea
                  aria-label="Tailoring draft prompt"
                  value={tailoringPrompt}
                  onChange={(event) => setTailoringPrompt(event.target.value)}
                />
                <button className="gradient-button" type="submit">
                  Create Tailoring Draft
                </button>
              </form>
              <form
                className="form-stack"
                onSubmit={async (event) => {
                  event.preventDefault();
                  const result = await createAiQuizDraft(token, selectedModule.id, {
                    prompt: quizPrompt,
                    weakTopics: quizWeakTopics
                      .split(",")
                      .map((topic) => topic.trim())
                      .filter(Boolean),
                    questionCount: quizQuestionCount
                  });
                  await refresh();
                  setNotice(`Adaptive quiz draft created for ${result.draft.module?.title ?? "module"}.`);
                }}
              >
                <textarea
                  aria-label="Quiz draft prompt"
                  value={quizPrompt}
                  onChange={(event) => setQuizPrompt(event.target.value)}
                />
                <div className="form-grid two-column">
                  <input
                    aria-label="Quiz weak topics"
                    value={quizWeakTopics}
                    onChange={(event) => setQuizWeakTopics(event.target.value)}
                  />
                  <input
                    aria-label="Quiz question count"
                    min={3}
                    max={8}
                    type="number"
                    value={quizQuestionCount}
                    onChange={(event) => setQuizQuestionCount(Number(event.target.value))}
                  />
                </div>
                <button className="secondary-button" type="submit">
                  Create Quiz Draft
                </button>
              </form>
            </div>
          ) : (
            <p className="panel-copy">Extract a module first, then request an AI tailoring draft.</p>
          )}

          <div className="draft-list">
            {aiDrafts.length === 0 ? (
              <p className="panel-copy">AI draft requests will appear here for human review.</p>
            ) : (
              aiDrafts.slice(0, 5).map((draft) => (
                <div className="draft-row" key={draft.id}>
                  <strong>{draft.module?.title ?? "Unlinked module"}</strong>
                  <span>{draft.status} / {draft.draftType.replace("_", " ")}</span>
                  <p>{draft.prompt}</p>
                </div>
              ))
            )}
          </div>
        </article>
      </section>
    </>
  );
}

function TenantTailoringPanel({
  module,
  modules,
  token,
  onSelect,
  onSaved
}: {
  module?: PlatformContentModule;
  modules: PlatformContentModule[];
  token: string;
  onSelect: (moduleId: string) => void;
  onSaved: (message: string) => void;
}) {
  const [form, setForm] = useState(() => moduleToForm(module));

  useEffect(() => {
    setForm(moduleToForm(module));
  }, [module?.id]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!module) return;

    await updateTenantContentModule(token, module.id, {
      ...form,
      riskTags: form.riskTags
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
      estimatedMinutes: Number(form.estimatedMinutes)
    });

    onSaved("Institution module tailored and saved.");
  }

  return (
    <article className="glass-panel wide-panel">
      <div className="panel-heading">
        <div>
          <span className="kicker">Institution Tailoring</span>
          <h2>Edit extracted draft</h2>
        </div>
        <Pencil size={22} />
      </div>

      {modules.length === 0 || !module ? (
        <p className="panel-copy">Extract a module from the master store before tailoring content.</p>
      ) : (
        <form className="form-stack" onSubmit={submit}>
          <select value={module.id} onChange={(event) => onSelect(event.target.value)}>
            {modules.map((tenantModule) => (
              <option key={tenantModule.id} value={tenantModule.id}>
                {tenantModule.title}
              </option>
            ))}
          </select>
          <input
            value={form.title}
            onChange={(event) => setForm({ ...form, title: event.target.value })}
          />
          <input
            value={form.topic}
            onChange={(event) => setForm({ ...form, topic: event.target.value })}
          />
          <textarea
            value={form.summary}
            onChange={(event) => setForm({ ...form, summary: event.target.value })}
          />
          <div className="form-grid compact-form-grid">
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
              onChange={(event) => setForm({ ...form, estimatedMinutes: Number(event.target.value) })}
            />
            <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
              <option value="DRAFT">Draft</option>
              <option value="REVIEW">Review</option>
              <option value="PUBLISHED">Published</option>
            </select>
          </div>
          <input
            value={form.riskTags}
            onChange={(event) => setForm({ ...form, riskTags: event.target.value })}
          />
          <button className="gradient-button" type="submit">
            Save Institution Module
          </button>
        </form>
      )}
    </article>
  );
}

function moduleToForm(module?: PlatformContentModule) {
  return {
    title: module?.title ?? "",
    topic: module?.topic ?? "",
    summary: module?.summary ?? "",
    difficulty: module?.difficulty ?? "FOUNDATIONAL",
    estimatedMinutes: module?.estimatedMinutes ?? 10,
    targetCategories: module?.targetCategories ?? [],
    riskTags: module?.riskTags.join(", ") ?? "",
    status: module?.status ?? "DRAFT"
  };
}

function StoreModuleRow({
  module,
  onExtract
}: {
  module: CyberModStoreModule;
  onExtract: (moduleId: string) => void;
}) {
  const sourceTag = module.riskTags.find((tag) => tag.startsWith("source:"));
  const source = sourceTag?.replace("source:", "") ?? "Reviewed source";

  return (
    <div className="content-module-row">
      <div>
        <strong>{module.title}</strong>
        <span>
          {module.topic} / {module.difficulty} / {source}
        </span>
        <p>{module.summary}</p>
      </div>
      <div className="content-module-meta">
        <span>{module.contentType.replace("_", " ")}</span>
        <span>{module.estimatedMinutes ?? "-"} min</span>
        <span>{module.targetCategories.map((category) => category.replace("_", " ")).join(", ")}</span>
        <button
          className={module.isExtracted ? "secondary-action is-complete" : "secondary-action"}
          disabled={module.isExtracted}
          onClick={() => onExtract(module.id)}
          type="button"
        >
          {module.isExtracted ? <CheckCircle2 size={16} /> : <Download size={16} />}
          {module.isExtracted ? "Extracted" : "Extract"}
        </button>
      </div>
    </div>
  );
}
