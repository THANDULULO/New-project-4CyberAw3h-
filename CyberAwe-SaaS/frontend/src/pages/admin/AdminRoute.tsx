import { type Dispatch, type FormEvent, type SetStateAction, useEffect, useMemo, useState } from "react";
import {
  Activity,
  Building2,
  CalendarDays,
  CheckCircle2,
  FileText,
  Gauge,
  GraduationCap,
  Plus,
  ShieldCheck,
  Siren,
  SlidersHorizontal,
  UsersRound
} from "lucide-react";
import {
  type BaselineQuestion,
  type Campaign,
  type ComplianceReportsResponse,
  type DashboardMetrics,
  type Department,
  type GameStage,
  type PhishingTemplate,
  type RiskScore,
  type TenantSettings,
  type TenantUser,
  createCampaign,
  createDepartment,
  createGameStage,
  createPhishingTemplate,
  createUser,
  downloadCampaignCompletionCsv,
  downloadReportFile,
  importUsers,
  getCampaigns,
  getComplianceReports,
  getGameStages,
  getPhishingTemplates,
  getTenantSettings,
  resetUserPassword,
  submitBaseline,
  updateUser,
  updateTenantSettings
} from "../../lib/api";
import { MetricCard } from "../shared/MetricCard";
import { PlaceholderView } from "../shared/PlaceholderView";
import { type View } from "../types";
import { CyberModStorePage } from "./CyberModStorePage";

export function AdminRoute({
  path,
  view,
  setView,
  metrics,
  departments,
  users,
  questions,
  risks,
  overallRisk,
  token,
  refreshWorkspace
}: {
  path: string;
  view: View;
  setView: Dispatch<SetStateAction<View>>;
  metrics: DashboardMetrics;
  departments: Department[];
  users: TenantUser[];
  questions: BaselineQuestion[];
  risks: RiskScore[];
  overallRisk: number | null;
  token: string;
  refreshWorkspace: () => void;
}) {
  useEffect(() => {
    if (path === "/admin/users" || path === "/admin/departments") setView("people");
    else if (path === "/admin/analytics") setView("dashboard");
    else if (path === "/admin/reports") setView("assessment");
  }, [path, setView]);

  if (path === "/admin/cybermodstore") {
    return <CyberModStorePage token={token} />;
  }

  if (path === "/admin/campaigns") {
    return <CampaignsView token={token} users={users} />;
  }

  if (path === "/admin/settings") {
    return <TenantSettingsView token={token} />;
  }

  if (path === "/admin/reports") {
    return <ReportsView token={token} />;
  }

  if (view === "people") {
    return (
      <PeopleView
        token={token}
        departments={departments}
        users={users}
        onChanged={refreshWorkspace}
      />
    );
  }

  if (view === "assessment") {
    return (
      <AssessmentView
        token={token}
        questions={questions}
        risks={risks}
        overallRisk={overallRisk}
        onChanged={refreshWorkspace}
      />
    );
  }

  return <DashboardView metrics={metrics} departments={departments} risks={risks} />;
}

