import { type FormEvent, useEffect, useMemo, useState } from "react";
import {
  Bell,
  CalendarClock,
  ClipboardList,
  Eye,
  GraduationCap,
  MailWarning,
  Send,
  Target,
  UsersRound
} from "lucide-react";
import {
  type Campaign,
  type CampaignAudienceUser,
  type Department,
  type PlatformContentModule,
  type SimulationCampaignAttempt,
  type SimulationTemplateRecord,
  createCampaign,
  createSimulationCampaign,
  getCampaignWorkspace
} from "../../lib/api";
import { formatCategory, formatRole } from "../routeUtils";
import { MetricCard } from "../shared/MetricCard";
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
  const [notice, setNotice] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAssigningSimulation, setIsAssigningSimulation] = useState(false);
  const [form, setForm] = useState({
    name: "Phishing Awareness Sprint",
    description: "Assign the tailored phishing module to selected workspace members.",
    contentModuleId: "",
    status: "ACTIVE",
    dueDate: "",
    audienceDepartmentId: "",
    audienceRole: "LEARNER",
    audienceCategory: ""
  });
  const [simulationForm, setSimulationForm] = useState({
    name: "Adaptive Phishing Simulation Check",
    templateId: "",
    dueDate: "",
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
    const workspace = await getCampaignWorkspace(token);
    setCampaigns(workspace.campaigns);
    setContentModules(workspace.contentModules);
    setDepartments(workspace.departments);
    setAudienceUsers(workspace.audienceUsers);
    setSimulationTemplates(workspace.simulationTemplates);
    setSimulationAttempts(workspace.simulationAttempts);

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

    if (!simulationForm.templateId && workspace.simulationTemplates.length > 0) {
      setSimulationForm((current) => ({ ...current, templateId: workspace.simulationTemplates[0].id }));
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
        dueDate: simulationForm.dueDate ? new Date(simulationForm.dueDate).toISOString() : ""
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
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
              />
              <textarea
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
              />
              <select
                value={form.contentModuleId}
                onChange={(event) => setForm({ ...form, contentModuleId: event.target.value })}
              >
                {contentModules.map((module) => (
                  <option key={module.id} value={module.id}>
                    {module.title} ({module.status})
                  </option>
                ))}
              </select>
              {selectedContentModule ? (
                <div className="campaign-selected-module">
                  <span>{selectedContentModule.contentType.replace(/_/g, " ")}</span>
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
                disabled={isSubmitting || matchingAudience.length === 0 || !form.contentModuleId}
                type="submit"
              >
                {isSubmitting ? "Pushing Content..." : "Push Content to Selected Users"}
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
                  onNavigate={onNavigate}
                />
              ))
            )}
          </div>
        </article>
      </section>

      <section className="content-grid stack-section">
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
                value={simulationForm.name}
                onChange={(event) => setSimulationForm({ ...simulationForm, name: event.target.value })}
              />
              <select
                value={simulationForm.templateId}
                onChange={(event) => setSimulationForm({ ...simulationForm, templateId: event.target.value })}
              >
                {simulationTemplates.map((template) => (
                  <option key={template.id} value={template.id}>
                    {template.title} ({template.difficulty})
                  </option>
                ))}
              </select>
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
                  !simulationForm.templateId
                }
                type="submit"
              >
                <Bell size={16} />
                {isAssigningSimulation ? "Assigning Simulation..." : "Assign Simulation and Notify"}
              </button>
            </form>
          )}
        </article>

        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Simulation Operations</span>
              <h2>Recent behavior checks</h2>
            </div>
            <ClipboardList size={22} />
          </div>
          <div className="simulation-ops-summary">
            <div>
              <span>Assigned</span>
              <strong>{simulationAttempts.length}</strong>
            </div>
            <div>
              <span>Completed</span>
              <strong>{completedSimulationAttempts}</strong>
            </div>
            <div>
              <span>Open</span>
              <strong>{openSimulationAttempts}</strong>
            </div>
          </div>
          <div className="module-list">
            {simulationAttempts.length === 0 ? (
              <div className="empty-state compact">
                <Bell size={22} />
                <strong>No simulation activity yet</strong>
                <span>Assign behavior checks to your team above. Results and learner responses will appear here.</span>
              </div>
            ) : (
              simulationAttempts.slice(0, 8).map((attempt) => (
                <div className="content-module-row" key={attempt.id}>
                  <div>
                    <strong>{attempt.template.title}</strong>
                    <span>{attempt.user.displayName} / {attempt.user.department?.name ?? "Unassigned"}</span>
                    <p>{attempt.feedback ?? attempt.template.reason}</p>
                  </div>
                  <div className="content-module-meta">
                    <span>{attempt.template.topic}</span>
                    <span>{attempt.outcome ? formatAction(attempt.outcome) : attempt.status}</span>
                    <strong>{new Date(attempt.assignedAt).toLocaleDateString()}</strong>
                  </div>
                </div>
              ))
            )}
          </div>
        </article>
      </section>
    </>
  );
}

function CampaignRow({
  campaign,
  departments,
  onNavigate
}: {
  campaign: Campaign;
  departments: Department[];
  onNavigate: (path: string) => void;
}) {
  const department = departments.find((item) => item.id === campaign.audienceDepartmentId);
  const completed = campaign.assignments.filter((assignment) => assignment.completedAt).length;
  const completionRate =
    campaign.assignments.length === 0 ? 0 : Math.round((completed / campaign.assignments.length) * 100);

  const isOverdue = campaign.dueDate && new Date(campaign.dueDate) < new Date() && campaign.status !== "COMPLETED";

  return (
    <div className="campaign-row-card">
      <div className="campaign-row-header">
        <div className="campaign-row-title">
          <strong>{campaign.name}</strong>
          <span className={`status-pill ${campaign.status === "ACTIVE" ? "success" : campaign.status === "COMPLETED" ? "" : "warning"}`}>
            {campaign.status.toLowerCase()}
          </span>
          {isOverdue ? <span className="status-pill danger">Overdue</span> : null}
        </div>
        <button
          className="secondary-action compact-action"
          type="button"
          onClick={() => onNavigate(`/admin/campaigns/${campaign.id}`)}
        >
          <Eye size={15} />
          Evidence
        </button>
      </div>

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
