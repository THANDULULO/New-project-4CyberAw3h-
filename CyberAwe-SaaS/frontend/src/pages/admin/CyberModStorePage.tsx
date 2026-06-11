import { type FormEvent, useEffect, useMemo, useState } from "react";
import {
  Bot,
  CheckCircle2,
  Clock3,
  Download,
  Eye,
  Filter,
  Library,
  Pencil,
  Plus,
  Rocket,
  Search,
  ShieldCheck,
  Sparkles,
  Store,
  Target,
  Trash2
} from "lucide-react";
import {
  ModuleArtwork,
  getModuleSourceLabel,
  getModuleSourceUrl,
  isDisplayRiskTag
} from "../../components/ModuleArtwork";
import {
  type AiDraft,
  type ContentQuizQuestion,
  type CyberModStoreModule,
  type PlatformContentModule,
  type SimulationTemplateRecord,
  createAdminSimulationTemplate,
  createAiQuizDraft,
  createAiSimulationDraft,
  createAiTailoringDraft,
  createTenantContentModule,
  extractCyberModStoreModule,
  getAdminSimulationTemplates,
  getAiDrafts,
  getCyberModStoreModules,
  getModuleQuizQuestions,
  getTenantContentModules,
  reviewAiDraft,
  saveModuleQuizQuestions,
  updateAdminSimulationTemplate,
  updateTenantContentModule
} from "../../lib/api";
import { PageHeader } from "../shared/PageHeader";

export const CAMPAIGN_SELECTED_MODULE_KEY = "cyberaw3h-campaign-selected-module";

const audienceLabels: Record<string, string> = {
  STUDENT: "Students",
  LECTURER: "Lecturers",
  ADMIN_STAFF: "Admin staff",
  IT_STAFF: "IT teams",
  MANAGEMENT: "Management",
  EXECUTIVE: "Executives",
  EXTERNAL_AUDITOR: "Auditors"
};