function CampaignsView({ token, users }: { token: string; users: TenantUser[] }) {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [gameStages, setGameStages] = useState<GameStage[]>([]);
  const [phishingTemplates, setPhishingTemplates] = useState<PhishingTemplate[]>([]);
  const [message, setMessage] = useState("Loading campaigns...");
  const [form, setForm] = useState({
    name: "Quarterly Phishing Refresher",
    status: "ACTIVE",
    startDate: new Date().toISOString().slice(0, 10),
    dueDate: "",
    userIds: [] as string[]
  });

  async function refresh() {
    const [result, stagesResult, templatesResult] = await Promise.all([
      getCampaigns(token),
      getGameStages(token),
      getPhishingTemplates(token)
    ]);
    setCampaigns(result.campaigns);
    setGameStages(stagesResult.stages);
    setPhishingTemplates(templatesResult.templates);
    setMessage(result.campaigns.length ? "" : "No campaigns have been created yet.");
  }

  useEffect(() => {
    refresh().catch((error: Error) => setMessage(error.message));
  }, [token]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setMessage("");

    const result = await createCampaign(token, {
      ...form,
      startDate: toIsoDate(form.startDate),
      dueDate: toIsoDate(form.dueDate),
      userIds: form.userIds
    });

    setCampaigns((current) => [result.campaign, ...current]);
    setMessage("Campaign created and assigned.");
  }

  function toggleUser(userId: string) {
    setForm((current) => ({
      ...current,
      userIds: current.userIds.includes(userId)
        ? current.userIds.filter((id) => id !== userId)
        : [...current.userIds, userId]
    }));
  }

  async function addGameStage() {
    const nextLevel = gameStages.length + 1;
    const result = await createGameStage(token, {
      title: `Adaptive Practice ${nextLevel}`,
      world: "Adaptive",
      topic: "Phishing Awareness",
      levelNumber: nextLevel,
      difficulty: "ADAPTIVE",
      objectives: ["Spot the warning signal", "Choose the safest action"],
      xpReward: 80
    });
    setGameStages((current) => [...current, result.stage]);
    setMessage("Game stage created.");
  }

  async function addPhishingTemplate() {
    const result = await createPhishingTemplate(token, {
      title: `Adaptive Phishing Drill ${phishingTemplates.length + 1}`,
      topic: "Phishing Awareness",
      difficulty: "ADAPTIVE",
      lureType: "Email",
      redFlags: ["urgent wording", "lookalike sender"]
    });
    setPhishingTemplates((current) => [...current, result.template]);
    setMessage("Phishing template created.");
  }

  return (
    <section className="content-grid">
      <article className="glass-panel">
        <div className="panel-heading">
          <div>
            <span className="kicker">Create Campaign</span>
            <h2>Assign training</h2>
          </div>
          <Plus size={22} />
        </div>
        <form className="form-stack" onSubmit={submit}>
          <input
            placeholder="Campaign name"
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
          />
          <select
            value={form.status}
            onChange={(event) => setForm({ ...form, status: event.target.value })}
          >
            <option value="DRAFT">Draft</option>
            <option value="SCHEDULED">Scheduled</option>
            <option value="ACTIVE">Active</option>
          </select>
          <div className="form-grid compact-form-grid">
            <label>
              Start
              <input
                type="date"
                value={form.startDate}
                onChange={(event) => setForm({ ...form, startDate: event.target.value })}
              />
            </label>
            <label>
              Due
              <input
                type="date"
                value={form.dueDate}
                onChange={(event) => setForm({ ...form, dueDate: event.target.value })}
              />
            </label>
          </div>
          <div className="assignment-picker">
            {users.map((user) => (
              <label key={user.id}>
                <input
                  checked={form.userIds.includes(user.id)}
                  onChange={() => toggleUser(user.id)}
                  type="checkbox"
                />
                <span>
                  {user.displayName}
                  <small>{user.email}</small>
                </span>
              </label>
            ))}
          </div>
          <button className="gradient-button" type="submit">
            Create Campaign
          </button>
        </form>
      </article>

      <article className="glass-panel wide-panel">
        <div className="panel-heading">
          <div>
            <span className="kicker">Campaign Workspace</span>
            <h2>Mandatory training rollout</h2>
          </div>
          <GraduationCap size={22} />
        </div>
        {message ? <div className="notice">{message}</div> : null}
        <div className="module-list">
          {campaigns.map((campaign) => (
            <div className="content-module-row" key={campaign.id}>
              <div>
                <span>{campaign.status.replace("_", " ")}</span>
                <h3>{campaign.name}</h3>
                <p>
                  {campaign.completedUsers} of {campaign.assignedUsers} assigned users completed
                  this campaign.
                </p>
                <div className="campaign-progress">
                  <i style={{ width: `${campaign.completionRate}%` }} />
                </div>
              </div>
              <div className="content-module-meta">
                <strong>{campaign.completionRate}% complete</strong>
                <span>{formatDateRange(campaign.startDate, campaign.dueDate)}</span>
              </div>
            </div>
          ))}
        </div>
      </article>

      <article className="glass-panel">
        <div className="panel-heading">
          <div>
            <span className="kicker">Assignments</span>
            <h2>Current learner status</h2>
          </div>
          <CalendarDays size={22} />
        </div>
        <div className="risk-list">
          {campaigns.flatMap((campaign) =>
            campaign.assignments.map((assignment) => (
              <div className="risk-item" key={assignment.id}>
                <span>
                  {assignment.user.displayName}
                  <br />
                  {assignment.user.department?.name ?? "Unassigned"}
                </span>
                <strong>{assignment.completedAt ? "Done" : "Open"}</strong>
              </div>
            ))
          )}
        </div>
      </article>

      <article className="glass-panel">
        <div className="panel-heading">
          <div>
            <span className="kicker">Scenario Builders</span>
            <h2>Game and phishing</h2>
          </div>
          <Siren size={22} />
        </div>
        <div className="risk-list">
          <div className="risk-item">
            <span>Game stages</span>
            <strong>{gameStages.length}</strong>
          </div>
          <div className="risk-item">
            <span>Phishing templates</span>
            <strong>{phishingTemplates.length}</strong>
          </div>
        </div>
        <div className="button-row">
          <button className="secondary-action" type="button" onClick={addGameStage}>
            Add Stage
          </button>
          <button className="secondary-action" type="button" onClick={addPhishingTemplate}>
            Add Template
          </button>
        </div>
      </article>
    </section>
  );
}

