import { type FormEvent, useEffect, useMemo, useState } from "react";
import {
  Bell,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Eye,
  FileText,
  GraduationCap,
  MailOpen,
  MailWarning,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  UsersRound
} from "lucide-react";
import {
  type Campaign,
  type CampaignAudienceUser,
  type Department,
  type PlatformContentModule,
  type SimulationCampaignAttempt,
  type SimulationPush,
  type SimulationTemplateRecord,
  createCampaign,
  createSimulationCampaign,
  generateCampaignReport,
  getCampaignWorkspace,
  listSimulationPushes
} from "../../lib/api";
import { formatCategory, formatRole } from "../routeUtils";
import { MetricCard } from "../shared/MetricCard";
import { TopicCoveragePanel } from "../../components/TopicCoveragePanel";
import { PageHeader } from "../shared/PageHeader";

const roleOptions = ["", "LEARNER", "DEPARTMENT_MANAGER", "CONTENT_AUTHOR", "AUDITOR", "TENANT_ADMIN"];
const campaignSelectedModuleKey = "cyberaw3h-campaign-selected-module";
const categoryOptions = [
  "",
  "STUDENT",
  "LECTURER",
  "ADMIN_STAFF",
  "IT_STAFF",
  "MANAGEMENT",
  "EXECUTIVE",
  "EXTERNAL_AUDITOR"
];