export function CyberModStorePage({
  token,
  onNavigate
}: {
  token: string;
  onNavigate: (path: string) => void;
}) {
  const [storeModules, setStoreModules] = useState<CyberModStoreModule[]>([]);
  const [tenantModules, setTenantModules] = useState<PlatformContentModule[]>([]);
  const [aiDrafts, setAiDrafts] = useState<AiDraft[]>([]);
  const [selectedModuleId, setSelectedModuleId] = useState("");
  const [previewModuleId, setPreviewModuleId] = useState("");
  const [topicFilter, setTopicFilter] = useState("ALL");
  const [contentTypeFilter, setContentTypeFilter] = useState("ALL");
  const [difficultyFilter, setDifficultyFilter] = useState("ALL");
  const [audienceFilter, setAudienceFilter] = useState("ALL");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [extractingModuleId, setExtractingModuleId] = useState<string | null>(null);
  const [assigningModuleId, setAssigningModuleId] = useState<string | null>(null);
  const [isTailoringDrafting, setIsTailoringDrafting] = useState(false);
  const [isQuizDrafting, setIsQuizDrafting] = useState(false);
  const [isSimulationDrafting, setIsSimulationDrafting] = useState(false);
  const [reviewingDraftId, setReviewingDraftId] = useState<string | null>(null);
  const [tailoringPrompt, setTailoringPrompt] = useState(
    "Tailor this module for this workspace using local examples, simple language, and a short scenario-based quiz."
  );
  const [quizPrompt, setQuizPrompt] = useState(
    "Create a scenario-based adaptive quiz draft that tests the highest-risk behaviors in this module."
  );
  const [quizWeakTopics, setQuizWeakTopics] = useState("phishing, reporting, credentials");
  const [quizQuestionCount, setQuizQuestionCount] = useState(5);
  const [simulationPrompt, setSimulationPrompt] = useState(
    "Create a realistic phishing simulation draft that tests verification, reporting, and credential safety."
  );
  const [simulationScenarioType, setSimulationScenarioType] = useState("Phishing email");
  const [simulationDifficulty, setSimulationDifficulty] = useState("FOUNDATIONAL");
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [isCreatingModule, setIsCreatingModule] = useState(false);
  const [createForm, setCreateForm] = useState({
    title: "",
    topic: "",
    summary: "",
    difficulty: "FOUNDATIONAL"
  });

  const topics = useMemo(
    () => ["ALL", ...Array.from(new Set(storeModules.map((module) => module.topic))).sort()],
    [storeModules]
  );
  const contentTypes = useMemo(
    () => ["ALL", ...Array.from(new Set(storeModules.map((module) => module.contentType))).sort()],
    [storeModules]
  );
  const difficulties = useMemo(
    () => ["ALL", ...Array.from(new Set(storeModules.map((module) => module.difficulty))).sort()],
    [storeModules]
  );
  const audiences = useMemo(
    () => [
      "ALL",
      ...Array.from(new Set(storeModules.flatMap((module) => module.targetCategories))).sort()
    ],
    [storeModules]
  );
  const roles = useMemo(
    () => [
      "ALL",
      ...Array.from(
        new Set(storeModules.flatMap((module) => module.riskTags.filter((tag) => tag.startsWith("role:"))))
      ).sort()
    ],
    [storeModules]
  );

  const filteredModules = useMemo(() => {
    const query = search.trim().toLowerCase();

    return storeModules.filter((module) => {
      const matchesTopic = topicFilter === "ALL" || module.topic === topicFilter;
      const matchesType = contentTypeFilter === "ALL" || module.contentType === contentTypeFilter;
      const matchesDifficulty = difficultyFilter === "ALL" || module.difficulty === difficultyFilter;
      const matchesAudience =
        audienceFilter === "ALL" || module.targetCategories.includes(audienceFilter);
      const matchesRole = roleFilter === "ALL" || module.riskTags.includes(roleFilter);
      const matchesSearch =
        !query ||
        module.title.toLowerCase().includes(query) ||
        module.topic.toLowerCase().includes(query) ||
        module.summary?.toLowerCase().includes(query) ||
        module.riskTags.some((tag) => tag.toLowerCase().includes(query));

      return matchesTopic && matchesType && matchesDifficulty && matchesAudience && matchesRole && matchesSearch;
    });
  }, [audienceFilter, contentTypeFilter, difficultyFilter, roleFilter, search, storeModules, topicFilter]);

  const featuredModule =
    storeModules.find((module) => module.topic.toLowerCase().includes("phishing")) ??
    storeModules[0] ??
    null;
  const previewModule =
    storeModules.find((module) => module.id === previewModuleId) ??
    featuredModule ??
    filteredModules[0] ??
    null;
  const selectedModule =
    tenantModules.find((module) => module.id === selectedModuleId) ?? tenantModules[0];
  const extractedCount = storeModules.filter((module) => module.isExtracted).length;
  const recommendedModules = storeModules
    .filter((module) => !module.isExtracted)
    .slice(0, 4);

  async function refresh() {
    setIsLoading(true);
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

    if (!previewModuleId && storeResponse.modules.length > 0) {
      setPreviewModuleId(storeResponse.modules[0].id);
    }

    setIsLoading(false);
  }

  useEffect(() => {
    refresh().catch((error: Error) => { setNotice(error.message); setIsLoading(false); });
  }, [token]);

  async function extract(moduleId: string) {
    setNotice("");
    setExtractingModuleId(moduleId);

    try {
      const result = await extractCyberModStoreModule(token, moduleId);
      await refresh();
      setSelectedModuleId(result.module.id);
      setNotice(
        result.alreadyExtracted
          ? "This module already exists in your workspace library."
          : "Module extracted into the workspace library as a draft."
      );
      return result.module;
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to extract this module right now.");
      return null;
    } finally {
      setExtractingModuleId(null);
    }
  }

  async function assignFromStore(module: CyberModStoreModule) {
    setNotice("");
    setAssigningModuleId(module.id);

    try {
      const tenantModuleId = module.tenantModuleId ?? (await extract(module.id))?.id;

      if (!tenantModuleId) return;

      window.sessionStorage.setItem(CAMPAIGN_SELECTED_MODULE_KEY, tenantModuleId);
      onNavigate("/admin/campaigns");
    } finally {
      setAssigningModuleId(null);
    }
  }

  async function reviewDraft(draftId: string, status: "APPROVED" | "REJECTED") {
    setNotice("");
    setReviewingDraftId(draftId);

    try {
      const result = await reviewAiDraft(token, draftId, {
        status,
        reviewNotes:
          status === "APPROVED"
            ? "Reviewed and approved by workspace content owner."
            : "Rejected by workspace content owner."
      });
      await refresh();
      setNotice(
        result.simulationTemplate
          ? "Simulation draft approved and published into the learner simulation lab."
          : `AI draft ${status.toLowerCase()}.`
      );
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to review this AI draft right now.");
    } finally {
      setReviewingDraftId(null);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="CyberModStore"
        title="Curate, tailor, and assign awareness content"
        description="Browse reviewed platform modules, preview their training value, extract them into your workspace, and launch campaigns from the same flow."
      />

      <section className="metric-grid">
        <article className="metric-card cyan">
          <Store size={24} />
          <span>Store inventory</span>
          <strong>{storeModules.length}</strong>
        </article>
        <article className="metric-card green">
          <Download size={24} />
          <span>Extracted</span>
          <strong>{extractedCount}</strong>
        </article>
        <article className="metric-card violet">
          <Library size={24} />
          <span>Workspace drafts</span>
          <strong>{tenantModules.length}</strong>
        </article>
        <article className="metric-card blue">
          <Filter size={24} />
          <span>Topics</span>
          <strong>{topics.length - 1}</strong>
        </article>
      </section>

      {notice ? <div className="notice">{notice}</div> : null}

      <section className="modstore-hero-panel">
        <div className="modstore-hero-copy">
          <span className="kicker">Featured Content</span>
          <h2>{featuredModule?.title ?? "CyberAw3h reviewed awareness modules"}</h2>
          <p>
            {featuredModule?.summary ??
              "Content cards combine topic, difficulty, estimated duration, audience fit, and evidence value so managers can decide quickly."}
          </p>
          <div className="modstore-hero-actions">
            {featuredModule ? (
              <>
                <button type="button" onClick={() => setPreviewModuleId(featuredModule.id)}>
                  <Eye size={16} />
                  View details
                </button>
                <button type="button" onClick={() => void assignFromStore(featuredModule)}>
                  <Rocket size={16} />
                  {featuredModule.isExtracted ? "Assign campaign" : "Extract and assign"}
                </button>
              </>
            ) : null}
          </div>
        </div>
        <div className="modstore-featured-cover">
          <ModuleArtwork module={featuredModule} size="large" />
        </div>
      </section>

      <section className="modstore-workbench">
        <article className="glass-panel wide-panel modstore-market-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Marketplace</span>
              <h2>Reviewed modules and assessments</h2>
            </div>
            <Store size={22} />
          </div>

          <div className="modstore-filter-bar">
            <label>
              <Search size={16} />
              <input
                placeholder="Search title, topic, summary, or tag"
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
            <select
              value={contentTypeFilter}
              onChange={(event) => setContentTypeFilter(event.target.value)}
            >
              {contentTypes.map((type) => (
                <option key={type} value={type}>
                  {type === "ALL" ? "All content types" : formatLabel(type)}
                </option>
              ))}
            </select>
            <select
              value={difficultyFilter}
              onChange={(event) => setDifficultyFilter(event.target.value)}
            >
              {difficulties.map((difficulty) => (
                <option key={difficulty} value={difficulty}>
                  {difficulty === "ALL" ? "All difficulty levels" : formatLabel(difficulty)}
                </option>
              ))}
            </select>
            <select
              value={audienceFilter}
              onChange={(event) => setAudienceFilter(event.target.value)}
            >
              {audiences.map((audience) => (
                <option key={audience} value={audience}>
                  {audience === "ALL" ? "All audiences" : formatAudience(audience)}
                </option>
              ))}
            </select>
            <select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)}>
              {roles.map((role) => (
                <option key={role} value={role}>
                  {role === "ALL" ? "All roles" : formatLabel(role)}
                </option>
              ))}
            </select>
          </div>

          <div className="modstore-card-grid">
            {isLoading ? (
              Array.from({ length: 6 }).map((_, index) => (
                <div className="glass-panel" key={index} style={{ minHeight: 120, padding: "18px 16px" }}>
                  <span className="skeleton skeleton-line medium" />
                  <span className="skeleton skeleton-line short" style={{ marginTop: 8 }} />
                  <span className="skeleton skeleton-line full" style={{ marginTop: 8 }} />
                </div>
              ))
            ) : filteredModules.length === 0 ? (
              <div className="empty-state compact">
                <Search size={24} />
                <strong>No matching content</strong>
                <span>Adjust the filters to see more reviewed modules.</span>
              </div>
            ) : (
              filteredModules.map((module) => (
                <StoreModuleCard
                  isAssigning={assigningModuleId === module.id}
                  isExtracting={extractingModuleId === module.id}
                  isSelected={previewModule?.id === module.id}
                  key={module.id}
                  module={module}
                  onAssign={assignFromStore}
                  onExtract={extract}
                  onPreview={setPreviewModuleId}
                />
              ))
            )}
          </div>
        </article>

        <aside className="glass-panel modstore-preview-panel">
          <ModulePreview
            isAssigning={previewModule ? assigningModuleId === previewModule.id : false}
            isExtracting={previewModule ? extractingModuleId === previewModule.id : false}
            module={previewModule}
            onAssign={assignFromStore}
            onExtract={extract}
          />
        </aside>
      </section>

      <section className="content-grid stack-section">
        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Recommended Next</span>
              <h2>Content gaps to consider</h2>
            </div>
            <Sparkles size={22} />
          </div>
          <div className="modstore-recommendation-list">
            {recommendedModules.length === 0 ? (
              <p className="panel-copy">Your workspace has extracted all available store modules.</p>
            ) : (
              recommendedModules.map((module) => (
                <button key={module.id} type="button" onClick={() => setPreviewModuleId(module.id)}>
                  <ModuleArtwork module={module} size="small" />
                  <span>{module.topic}</span>
                  <strong>{module.title}</strong>
                </button>
              ))
            )}
          </div>
        </article>

        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Workspace Library</span>
              <h2>Extracted drafts and live modules</h2>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <button
                className="secondary-action"
                type="button"
                onClick={() => setShowCreateForm((c) => !c)}
              >
                <Plus size={15} /> {showCreateForm ? "Cancel" : "New module"}
              </button>
              <Library size={22} />
            </div>
          </div>

          {showCreateForm && (
            <form
              className="form-stack"
              style={{ marginBottom: 16 }}
              onSubmit={async (event) => {
                event.preventDefault();
                setIsCreatingModule(true);
                try {
                  const result = await createTenantContentModule(token, {
                    title: createForm.title,
                    topic: createForm.topic,
                    summary: createForm.summary,
                    difficulty: createForm.difficulty,
                    targetCategories: [],
                    riskTags: []
                  });
                  setCreateForm({ title: "", topic: "", summary: "", difficulty: "FOUNDATIONAL" });
                  setShowCreateForm(false);
                  await refresh();
                  setSelectedModuleId(result.module.id);
                  setNotice(`Module "${result.module.title}" created as a draft.`);
                } catch (createError) {
                  setNotice(createError instanceof Error ? createError.message : "Unable to create module.");
                } finally {
                  setIsCreatingModule(false);
                }
              }}
            >
              <input
                placeholder="Module title (e.g. Phishing Awareness for Finance Teams)"
                required
                value={createForm.title}
                onChange={(event) => setCreateForm({ ...createForm, title: event.target.value })}
              />
              <input
                placeholder="Topic (e.g. Phishing)"
                required
                value={createForm.topic}
                onChange={(event) => setCreateForm({ ...createForm, topic: event.target.value })}
              />
              <textarea
                placeholder="Summary — describe what learners will gain from this module (min 10 characters)"
                required
                rows={3}
                value={createForm.summary}
                onChange={(event) => setCreateForm({ ...createForm, summary: event.target.value })}
              />
              <select
                value={createForm.difficulty}
                onChange={(event) => setCreateForm({ ...createForm, difficulty: event.target.value })}
              >
                <option value="FOUNDATIONAL">Foundational</option>
                <option value="INTERMEDIATE">Intermediate</option>
                <option value="ADVANCED">Advanced</option>
              </select>
              <button
                aria-busy={isCreatingModule}
                className="gradient-button"
                disabled={isCreatingModule || !createForm.title || !createForm.topic || !createForm.summary}
                type="submit"
              >
                <Plus size={15} /> {isCreatingModule ? "Creating..." : "Create draft module"}
              </button>
            </form>
          )}

          <div className="modstore-library-grid">
            {tenantModules.length === 0 ? (
              <div className="empty-state compact">
                <Library size={24} />
                <strong>No modules in your library</strong>
                <span>Extract modules from the CyberModStore above, or create your own using the "New module" button.</span>
              </div>
            ) : (
              tenantModules.slice(0, 8).map((module) => (
                <button
                  key={module.id}
                  type="button"
                  onClick={() => setSelectedModuleId(module.id)}
                  className={selectedModule?.id === module.id ? "is-selected" : ""}
                >
                  <strong>{module.title}</strong>
                  <span>{module.topic} / {formatLabel(module.status)}</span>
                </button>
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

        <QuizAuthoringPanel
          module={selectedModule}
          onSaved={setNotice}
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
                  setNotice("");
                  setIsTailoringDrafting(true);

                  try {
                    const result = await createAiTailoringDraft(token, selectedModule.id, {
                      prompt: tailoringPrompt,
                      tenantRequirements: tailoringPrompt
                    });
                    await refresh();
                    setNotice(`AI tailoring draft created for ${result.draft.module?.title ?? "module"}.`);
                  } catch (error) {
                    setNotice(error instanceof Error ? error.message : "Unable to create tailoring draft right now.");
                  } finally {
                    setIsTailoringDrafting(false);
                  }
                }}
              >
                <textarea
                  aria-label="Tailoring draft prompt"
                  value={tailoringPrompt}
                  onChange={(event) => setTailoringPrompt(event.target.value)}
                />
                <button aria-busy={isTailoringDrafting} className="gradient-button" disabled={isTailoringDrafting} type="submit">
                  {isTailoringDrafting ? "Creating Draft..." : "Create Tailoring Draft"}
                </button>
              </form>
              <form
                className="form-stack"
                onSubmit={async (event) => {
                  event.preventDefault();
                  setNotice("");
                  setIsQuizDrafting(true);
                  try {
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
                  } catch (error) {
                    setNotice(error instanceof Error ? error.message : "Unable to create quiz draft right now.");
                  } finally {
                    setIsQuizDrafting(false);
                  }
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
                <button aria-busy={isQuizDrafting} className="secondary-button" disabled={isQuizDrafting} type="submit">
                  {isQuizDrafting ? "Creating Draft..." : "Create Quiz Draft"}
                </button>
              </form>
              <form
                className="form-stack"
                onSubmit={async (event) => {
                  event.preventDefault();
                  setNotice("");
                  setIsSimulationDrafting(true);
                  try {
                    const result = await createAiSimulationDraft(token, selectedModule.id, {
                      prompt: simulationPrompt,
                      scenarioType: simulationScenarioType,
                      difficulty: simulationDifficulty
                    });
                    await refresh();
                    setNotice(`Simulation draft created for ${result.draft.module?.title ?? "module"}. Review it before learners see it.`);
                  } catch (error) {
                    setNotice(error instanceof Error ? error.message : "Unable to create simulation draft right now.");
                  } finally {
                    setIsSimulationDrafting(false);
                  }
                }}
              >
                <textarea
                  aria-label="Simulation draft prompt"
                  value={simulationPrompt}
                  onChange={(event) => setSimulationPrompt(event.target.value)}
                />
                <div className="form-grid two-column">
                  <input
                    aria-label="Simulation scenario type"
                    value={simulationScenarioType}
                    onChange={(event) => setSimulationScenarioType(event.target.value)}
                  />
                  <select
                    aria-label="Simulation difficulty"
                    value={simulationDifficulty}
                    onChange={(event) => setSimulationDifficulty(event.target.value)}
                  >
                    <option value="FOUNDATIONAL">Foundational</option>
                    <option value="INTERMEDIATE">Intermediate</option>
                    <option value="ADVANCED">Advanced</option>
                    <option value="HARD">Hard</option>
                  </select>
                </div>
                <button aria-busy={isSimulationDrafting} className="secondary-button" disabled={isSimulationDrafting} type="submit">
                  {isSimulationDrafting ? "Creating Draft..." : "Create Simulation Draft"}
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
                  {draft.status === "REVIEW" ? (
                    <div className="draft-review-actions">
                      <button
                        aria-busy={reviewingDraftId === draft.id}
                        className="secondary-action is-complete"
                        disabled={reviewingDraftId !== null}
                        type="button"
                        onClick={() => reviewDraft(draft.id, "APPROVED")}
                      >
                        <CheckCircle2 size={16} />
                        Approve
                      </button>
                      <button
                        aria-busy={reviewingDraftId === draft.id}
                        className="secondary-action"
                        disabled={reviewingDraftId !== null}
                        type="button"
                        onClick={() => reviewDraft(draft.id, "REJECTED")}
                      >
                        Reject
                      </button>
                    </div>
                  ) : null}
                </div>
              ))
            )}
          </div>
        </article>
      </section>

      <SimulationTemplatesPanel token={token} onNotice={setNotice} />
    </>
  );
}