function TenantSettingsView({ token }: { token: string }) {
  const [settings, setSettings] = useState<TenantSettings | null>(null);
  const [message, setMessage] = useState("Loading tenant settings...");

  useEffect(() => {
    getTenantSettings(token)
      .then((result) => {
        setSettings(result.tenant);
        setMessage("");
      })
      .catch((error: Error) => setMessage(error.message));
  }, [token]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!settings) return;

    const result = await updateTenantSettings(token, {
      name: settings.name,
      productName: settings.branding?.productName,
      primaryColor: settings.branding?.primaryColor,
      accentColor: settings.branding?.accentColor,
      maxCyberChips: settings.maxCyberChips,
      cyberChipRegenMinutes: settings.cyberChipRegenMinutes
    });

    setSettings(result.tenant);
    setMessage("Tenant settings saved.");
  }

  if (!settings) {
    return <div className="notice">{message}</div>;
  }

  return (
    <section className="content-grid">
      <article className="glass-panel">
        <div className="panel-heading">
          <div>
            <span className="kicker">Tenant Settings</span>
            <h2>Brand and game defaults</h2>
          </div>
          <ShieldCheck size={22} />
        </div>
        <form className="form-stack" onSubmit={submit}>
          <input
            value={settings.name}
            onChange={(event) => setSettings({ ...settings, name: event.target.value })}
          />
          <input
            value={settings.branding?.productName ?? ""}
            onChange={(event) =>
              setSettings({
                ...settings,
                branding: {
                  productName: event.target.value,
                  primaryColor: settings.branding?.primaryColor ?? "#105c6e",
                  accentColor: settings.branding?.accentColor ?? "#f0b429"
                }
              })
            }
          />
          <div className="form-grid compact-form-grid">
            <label>
              Primary
              <input
                type="color"
                value={settings.branding?.primaryColor ?? "#105c6e"}
                onChange={(event) =>
                  setSettings({
                    ...settings,
                    branding: {
                      productName: settings.branding?.productName ?? "CyberAw3h",
                      primaryColor: event.target.value,
                      accentColor: settings.branding?.accentColor ?? "#f0b429"
                    }
                  })
                }
              />
            </label>
            <label>
              Accent
              <input
                type="color"
                value={settings.branding?.accentColor ?? "#f0b429"}
                onChange={(event) =>
                  setSettings({
                    ...settings,
                    branding: {
                      productName: settings.branding?.productName ?? "CyberAw3h",
                      primaryColor: settings.branding?.primaryColor ?? "#105c6e",
                      accentColor: event.target.value
                    }
                  })
                }
              />
            </label>
          </div>
          <div className="form-grid compact-form-grid">
            <label>
              Max Chips
              <input
                min="1"
                max="20"
                type="number"
                value={settings.maxCyberChips}
                onChange={(event) =>
                  setSettings({ ...settings, maxCyberChips: Number(event.target.value) })
                }
              />
            </label>
            <label>
              Regen Minutes
              <input
                min="5"
                max="1440"
                type="number"
                value={settings.cyberChipRegenMinutes}
                onChange={(event) =>
                  setSettings({ ...settings, cyberChipRegenMinutes: Number(event.target.value) })
                }
              />
            </label>
          </div>
          <button className="gradient-button" type="submit">
            Save Settings
          </button>
        </form>
        {message ? <div className="notice">{message}</div> : null}
      </article>

      <article className="glass-panel">
        <div className="panel-heading">
          <div>
            <span className="kicker">Preview</span>
            <h2>{settings.branding?.productName ?? "CyberAw3h"}</h2>
          </div>
          <CheckCircle2 size={22} />
        </div>
        <div className="brand-preview">
          <i style={{ background: settings.branding?.primaryColor ?? "#105c6e" }} />
          <i style={{ background: settings.branding?.accentColor ?? "#f0b429" }} />
        </div>
        <p className="panel-copy">
          Learners start with {settings.maxCyberChips} Cyber Chips. One chip regenerates every{" "}
          {settings.cyberChipRegenMinutes} minutes.
        </p>
      </article>
    </section>
  );
}