export function CampaignsPage({
  token,
  onNavigate
}: {
  token: string;
  onNavigate: (path: string) => void;
}) {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [contentModules, setContentModules] = useState<PlatformContentModule[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [audienceUsers, setAudienceUsers] = useState<CampaignAudienceUser[]>([]);
  const [simulationTemplates, setSimulationTemplates] = useState<SimulationTemplateRecord[]>([]);
  const [simulationAttempts, setSimulationAttempts] = useState<SimulationCampaignAttempt[]>([]);
  const [simPushes, setSimPushes] = useState<SimulationPush[]>([]);
  const [expandedPush, setExpandedPush] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAssigningSimulation, setIsAssigningSimulation] = useState(false);
  const [form, setForm] = useState({
    name: "",
    description: "",
    contentModuleId: "",
    status: "ACTIVE",
    dueDate: "",
    audienceDepartmentId: "",
    audienceRole: "LEARNER",
    audienceCategory: ""
  });
  const [simulationForm, setSimulationForm] = useState({
    name: "",
    templateIds: [] as string[],
    dueDate: "",
    spreadDays: 0,
    audienceDepartmentId: "",
    audienceRole: "LEARNER",
    audienceCategory: ""
  });

  const totalAssignments = useMemo(
    () => campaigns.reduce((total, campaign) => total + campaign.assignments.length, 0),
    [campaigns]
  );
  const matchingAudience = useMemo(
    () =>
      audienceUsers.filter((user) => {
        const departmentMatch =
          !form.audienceDepartmentId || user.departmentId === form.audienceDepartmentId;
        const roleMatch = !form.audienceRole || user.roles.includes(form.audienceRole);
        const categoryMatch =
          !form.audienceCategory || user.institutionCategory === form.audienceCategory;

        return departmentMatch && roleMatch && categoryMatch;
      }),
    [audienceUsers, form.audienceCategory, form.audienceDepartmentId, form.audienceRole]
  );
  const selectedDepartment = departments.find((department) => department.id === form.audienceDepartmentId);
  const selectedContentModule = contentModules.find((module) => module.id === form.contentModuleId);
  const selectedSimulationDepartment = departments.find(
    (department) => department.id === simulationForm.audienceDepartmentId
  );
  const matchingSimulationAudience = useMemo(
    () =>
      audienceUsers.filter((user) => {
        const departmentMatch =
          !simulationForm.audienceDepartmentId || user.departmentId === simulationForm.audienceDepartmentId;
        const roleMatch = !simulationForm.audienceRole || user.roles.includes(simulationForm.audienceRole);
        const categoryMatch =
          !simulationForm.audienceCategory || user.institutionCategory === simulationForm.audienceCategory;

        return departmentMatch && roleMatch && categoryMatch;
      }),
    [
      audienceUsers,
      simulationForm.audienceCategory,
      simulationForm.audienceDepartmentId,
      simulationForm.audienceRole
    ]
  );
  const openSimulationAttempts = simulationAttempts.filter((attempt) => attempt.status !== "COMPLETED").length;
  const completedSimulationAttempts = simulationAttempts.filter((attempt) => attempt.status === "COMPLETED").length;

  async function refresh() {
    setIsLoading(true);
    const [workspace, pushesResponse] = await Promise.all([
      getCampaignWorkspace(token),
      listSimulationPushes(token).catch(() => ({ pushes: [] as SimulationPush[] }))
    ]);
    setCampaigns(workspace.campaigns);
    setContentModules(workspace.contentModules);
    setDepartments(workspace.departments);
    setAudienceUsers(workspace.audienceUsers);
    setSimulationTemplates(workspace.simulationTemplates);
    setSimulationAttempts(workspace.simulationAttempts);
    setSimPushes(pushesResponse.pushes);

    const queuedModuleId = window.sessionStorage.getItem(campaignSelectedModuleKey);
    const queuedModule = queuedModuleId
      ? workspace.contentModules.find((module) => module.id === queuedModuleId)
      : null;

    if (queuedModule) {
      window.sessionStorage.removeItem(campaignSelectedModuleKey);
      setForm((current) => ({
        ...current,
        name: `${queuedModule.topic} Awareness Campaign`,
        description: `Assign "${queuedModule.title}" to the selected audience and track completion evidence.`,
        contentModuleId: queuedModule.id
      }));
      setNotice(`Campaign Builder is ready with "${queuedModule.title}" selected from CyberModStore.`);
    } else if (!form.contentModuleId && workspace.contentModules.length > 0) {
      setForm((current) => ({ ...current, contentModuleId: workspace.contentModules[0].id }));
    }

    if (simulationForm.templateIds.length === 0 && workspace.simulationTemplates.length > 0) {
      setSimulationForm((current) => ({ ...current, templateIds: [workspace.simulationTemplates[0].id] }));
    }

    setIsLoading(false);
  }

  useEffect(() => {
    refresh().catch((error: Error) => { setNotice(error.message); setIsLoading(false); });
  }, [token]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setNotice("");
    setIsSubmitting(true);

    try {
      const result = await createCampaign(token, {
        ...form,
        dueDate: form.dueDate ? new Date(form.dueDate).toISOString() : "",
        startDate: new Date().toISOString()
      });

      await refresh();
      setNotice(
        `Campaign created and assigned to ${result.assignedUsers} user(s). ${result.notificationCount} reminder(s) queued.`
      );
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to create campaign right now.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function assignSimulation(event: FormEvent) {
    event.preventDefault();
    setNotice("");
    setIsAssigningSimulation(true);

    try {
      const result = await createSimulationCampaign(token, {
        ...simulationForm,
        dueDate: simulationForm.dueDate ? new Date(simulationForm.dueDate).toISOString() : "",
        spreadDays: simulationForm.spreadDays
      });

      await refresh();
      setNotice(
        `Simulation assigned to ${result.assignedUsers} user(s). ${result.notificationCount} reminder(s) queued.`
      );
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to assign simulation right now.");
    } finally {
      setIsAssigningSimulation(false);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Campaign Assignment"
        title="Assign workspace content to people"
        description="Campaigns connect tailored CyberModStore content to departments, roles, and member categories."
      />

      <section className="metric-grid">
        <MetricCard label="Campaigns" value={campaigns.length.toString()} icon={GraduationCap} tone="cyan" />
        <MetricCard label="Training Assignments" value={totalAssignments.toString()} icon={UsersRound} tone="green" />
        <MetricCard label="Sim Scenarios" value={simulationTemplates.length.toString()} icon={MailWarning} tone="violet" />
        <MetricCard label="Open Simulations" value={openSimulationAttempts.toString()} icon={CalendarClock} tone="blue" />
      </section>

      {notice ? <div className="notice">{notice}</div> : null}

      <TopicCoveragePanel refreshKey={campaigns.length} token={token} />

      <section className="content-grid">
        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Create Campaign</span>
              <h2>Assignment rules</h2>
            </div>
            <Send size={22} />
          </div>

          {contentModules.length === 0 ? (
            <div className="empty-state compact">
              <GraduationCap size={24} />
              <strong>No content modules available</strong>
              <span>Extract and tailor content from the CyberModStore first. Campaigns need institution-owned modules.</span>
              <button className="gradient-button" type="button" onClick={() => onNavigate("/admin/cybermodstore")}>
                Go to CyberModStore
              </button>
            </div>
          ) : (
            <form className="form-stack" onSubmit={submit}>
              <input
                placeholder="e.g. Phishing Awareness Sprint"
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
              />
              <textarea
                placeholder="Describe the goal of this campaign and which users it targets."
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
              />
              <select
                value={form.contentModuleId}
                onChange={(event) => setForm({ ...form, contentModuleId: event.target.value })}
              >
                {contentModules.map((module) => (
                  <option key={module.id} value={module.id}>
                    {module.contentType === "QUIZ" ? "📋 " : ""}{module.title} ({module.contentType === "QUIZ" ? "Knowledge Check" : module.status})
                  </option>
                ))}
              </select>
              {selectedContentModule ? (
                <div className={`campaign-selected-module${selectedContentModule.contentType === "QUIZ" ? " is-quiz" : ""}`}>
                  <div className="campaign-selected-module-badges">
                    <span>{selectedContentModule.contentType === "QUIZ" ? "Knowledge Check" : selectedContentModule.contentType.replace(/_/g, " ")}</span>
                    {selectedContentModule.contentType === "QUIZ" ? (
                      <span className="quiz-campaign-tip">Scores feed directly into each user's risk profile</span>
                    ) : null}
                  </div>
                  <strong>{selectedContentModule.title}</strong>
                  <p>
                    {selectedContentModule.topic} / {selectedContentModule.difficulty} /{" "}
                    {selectedContentModule.estimatedMinutes ?? 10} min
                  </p>
                </div>
              ) : null}
              <div className="form-grid compact-form-grid">
                <select
                  value={form.audienceDepartmentId}
                  onChange={(event) => setForm({ ...form, audienceDepartmentId: event.target.value })}
                >
                  <option value="">All departments</option>
                  {departments.map((department) => (
                    <option key={department.id} value={department.id}>
                      {department.name}
                    </option>
                  ))}
                </select>
                <select
                  value={form.audienceRole}
                  onChange={(event) => setForm({ ...form, audienceRole: event.target.value })}
                >
                  {roleOptions.map((role) => (
                    <option key={role || "ALL"} value={role}>
                      {role ? formatRole(role) : "All roles"}
                    </option>
                  ))}
                </select>
                <select
                  value={form.audienceCategory}
                  onChange={(event) => setForm({ ...form, audienceCategory: event.target.value })}
                >
                  {categoryOptions.map((category) => (
                    <option key={category || "ALL"} value={category}>
                      {category ? formatCategory(category) : "All categories"}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={form.dueDate}
                  onChange={(event) => setForm({ ...form, dueDate: event.target.value })}
                />
              </div>
              <div className="audience-preview">
                <div>
                  <span>Recipient preview</span>
                  <strong>{matchingAudience.length} active user(s)</strong>
                </div>
                <p>
                  {selectedDepartment?.name ?? "All departments"} /{" "}
                  {form.audienceRole ? formatRole(form.audienceRole) : "All roles"} /{" "}
                  {form.audienceCategory ? formatCategory(form.audienceCategory) : "All categories"}
                </p>
                <div className="audience-chip-list">
                  {matchingAudience.slice(0, 6).map((user) => (
                    <span key={user.id}>{user.displayName}</span>
                  ))}
                  {matchingAudience.length > 6 ? <span>+{matchingAudience.length - 6} more</span> : null}
                  {matchingAudience.length === 0 ? <span>No users match these rules</span> : null}
                </div>
              </div>
              <button
                aria-busy={isSubmitting}
                className="gradient-button"
                disabled={isSubmitting || matchingAudience.length === 0 || !form.contentModuleId || !form.name.trim()}
                type="submit"
              >
                {isSubmitting ? "Pushing Content..." : "Push Content to Selected Users"}
              </button>
            </form>
          )}
        </article>

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Simulation Campaign Builder</span>
              <h2>Assign behavior checks</h2>
            </div>
            <Target size={22} />
          </div>

          {simulationTemplates.length === 0 ? (
            <div className="empty-state compact">
              <MailWarning size={24} />
              <strong>No simulation scenarios ready</strong>
              <span>Approve simulation drafts in the content library before assigning behavior checks.</span>
            </div>
          ) : (
            <form className="form-stack" onSubmit={assignSimulation}>
              <input
                placeholder="Run name, e.g. Finance Phishing Check Q3"
                value={simulationForm.name}
                onChange={(event) => setSimulationForm({ ...simulationForm, name: event.target.value })}
              />

              <div className="sim-template-picker">
                <p className="sim-template-picker-label">
                  Select 1–5 scenarios for this run
                  {simulationForm.templateIds.length > 0 && (
                    <span className="sim-template-count">{simulationForm.templateIds.length} selected</span>
                  )}
                </p>
                <div className="sim-template-checklist">
                  {simulationTemplates.map((template) => {
                    const checked = simulationForm.templateIds.includes(template.id);
                    return (
                      <label
                        key={template.id}
                        className={`sim-template-check-row ${checked ? "is-checked" : ""}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const ids = simulationForm.templateIds.includes(template.id)
                              ? simulationForm.templateIds.filter((id) => id !== template.id)
                              : simulationForm.templateIds.length < 5
                                ? [...simulationForm.templateIds, template.id]
                                : simulationForm.templateIds;
                            setSimulationForm({ ...simulationForm, templateIds: ids });
                          }}
                        />
                        <span className="sim-template-check-label">
                          <strong>{template.title}</strong>
                          <span>{template.topic} · {template.difficulty}</span>
                        </span>
                        {checked && (
                          <span className="sim-template-stage-num">
                            Stage {simulationForm.templateIds.indexOf(template.id) + 1}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="form-grid compact-form-grid">
                <select
                  value={simulationForm.audienceDepartmentId}
                  onChange={(event) =>
                    setSimulationForm({ ...simulationForm, audienceDepartmentId: event.target.value })
                  }
                >
                  <option value="">All departments</option>
                  {departments.map((department) => (
                    <option key={department.id} value={department.id}>
                      {department.name}
                    </option>
                  ))}
                </select>
                <select
                  value={simulationForm.audienceRole}
                  onChange={(event) => setSimulationForm({ ...simulationForm, audienceRole: event.target.value })}
                >
                  {roleOptions.map((role) => (
                    <option key={role || "ALL"} value={role}>
                      {role ? formatRole(role) : "All roles"}
                    </option>
                  ))}
                </select>
                <select
                  value={simulationForm.audienceCategory}
                  onChange={(event) =>
                    setSimulationForm({ ...simulationForm, audienceCategory: event.target.value })
                  }
                >
                  {categoryOptions.map((category) => (
                    <option key={category || "ALL"} value={category}>
                      {category ? formatCategory(category) : "All categories"}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={simulationForm.dueDate}
                  onChange={(event) => setSimulationForm({ ...simulationForm, dueDate: event.target.value })}
                />
              </div>

              <div className="sim-spread-control">
                <label className="sim-spread-label">
                  <CalendarClock size={14} />
                  Spread delivery over{" "}
                  <strong>{simulationForm.spreadDays === 0 ? "all at once" : `${simulationForm.spreadDays} days`}</strong>
                </label>
                <input
                  type="range"
                  min={0}
                  max={30}
                  step={1}
                  value={simulationForm.spreadDays}
                  className="sim-spread-slider"
                  onChange={(event) =>
                    setSimulationForm({ ...simulationForm, spreadDays: Number(event.target.value) })
                  }
                />
                <div className="sim-spread-ticks">
                  <span>Now</span>
                  <span>1 week</span>
                  <span>2 weeks</span>
                  <span>30 days</span>
                </div>
                {simulationForm.spreadDays > 0 && (
                  <p className="sim-spread-hint">
                    Users will receive their simulation at a random time within the next {simulationForm.spreadDays} day{simulationForm.spreadDays > 1 ? "s" : ""} — not all at once.
                  </p>
                )}
              </div>

              <div className="audience-preview">
                <div>
                  <span>Simulation recipient preview</span>
                  <strong>{matchingSimulationAudience.length} active user(s)</strong>
                </div>
                <p>
                  {selectedSimulationDepartment?.name ?? "All departments"} /{" "}
                  {simulationForm.audienceRole ? formatRole(simulationForm.audienceRole) : "All roles"} /{" "}
                  {simulationForm.audienceCategory
                    ? formatCategory(simulationForm.audienceCategory)
                    : "All categories"}
                </p>
              </div>
              <button
                aria-busy={isAssigningSimulation}
                className="gradient-button"
                disabled={
                  isAssigningSimulation ||
                  matchingSimulationAudience.length === 0 ||
                  simulationForm.templateIds.length === 0 ||
                  !simulationForm.name.trim()
                }
                type="submit"
              >
                <Bell size={16} />
                {isAssigningSimulation
                  ? "Assigning Simulation Run..."
                  : `Push ${simulationForm.templateIds.length}-Stage Run to ${matchingSimulationAudience.length} User${matchingSimulationAudience.length !== 1 ? "s" : ""}`}
              </button>
            </form>
          )}
        </article>

        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Campaigns</span>
              <h2>Assignment history</h2>
            </div>
            <GraduationCap size={22} />
          </div>

          <div className="module-list">
            {isLoading ? (
              <div aria-label="Loading campaigns" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <span className="skeleton skeleton-line full" />
                <span className="skeleton skeleton-line medium" />
                <span className="skeleton skeleton-line full" />
              </div>
            ) : campaigns.length === 0 ? (
              <div className="empty-state compact">
                <GraduationCap size={24} />
                <strong>No campaigns yet</strong>
                <span>Create your first campaign above to start assigning training to your team.</span>
              </div>
            ) : (
              campaigns.map((campaign) => (
                <CampaignRow
                  campaign={campaign}
                  departments={departments}
                  key={campaign.id}
                  token={token}
                  onNavigate={onNavigate}
                />
              ))
            )}
          </div>
        </article>
      </section>

      <section className="content-grid stack-section">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Simulation Operations</span>
              <h2>Push history &amp; click analytics</h2>
            </div>
            <ClipboardList size={22} />
          </div>
          <div className="simulation-ops-summary">
            <div><span>Attempts</span><strong>{simulationAttempts.length}</strong></div>
            <div><span>Completed</span><strong>{completedSimulationAttempts}</strong></div>
            <div><span>Open</span><strong>{openSimulationAttempts}</strong></div>
            <div><span>Push campaigns</span><strong>{simPushes.length}</strong></div>
          </div>

          {simPushes.length === 0 ? (
            <div className="empty-state compact">
              <Bell size={22} />
              <strong>No simulation pushes yet</strong>
              <span>Push a bait email to your team using the form. Click-through rates and learner responses will appear here in real time.</span>
            </div>
          ) : (
            <div className="sim-push-list">
              {simPushes.map((push) => (
                <div className="sim-push-card" key={push.pushId}>
                  <button
                    className="sim-push-header"
                    type="button"
                    onClick={() => setExpandedPush(expandedPush === push.pushId ? null : push.pushId)}
                  >
                    <div className="sim-push-header-left">
                      <MailWarning size={16} />
                      <div>
                        <strong>{push.name}</strong>
                        <span>{new Date(push.createdAt).toLocaleDateString()} · {push.userCount} recipient{push.userCount !== 1 ? "s" : ""}</span>
                      </div>
                    </div>
                    <div className="sim-push-header-right">
                      <div className={`sim-click-rate-badge ${push.clickRate > 30 ? "danger" : push.clickRate > 10 ? "warning" : "success"}`}>
                        <span>{push.clickedCount} clicked</span>
                        <strong>{push.clickRate}%</strong>
                      </div>
                      <div className="sim-click-rate-badge success">
                        <span>{push.reportedCount} reported</span>
                        <strong>{push.reportRate}%</strong>
                      </div>
                      <div className="sim-click-rate-badge">
                        <span>{push.ignoredCount} pending</span>
                      </div>
                      {expandedPush === push.pushId ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                    </div>
                  </button>

                  {expandedPush === push.pushId ? (
                    <div className="sim-push-analytics">
                      <div className="sim-push-analytics-header">
                        <span>User</span>
                        <span>Department</span>
                        <span>Response</span>
                        <span>Timestamp</span>
                      </div>
                      {push.users.map((u) => {
                        const status = u.clickedAt ? "clicked" : u.reportedAt ? "reported" : "pending";
                        const actionAt = u.clickedAt ?? u.reportedAt ?? null;
                        return (
                          <div className="sim-push-analytics-row" key={u.userId}>
                            <div>
                              <strong>{u.displayName}</strong>
                              <small>{u.email}</small>
                            </div>
                            <span>{u.department ?? "—"}</span>
                            <span className={`status-pill ${status === "clicked" ? "danger" : status === "reported" ? "success" : ""}`}>
                              {status === "clicked" ? (
                                <><ShieldAlert size={12} /> Clicked bait</>
                              ) : status === "reported" ? (
                                <><ShieldCheck size={12} /> Reported</>
                              ) : (
                                <>— Pending</>
                              )}
                            </span>
                            <span className="sim-push-analytics-time">
                              {actionAt ? new Date(actionAt).toLocaleString() : "—"}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </article>
      </section>
    </>
  );
}

function CampaignRow({
  campaign,
  departments,
  token,
  onNavigate
}: {
  campaign: Campaign;
  departments: Department[];
  token: string;
  onNavigate: (path: string) => void;
}) {
  const [aiReport, setAiReport] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const department = departments.find((item) => item.id === campaign.audienceDepartmentId);
  const completed = campaign.assignments.filter((assignment) => assignment.completedAt).length;
  const completionRate =
    campaign.assignments.length === 0 ? 0 : Math.round((completed / campaign.assignments.length) * 100);

  const isOverdue = campaign.dueDate && new Date(campaign.dueDate) < new Date() && campaign.status !== "COMPLETED";
  const isQuiz = campaign.contentModule?.contentType === "QUIZ";
  const attemptedAssignments = campaign.assignments.filter((a) => (a.quizAttempts?.length ?? 0) > 0);
  const passedAssignments = campaign.assignments.filter((a) => a.quizAttempts?.[0]?.passed === true);
  const avgScore = attemptedAssignments.length > 0
    ? Math.round(attemptedAssignments.reduce((sum, a) => sum + (a.quizAttempts?.[0]?.score ?? 0), 0) / attemptedAssignments.length)
    : null;
  const passRate = attemptedAssignments.length > 0
    ? Math.round((passedAssignments.length / attemptedAssignments.length) * 100)
    : null;

  async function handleGenerateReport() {
    setIsGenerating(true);
    try {
      const result = await generateCampaignReport(token, campaign.id);
      if (result.available && result.report) setAiReport(result.report);
    } catch {
      // AI optional
    } finally {
      setIsGenerating(false);
    }
  }

  return (
    <div className="campaign-row-card">
      <div className="campaign-row-header">
        <div className="campaign-row-title">
          <strong>{campaign.name}</strong>
          {campaign.contentModule?.contentType === "QUIZ" ? (
            <span className="status-pill quiz-pill">Knowledge Check</span>
          ) : null}
          <span className={`status-pill ${campaign.status === "ACTIVE" ? "success" : campaign.status === "COMPLETED" ? "" : "warning"}`}>
            {campaign.status.toLowerCase()}
          </span>
          {isOverdue ? <span className="status-pill danger">Overdue</span> : null}
        </div>
        <div className="campaign-row-actions">
          <button
            className="secondary-action compact-action"
            type="button"
            disabled={isGenerating}
            onClick={handleGenerateReport}
            title="Generate AI executive summary"
          >
            <Sparkles size={15} />
            {isGenerating ? "Generating…" : "AI Report"}
          </button>
          <button
            className="secondary-action compact-action"
            type="button"
            onClick={() => onNavigate(`/admin/campaigns/${campaign.id}`)}
          >
            <Eye size={15} />
            Evidence
          </button>
        </div>
      </div>

      {aiReport ? (
        <div className="ai-campaign-report">
          <div className="ai-report-header">
            <FileText size={15} />
            <span>AI Executive Summary</span>
          </div>
          <p>{aiReport}</p>
        </div>
      ) : null}

      <div className="campaign-progress-track">
        <div className="campaign-progress-bar">
          <div
            className="campaign-progress-fill"
            style={{ width: `${completionRate}%` }}
            aria-valuenow={completionRate}
            aria-valuemin={0}
            aria-valuemax={100}
          />
        </div>
        <span className="campaign-progress-label">{completionRate}%</span>
      </div>

      {isQuiz && attemptedAssignments.length > 0 ? (
        <div className="quiz-campaign-results">
          <span><strong>{attemptedAssignments.length}</strong> attempted</span>
          <span><strong>{passedAssignments.length}</strong> passed</span>
          {passRate !== null ? (
            <span className={`quiz-pass-rate ${passRate >= 80 ? "good" : passRate >= 60 ? "warn" : "poor"}`}>
              {passRate}% pass rate
            </span>
          ) : null}
          {avgScore !== null ? <span>Avg score <strong>{avgScore}%</strong></span> : null}
        </div>
      ) : null}

      <div className="campaign-row-meta">
        <span>{completed}/{campaign.assignments.length} completed</span>
        <span>{campaign.contentModule?.title ?? "No content"}</span>
        <span>{department?.name ?? "All departments"}</span>
        <span>{campaign.audienceRole ? formatRole(campaign.audienceRole) : "All roles"}</span>
        <span>{campaign.dueDate ? `Due ${new Date(campaign.dueDate).toLocaleDateString()}` : "No due date"}</span>
      </div>
    </div>
  );
}

function formatAction(action: string) {
  return action
    .split("_")
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(" ");
}