function SimulationTemplatesPanel({
  token,
  onNotice
}: {
  token: string;
  onNotice: (message: string) => void;
}) {
  const [templates, setTemplates] = useState<SimulationTemplateRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const blankForm = {
    title: "",
    topic: "",
    difficulty: "FOUNDATIONAL",
    scenario: "",
    reason: "",
    riskTags: "",
    status: "DRAFT"
  };
  const [form, setForm] = useState(blankForm);

  async function loadTemplates() {
    setIsLoading(true);
    try {
      const result = await getAdminSimulationTemplates(token);
      setTemplates(result.templates);
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Unable to load simulation templates.");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    loadTemplates();
  }, [token]);

  function startEdit(template: SimulationTemplateRecord) {
    setEditingId(template.id);
    setForm({
      title: template.title,
      topic: template.topic,
      difficulty: template.difficulty,
      scenario: template.scenario,
      reason: template.reason,
      riskTags: template.riskTags.join(", "),
      status: template.status
    });
    setShowCreateForm(false);
  }

  function startCreate() {
    setForm(blankForm);
    setEditingId(null);
    setShowCreateForm(true);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setIsSaving(true);
    try {
      if (editingId) {
        await updateAdminSimulationTemplate(token, editingId, form);
        onNotice("Simulation template updated.");
      } else {
        await createAdminSimulationTemplate(token, form);
        onNotice("Simulation template created.");
      }
      setShowCreateForm(false);
      setEditingId(null);
      setForm(blankForm);
      await loadTemplates();
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Unable to save simulation template.");
    } finally {
      setIsSaving(false);
    }
  }

  const ownTemplates = templates.filter((t) => !t.isPlatform);
  const platformTemplates = templates.filter((t) => t.isPlatform);

  return (
    <section className="content-grid stack-section">
      <article className="glass-panel wide-panel">
        <div className="panel-heading">
          <div>
            <span className="kicker">Simulation Lab</span>
            <h2>Scenario templates</h2>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <button
              className="secondary-action"
              type="button"
              onClick={startCreate}
            >
              <Plus size={15} /> New template
            </button>
            <Target size={22} />
          </div>
        </div>

        {(showCreateForm || editingId) && (
          <form className="form-stack" style={{ marginBottom: 24 }} onSubmit={handleSubmit}>
            <h3 style={{ margin: "0 0 8px", fontSize: "0.9rem" }}>
              {editingId ? "Edit template" : "Create template"}
            </h3>
            <input
              placeholder="Title (e.g. CFO Impersonation Wire Transfer)"
              required
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
            />
            <div className="form-grid compact-form-grid">
              <input
                placeholder="Topic (e.g. Phishing)"
                required
                value={form.topic}
                onChange={(event) => setForm({ ...form, topic: event.target.value })}
              />
              <select
                value={form.difficulty}
                onChange={(event) => setForm({ ...form, difficulty: event.target.value })}
              >
                <option value="FOUNDATIONAL">Foundational</option>
                <option value="INTERMEDIATE">Intermediate</option>
                <option value="ADVANCED">Advanced</option>
              </select>
              <select
                value={form.status}
                onChange={(event) => setForm({ ...form, status: event.target.value })}
              >
                <option value="DRAFT">Draft</option>
                <option value="PUBLISHED">Published</option>
              </select>
              <input
                placeholder="Risk tags (comma separated)"
                value={form.riskTags}
                onChange={(event) => setForm({ ...form, riskTags: event.target.value })}
              />
            </div>
            <textarea
              placeholder="Scenario — describe the social engineering scenario learners will see"
              required
              rows={4}
              value={form.scenario}
              onChange={(event) => setForm({ ...form, scenario: event.target.value })}
            />
            <textarea
              placeholder="Reason — explain why this simulation matters for awareness training"
              required
              rows={2}
              value={form.reason}
              onChange={(event) => setForm({ ...form, reason: event.target.value })}
            />
            <div style={{ display: "flex", gap: 8 }}>
              <button
                aria-busy={isSaving}
                className="gradient-button"
                disabled={isSaving || !form.title || !form.scenario || !form.reason}
                type="submit"
              >
                {isSaving ? "Saving..." : editingId ? "Save changes" : "Create template"}
              </button>
              <button
                className="secondary-action"
                type="button"
                onClick={() => { setShowCreateForm(false); setEditingId(null); }}
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {isLoading ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <span className="skeleton skeleton-line full" />
            <span className="skeleton skeleton-line medium" />
            <span className="skeleton skeleton-line full" />
          </div>
        ) : ownTemplates.length === 0 && !showCreateForm ? (
          <div className="empty-state compact">
            <Target size={24} />
            <strong>No institution simulation templates</strong>
            <span>Create your first custom scenario or approve an AI draft from the section above to publish it to learners.</span>
          </div>
        ) : (
          <div className="module-list">
            {ownTemplates.map((template) => (
              <div className="content-module-row" key={template.id}>
                <div className="content-module-meta">
                  <strong>{template.title}</strong>
                  <span>{template.topic} · {template.difficulty} · {template.status}</span>
                </div>
                <button
                  className="secondary-action"
                  type="button"
                  onClick={() => startEdit(template)}
                >
                  <Pencil size={14} /> Edit
                </button>
              </div>
            ))}
          </div>
        )}

        {platformTemplates.length > 0 && (
          <>
            <p className="kicker" style={{ marginTop: 20, marginBottom: 8 }}>Platform scenarios (read-only)</p>
            <div className="module-list">
              {platformTemplates.map((template) => (
                <div className="content-module-row" key={template.id}>
                  <div className="content-module-meta">
                    <strong>{template.title}</strong>
                    <span>{template.topic} · {template.difficulty}</span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </article>
    </section>
  );
}

function ModulePreview({
  module,
  isExtracting,
  isAssigning,
  onExtract,
  onAssign
}: {
  module: CyberModStoreModule | null;
  isExtracting: boolean;
  isAssigning: boolean;
  onExtract: (moduleId: string) => Promise<PlatformContentModule | null>;
  onAssign: (module: CyberModStoreModule) => Promise<void>;
}) {
  if (!module) {
    return (
      <div className="empty-state compact">
        <Store size={24} />
        <strong>No content selected</strong>
        <span>Select a module to preview its audience fit and evidence value.</span>
      </div>
    );
  }

  const source = getModuleSourceLabel(module);
  const sourceUrl = getModuleSourceUrl(module);

  return (
    <div className="modstore-preview">
      <ModuleArtwork module={module} size="preview" />
      <div>
        <span className="kicker">Module Preview</span>
        <h2>{module.title}</h2>
        <p>{module.summary}</p>
      </div>
      <div className="modstore-preview-metrics">
        <div>
          <Clock3 size={16} />
          <strong>{module.estimatedMinutes ?? 10} min</strong>
          <span>Duration</span>
        </div>
        <div>
          <Target size={16} />
          <strong>{formatLabel(module.difficulty)}</strong>
          <span>Difficulty</span>
        </div>
        <div>
          <ShieldCheck size={16} />
          <strong>
            {sourceUrl ? (
              <a className="modstore-source-link" href={sourceUrl} rel="noreferrer" target="_blank">
                {source}
              </a>
            ) : (
              source
            )}
          </strong>
          <span>Source</span>
        </div>
      </div>
      <div className="modstore-tag-cloud">
        {module.riskTags.filter(isDisplayRiskTag).slice(0, 6).map((tag) => (
          <span key={tag}>{formatLabel(tag)}</span>
        ))}
      </div>
      <div className="modstore-audience-list">
        <strong>Audience fit</strong>
        <span>{module.targetCategories.map(formatAudience).join(", ") || "All users"}</span>
      </div>
      <div className="modstore-preview-actions">
        <button
          className={module.isExtracted ? "secondary-action is-complete" : "secondary-action"}
          aria-busy={isExtracting}
          disabled={module.isExtracted || isExtracting}
          onClick={() => void onExtract(module.id)}
          type="button"
        >
          {module.isExtracted ? <CheckCircle2 size={16} /> : <Download size={16} />}
          {isExtracting ? "Extracting..." : module.isExtracted ? "In Library" : "Extract"}
        </button>
        <button
          aria-busy={isAssigning}
          className="gradient-button"
          disabled={isAssigning}
          onClick={() => void onAssign(module)}
          type="button"
        >
          <Rocket size={16} />
          {isAssigning ? "Preparing..." : module.isExtracted ? "Assign Campaign" : "Extract and Assign"}
        </button>
      </div>
    </div>
  );
}

function StoreModuleCard({
  module,
  isSelected,
  isExtracting,
  isAssigning,
  onPreview,
  onExtract,
  onAssign
}: {
  module: CyberModStoreModule;
  isSelected: boolean;
  isExtracting: boolean;
  isAssigning: boolean;
  onPreview: (moduleId: string) => void;
  onExtract: (moduleId: string) => Promise<PlatformContentModule | null>;
  onAssign: (module: CyberModStoreModule) => Promise<void>;
}) {
  return (
    <article className={isSelected ? "modstore-card is-selected" : "modstore-card"}>
      <button className="modstore-card-preview" type="button" onClick={() => onPreview(module.id)}>
        <ModuleArtwork module={module} size="card" />
      </button>
      <div className="modstore-card-body">
        <div className="modstore-card-title">
          <span>{formatLabel(module.contentType)}</span>
          {module.isExtracted ? <strong>Extracted</strong> : null}
        </div>
        <h3>{module.title}</h3>
        <p>{module.summary}</p>
        <div className="modstore-card-meta">
          <span>{module.topic}</span>
          <span>{formatLabel(module.difficulty)}</span>
          <span>{module.estimatedMinutes ?? 10} min</span>
        </div>
      </div>
      <div className="modstore-card-actions">
        <button type="button" onClick={() => onPreview(module.id)}>
          <Eye size={15} />
          Preview
        </button>
        <button
          disabled={module.isExtracted || isExtracting}
          type="button"
          onClick={() => void onExtract(module.id)}
        >
          {module.isExtracted ? <CheckCircle2 size={15} /> : <Download size={15} />}
          {isExtracting ? "Extracting" : module.isExtracted ? "Library" : "Extract"}
        </button>
        <button disabled={isAssigning} type="button" onClick={() => void onAssign(module)}>
          <Rocket size={15} />
          {isAssigning ? "Preparing" : "Assign"}
        </button>
      </div>
    </article>
  );
}

type QuizQuestionForm = {
  topic: string;
  riskTag: string;
  prompt: string;
  options: Array<{
    id: string;
    text: string;
  }>;
  correctOptionId: string;
  explanation: string;
};

function QuizAuthoringPanel({
  module,
  token,
  onSaved
}: {
  module?: PlatformContentModule;
  token: string;
  onSaved: (message: string) => void;
}) {
  const [questions, setQuestions] = useState<QuizQuestionForm[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!module) {
      setQuestions([]);
      return;
    }

    let isMounted = true;
    setIsLoading(true);

    getModuleQuizQuestions(token, module.id)
      .then((response) => {
        if (!isMounted) return;
        setQuestions(
          response.questions.length > 0
            ? response.questions.map(questionToForm)
            : createStarterQuizQuestions(module)
        );
      })
      .catch((error: Error) => {
        if (!isMounted) return;
        setQuestions(createStarterQuizQuestions(module));
        onSaved(error.message);
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [module?.id, token]);

  function updateQuestion(index: number, patch: Partial<QuizQuestionForm>) {
    setQuestions((current) =>
      current.map((question, questionIndex) =>
        questionIndex === index ? { ...question, ...patch } : question
      )
    );
  }

  function updateOption(questionIndex: number, optionIndex: number, text: string) {
    setQuestions((current) =>
      current.map((question, currentQuestionIndex) =>
        currentQuestionIndex === questionIndex
          ? {
              ...question,
              options: question.options.map((option, currentOptionIndex) =>
                currentOptionIndex === optionIndex ? { ...option, text } : option
              )
            }
          : question
      )
    );
  }

  function addQuestion() {
    if (!module) return;
    setQuestions((current) => [...current, createBlankQuizQuestion(module, current.length + 1)]);
  }

  function removeQuestion(index: number) {
    setQuestions((current) => current.filter((_question, questionIndex) => questionIndex !== index));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!module) return;

    setIsSaving(true);

    try {
      const result = await saveModuleQuizQuestions(token, module.id, {
        questions: questions.map((question) => ({
          ...question,
          topic: question.topic.trim(),
          riskTag: question.riskTag.trim(),
          prompt: question.prompt.trim(),
          explanation: question.explanation.trim(),
          options: question.options.map((option) => ({
            id: option.id,
            text: option.text.trim()
          }))
        }))
      });
      setQuestions(result.questions.map(questionToForm));
      onSaved(`Manual quiz saved with ${result.questions.length} reviewed question(s).`);
    } catch (error) {
      onSaved(error instanceof Error ? error.message : "Unable to save quiz questions right now.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <article className="glass-panel wide-panel quiz-author-panel">
      <div className="panel-heading">
        <div>
          <span className="kicker">Manual Quiz Authoring</span>
          <h2>Create and edit reviewed questions</h2>
        </div>
        <Target size={22} />
      </div>

      {!module ? (
        <p className="panel-copy">Extract a module first, then author the exact quiz learners will receive.</p>
      ) : (
        <form className="form-stack" onSubmit={submit}>
          <div className="quiz-author-summary">
            <div>
              <strong>{module.title}</strong>
              <span>{module.topic} / {formatLabel(module.difficulty)}</span>
            </div>
            <button disabled={isLoading || isSaving || questions.length >= 20} onClick={addQuestion} type="button">
              <Plus size={16} />
              Add question
            </button>
          </div>

          {questions.map((question, index) => (
            <div className="quiz-question-editor" key={`${module.id}-${index}`}>
              <div className="quiz-question-editor-head">
                <strong>Question {index + 1}</strong>
                <button
                  aria-label={`Remove question ${index + 1}`}
                  disabled={questions.length <= 3 || isSaving}
                  onClick={() => removeQuestion(index)}
                  type="button"
                >
                  <Trash2 size={15} />
                </button>
              </div>
              <div className="form-grid two-column">
                <input
                  aria-label={`Question ${index + 1} topic`}
                  value={question.topic}
                  onChange={(event) => updateQuestion(index, { topic: event.target.value })}
                />
                <input
                  aria-label={`Question ${index + 1} risk tag`}
                  value={question.riskTag}
                  onChange={(event) => updateQuestion(index, { riskTag: event.target.value })}
                />
              </div>
              <textarea
                aria-label={`Question ${index + 1} prompt`}
                value={question.prompt}
                onChange={(event) => updateQuestion(index, { prompt: event.target.value })}
              />
              <div className="quiz-options-grid">
                {question.options.map((option, optionIndex) => (
                  <label key={option.id}>
                    <input
                      checked={question.correctOptionId === option.id}
                      name={`correct-${index}`}
                      onChange={() => updateQuestion(index, { correctOptionId: option.id })}
                      type="radio"
                    />
                    <span>{option.id.toUpperCase()}</span>
                    <input
                      aria-label={`Question ${index + 1} option ${option.id}`}
                      value={option.text}
                      onChange={(event) => updateOption(index, optionIndex, event.target.value)}
                    />
                  </label>
                ))}
              </div>
              <textarea
                aria-label={`Question ${index + 1} explanation`}
                value={question.explanation}
                onChange={(event) => updateQuestion(index, { explanation: event.target.value })}
              />
            </div>
          ))}

          <button aria-busy={isSaving} className="gradient-button" disabled={isLoading || isSaving} type="submit">
            {isSaving ? "Saving Quiz..." : "Save Reviewed Quiz"}
          </button>
        </form>
      )}
    </article>
  );
}

function questionToForm(question: ContentQuizQuestion): QuizQuestionForm {
  return {
    topic: question.topic,
    riskTag: question.riskTag,
    prompt: question.prompt,
    options: question.options.length ? question.options : defaultQuizOptions(),
    correctOptionId: question.correctOptionId,
    explanation: question.explanation
  };
}

function createStarterQuizQuestions(module: PlatformContentModule): QuizQuestionForm[] {
  return [
    {
      topic: module.topic,
      riskTag: module.riskTags.find(isDisplayRiskTag) ?? module.topic,
      prompt: `Which action best matches the behavior taught in "${module.title}"?`,
      options: [
        { id: "a", text: "Use the approved process, verify unusual requests, and report anything suspicious." },
        { id: "b", text: "Act quickly whenever a message sounds urgent." },
        { id: "c", text: "Share access with a colleague so the work can continue faster." },
        { id: "d", text: "Ignore the issue unless money has already been lost." }
      ],
      correctOptionId: "a",
      explanation: "Awareness training should turn into safe behavior: verify, use approved channels, and report early."
    },
    {
      topic: module.topic,
      riskTag: "Verification",
      prompt: "A request looks familiar but asks for sensitive information in an unusual way. What should the learner do first?",
      options: [
        { id: "a", text: "Reply with the information because the request looks familiar." },
        { id: "b", text: "Verify through a trusted channel before sharing anything." },
        { id: "c", text: "Forward the request to other employees for opinions." },
        { id: "d", text: "Save the message locally and take no action." }
      ],
      correctOptionId: "b",
      explanation: "A separate trusted channel reduces social engineering risk and creates a safer audit trail."
    },
    {
      topic: module.topic,
      riskTag: "Reporting",
      prompt: "Why should users report suspicious activity even when they are not completely sure?",
      options: [
        { id: "a", text: "Early reports help security teams see patterns and reduce harm." },
        { id: "b", text: "Reports replace the need for future training." },
        { id: "c", text: "Only confirmed incidents should ever be reported." },
        { id: "d", text: "Reporting proves the user caused the incident." }
      ],
      correctOptionId: "a",
      explanation: "Uncertain reports are useful signals. They help an organization respond before a threat spreads."
    }
  ];
}

function createBlankQuizQuestion(module: PlatformContentModule, index: number): QuizQuestionForm {
  return {
    topic: module.topic,
    riskTag: module.riskTags.find(isDisplayRiskTag) ?? module.topic,
    prompt: `Write scenario question ${index} for ${module.topic}.`,
    options: defaultQuizOptions(),
    correctOptionId: "a",
    explanation: "Explain the safe behavior in plain language so the learner understands the decision."
  };
}

function defaultQuizOptions() {
  return [
    { id: "a", text: "Safe option" },
    { id: "b", text: "Risky option" },
    { id: "c", text: "Incomplete option" },
    { id: "d", text: "Unsafe option" }
  ];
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
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setForm(moduleToForm(module));
  }, [module?.id]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!module) return;
    setIsSaving(true);

    try {
      await updateTenantContentModule(token, module.id, {
        ...form,
        riskTags: form.riskTags
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean),
        estimatedMinutes: Number(form.estimatedMinutes)
      });

      onSaved("Workspace module tailored and saved.");
    } catch (error) {
      onSaved(error instanceof Error ? error.message : "Unable to save this workspace module right now.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <article className="glass-panel wide-panel">
      <div className="panel-heading">
        <div>
          <span className="kicker">Workspace Tailoring</span>
          <h2>Edit extracted draft</h2>
        </div>
        <Pencil size={22} />
      </div>

      {modules.length === 0 || !module ? (
        <div className="empty-state compact">
          <Pencil size={24} />
          <strong>No modules to edit</strong>
          <span>Extract a module from the CyberModStore or create a new one in the Workspace Library panel above.</span>
        </div>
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
          <button aria-busy={isSaving} className="gradient-button" disabled={isSaving} type="submit">
            {isSaving ? "Saving Module..." : "Save Workspace Module"}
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

function formatAudience(value: string) {
  return audienceLabels[value] ?? formatLabel(value);
}

function formatLabel(value: string) {
  return value
    .replace(/^source:/, "")
    .replace(/^role:/, "")
    .split(/[_-]/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}