function ReportsView({ token }: { token: string }) {
  const [reports, setReports] = useState<ComplianceReportsResponse | null>(null);
  const [message, setMessage] = useState("Loading reports...");

  useEffect(() => {
    getComplianceReports(token)
      .then((result) => {
        setReports(result);
        setMessage("");
      })
      .catch((error: Error) => setMessage(error.message));
  }, [token]);

  async function downloadFile(path: string, fileName: string) {
    const blob = path === "/compliance/reports/campaign-completion.csv"
      ? await downloadCampaignCompletionCsv(token)
      : await downloadReportFile(token, path);
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
  }

  if (!reports) {
    return <div className="notice">{message}</div>;
  }

  return (
    <>
      <section className="metric-grid">
        <MetricCard label="Training Completion" value={`${reports.summary.completionRate}%`} icon={GraduationCap} tone="green" />
        <MetricCard label="Average Risk" value={reports.summary.averageRisk === null ? "N/A" : `${reports.summary.averageRisk}/100`} icon={Gauge} tone="cyan" />
        <MetricCard label="Campaigns" value={reports.summary.campaigns.toString()} icon={CalendarDays} tone="blue" />
        <MetricCard label="Users" value={reports.summary.users.toString()} icon={UsersRound} tone="violet" />
      </section>

      <section className="content-grid">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Reports</span>
              <h2>Audit-ready views</h2>
            </div>
            <div className="button-row">
              <button className="secondary-action" type="button" onClick={() => downloadFile("/compliance/reports/campaign-completion.csv", "campaign-completion.csv")}>
                <FileText size={16} /> Completion
              </button>
              <button className="secondary-action" type="button" onClick={() => downloadFile("/compliance/reports/risk-exceptions.csv", "risk-exceptions.csv")}>
                <FileText size={16} /> Risks
              </button>
              <button className="secondary-action" type="button" onClick={() => downloadFile("/compliance/reports/learner-history.csv", "learner-history.csv")}>
                <FileText size={16} /> Learners
              </button>
              <button className="secondary-action" type="button" onClick={() => downloadFile("/compliance/reports/audit-snapshot.html", "audit-snapshot.html")}>
                <FileText size={16} /> Snapshot
              </button>
            </div>
          </div>
          <div className="module-list">
            {reports.reports.map((report) => (
              <div className="content-module-row" key={report.id}>
                <div>
                  <strong>{report.title}</strong>
                  <span>{report.format}</span>
                  <p>{report.description}</p>
                </div>
                <div className="content-module-meta">
                  <strong>{report.status}</strong>
                </div>
              </div>
            ))}
          </div>
        </article>

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Exceptions</span>
              <h2>High-risk topics</h2>
            </div>
            <Siren size={22} />
          </div>
          <div className="risk-list">
            {reports.highRiskTopics.map((risk) => (
              <div className="risk-item" key={risk.id}>
                <span>{risk.topic}</span>
                <strong>{risk.score}</strong>
              </div>
            ))}
          </div>
        </article>
      </section>
    </>
  );
}

function formatDateRange(startDate: string | null, dueDate: string | null) {
  const formatter = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
  const start = startDate ? formatter.format(new Date(startDate)) : "Unscheduled";
  const due = dueDate ? formatter.format(new Date(dueDate)) : "No due date";

  return `${start} - ${due}`;
}

function toIsoDate(value: string) {
  return value ? new Date(`${value}T08:00:00.000Z`).toISOString() : null;
}

export function viewTitle(view: View) {
  if (view === "people") return "Users & Departments";
  if (view === "assessment") return "Baseline Risk Scoring";
  return "Administrative Overview";
}

export function viewSubtitle(view: View) {
  if (view === "people") return "Provision users, assign departments, and control tenant roles.";
  if (view === "assessment") return "Capture awareness signals and generate adaptive topic weaknesses.";
  return "Tenant-wide awareness posture, compliance metrics, and cyber risk indicators.";
}

function DashboardView({
  metrics,
  departments,
  risks
}: {
  metrics: DashboardMetrics;
  departments: Department[];
  risks: RiskScore[];
}) {
  const topRisks = risks.slice(0, 4);

  return (
    <>
      <section className="metric-grid">
        <MetricCard label="Org-Wide Risk" value={`${metrics.averageRisk}/100`} icon={Gauge} tone="cyan" />
        <MetricCard label="Completion" value={`${metrics.completionRate}%`} icon={GraduationCap} tone="green" />
        <MetricCard label="High Risk Users" value={metrics.highRiskUsers.toString()} icon={Siren} tone="violet" />
        <MetricCard label="Compliance Items" value={metrics.openComplianceItems.toString()} icon={FileText} tone="blue" />
      </section>

      <section className="content-grid">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Departmental Vulnerability Heatmap</span>
              <h2>Risk posture by operating unit</h2>
            </div>
            <Activity size={22} />
          </div>
          <div className="heatmap">
            {(departments.length ? departments : [{ name: "ICT" }, { name: "Finance" }, { name: "HR" }, { name: "Admin" }]).map(
              (department, index) => (
                <div className="heat-row" key={department.name}>
                  <span>{department.name}</span>
                  <div>
                    <i style={{ width: `${Math.min(92, 28 + index * 17)}%` }} />
                  </div>
                </div>
              )
            )}
          </div>
        </article>

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Adaptive Signals</span>
              <h2>Training priorities</h2>
            </div>
            <SlidersHorizontal size={22} />
          </div>
          <div className="risk-list">
            {(topRisks.length ? topRisks : seedRiskList()).map((risk) => (
              <div className="risk-item" key={risk.topic}>
                <span>{risk.topic}</span>
                <strong>{risk.score}</strong>
              </div>
            ))}
          </div>
        </article>
      </section>
    </>
  );
}

function PeopleView({
  token,
  departments,
  users,
  onChanged
}: {
  token: string;
  departments: Department[];
  users: TenantUser[];
  onChanged: () => void;
}) {
  const [departmentName, setDepartmentName] = useState("");
  const [userForm, setUserForm] = useState({
    displayName: "",
    email: "",
    departmentId: "",
    institutionCategory: "STUDENT",
    role: "LEARNER",
    password: "CyberAw3hUser!2026"
  });
  const [message, setMessage] = useState("");
  const [importText, setImportText] = useState(
    "new.user@ump.example.edu,New User,ICT,STUDENT,LEARNER,CyberAw3hUser!2026"
  );

  async function addDepartment(event: FormEvent) {
    event.preventDefault();
    await createDepartment(token, departmentName);
    setDepartmentName("");
    setMessage("Department created.");
    onChanged();
  }

  async function deactivateUser(userId: string) {
    await updateUser(token, userId, { status: "DEACTIVATED" });
    setMessage("User deactivated.");
    onChanged();
  }

  async function resetPassword(userId: string) {
    await resetUserPassword(token, userId, "CyberAw3hReset!2026");
    setMessage("Password reset to CyberAw3hReset!2026.");
    onChanged();
  }

  async function bulkImport(event: FormEvent) {
    event.preventDefault();
    const rows = importText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [email, displayName, departmentName, institutionCategory, role, password] = line
          .split(",")
          .map((item) => item.trim());

        return { email, displayName, departmentName, institutionCategory, role, password };
      });

    const result = await importUsers(token, rows);
    setMessage(`Imported ${result.import.importedRows}; failed ${result.import.failedRows}.`);
    onChanged();
  }

  async function addUser(event: FormEvent) {
    event.preventDefault();
    await createUser(token, userForm);
    setUserForm({
      displayName: "",
      email: "",
      departmentId: "",
      institutionCategory: "STUDENT",
      role: "LEARNER",
      password: "CyberAw3hUser!2026"
    });
    setMessage("User provisioned.");
    onChanged();
  }

  return (
    <section className="content-grid">
      <article className="glass-panel">
        <div className="panel-heading">
          <div>
            <span className="kicker">Provisioning</span>
            <h2>Add department</h2>
          </div>
          <Building2 size={22} />
        </div>
        <form className="form-stack" onSubmit={addDepartment}>
          <input
            placeholder="Department name"
            value={departmentName}
            onChange={(event) => setDepartmentName(event.target.value)}
          />
          <button className="gradient-button" type="submit">
            <Plus size={16} /> Create Department
          </button>
        </form>

        <div className="department-list">
          {departments.map((department) => (
            <div key={department.id}>
              <strong>{department.name}</strong>
              <span>{department._count?.users ?? 0} users</span>
            </div>
          ))}
        </div>
      </article>

      <article className="glass-panel wide-panel">
        <div className="panel-heading">
          <div>
            <span className="kicker">Identity Control</span>
            <h2>Provision user</h2>
          </div>
          <UsersRound size={22} />
        </div>
        <form className="form-grid" onSubmit={addUser}>
          <input
            placeholder="Display name"
            value={userForm.displayName}
            onChange={(event) => setUserForm({ ...userForm, displayName: event.target.value })}
          />
          <input
            placeholder="Email"
            value={userForm.email}
            onChange={(event) => setUserForm({ ...userForm, email: event.target.value })}
          />
          <select
            value={userForm.departmentId}
            onChange={(event) => setUserForm({ ...userForm, departmentId: event.target.value })}
          >
            <option value="">No department</option>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </select>
          <select
            value={userForm.institutionCategory}
            onChange={(event) => setUserForm({ ...userForm, institutionCategory: event.target.value })}
          >
            <option value="STUDENT">Student</option>
            <option value="LECTURER">Lecturer</option>
            <option value="ADMIN_STAFF">Administrative Staff</option>
            <option value="IT_STAFF">IT Staff</option>
            <option value="MANAGEMENT">Management</option>
            <option value="EXECUTIVE">Executive</option>
            <option value="EXTERNAL_AUDITOR">External Auditor</option>
          </select>
          <select
            value={userForm.role}
            onChange={(event) => setUserForm({ ...userForm, role: event.target.value })}
          >
            <option value="LEARNER">Learner</option>
            <option value="DEPARTMENT_MANAGER">Department Manager</option>
            <option value="CONTENT_AUTHOR">Content Author</option>
            <option value="AUDITOR">Auditor</option>
            <option value="TENANT_ADMIN">Tenant Admin</option>
          </select>
          <input
            placeholder="Temporary password"
            value={userForm.password}
            onChange={(event) => setUserForm({ ...userForm, password: event.target.value })}
          />
          <button className="gradient-button" type="submit">
            <Plus size={16} /> Provision User
          </button>
        </form>
        {message ? <div className="notice">{message}</div> : null}

        <form className="form-stack" onSubmit={bulkImport}>
          <textarea
            value={importText}
            onChange={(event) => setImportText(event.target.value)}
            aria-label="CSV user import rows"
          />
          <button className="secondary-action" type="submit">
            Bulk Import Rows
          </button>
        </form>

        <div className="user-table">
          {users.map((user) => (
            <div className="user-row" key={user.id}>
              <div>
                <strong>{user.displayName}</strong>
                <span>{user.email}</span>
              </div>
              <span>{user.department?.name ?? "Unassigned"}</span>
              <span>{user.institutionCategory.replace("_", " ")}</span>
              <span>{user.roles.join(", ")}</span>
              <strong>{user.averageRisk ?? "No risk"}</strong>
              <div className="row-actions">
                <button type="button" onClick={() => resetPassword(user.id)}>
                  Reset
                </button>
                <button type="button" onClick={() => deactivateUser(user.id)}>
                  Deactivate
                </button>
              </div>
            </div>
          ))}
        </div>
      </article>
    </section>
  );
}

function AssessmentView({
  token,
  questions,
  risks,
  overallRisk,
  onChanged
}: {
  token: string;
  questions: BaselineQuestion[];
  risks: RiskScore[];
  overallRisk: number | null;
  onChanged: () => void;
}) {
  const initialAnswers = useMemo(
    () =>
      questions.reduce<Record<string, number>>((answers, question) => {
        answers[question.id] = 70;
        return answers;
      }, {}),
    [questions]
  );
  const [answers, setAnswers] = useState<Record<string, number>>(initialAnswers);
  const [message, setMessage] = useState("");

  useEffect(() => {
    setAnswers(initialAnswers);
  }, [initialAnswers]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const result = await submitBaseline(token, answers);
    setMessage(
      result.recommendedTopics.length
        ? `Risk profile updated. Focus: ${result.recommendedTopics.join(", ")}.`
        : "Risk profile updated. No urgent topic weaknesses detected."
    );
    onChanged();
  }

  return (
    <section className="content-grid">
      <article className="glass-panel wide-panel">
        <div className="panel-heading">
          <div>
            <span className="kicker">Baseline Assessment</span>
            <h2>Awareness confidence signals</h2>
          </div>
          <Gauge size={22} />
        </div>
        <form className="assessment-form" onSubmit={submit}>
          {questions.map((question) => (
            <label key={question.id}>
              <span>{question.topic}</span>
              <small>{question.prompt}</small>
              <input
                max="100"
                min="0"
                type="range"
                value={answers[question.id] ?? 70}
                onChange={(event) =>
                  setAnswers({ ...answers, [question.id]: Number(event.target.value) })
                }
              />
              <strong>{answers[question.id] ?? 70}%</strong>
            </label>
          ))}
          <button className="gradient-button" type="submit">
            Calculate Risk Score
          </button>
        </form>
        {message ? <div className="notice">{message}</div> : null}
      </article>

      <article className="glass-panel">
        <div className="panel-heading">
          <div>
            <span className="kicker">Risk Output</span>
            <h2>{overallRisk === null ? "No baseline yet" : `${overallRisk}/100`}</h2>
          </div>
          <Siren size={22} />
        </div>
        <div className="risk-list">
          {(risks.length ? risks : seedRiskList()).map((risk) => (
            <div className="risk-item" key={risk.topic}>
              <span>{risk.topic}</span>
              <strong>{risk.score}</strong>
            </div>
          ))}
        </div>
      </article>
    </section>
  );
}

function seedRiskList(): RiskScore[] {
  return [
    { id: "1", topic: "Phishing Awareness", score: 42, reason: null },
    { id: "2", topic: "Password Security", score: 24, reason: null },
    { id: "3", topic: "Data Handling", score: 31, reason: null },
    { id: "4", topic: "Incident Reporting", score: 18, reason: null }
  ];
}
