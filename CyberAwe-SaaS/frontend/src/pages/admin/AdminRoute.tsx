import { type Dispatch, type FormEvent, type SetStateAction, useEffect, useMemo, useState } from "react";
import {
  Activity,
  Building2,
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
  type DashboardMetrics,
  type Department,
  type RiskScore,
  type TenantUser,
  createDepartment,
  createUser,
  submitBaseline
} from "../../lib/api";
import { MetricCard } from "../shared/MetricCard";
import { PlaceholderView } from "../shared/PlaceholderView";
import { type View } from "../types";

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
    return (
      <PlaceholderView
        eyebrow="CyberModStore"
        title="Browse, extract, tailor, and assign content"
        description="This route is reserved for platform modules, tenant extraction, and AI-assisted tailoring drafts."
      />
    );
  }

  if (path === "/admin/campaigns" || path === "/admin/settings") {
    return (
      <PlaceholderView
        eyebrow="Tenant Admin"
        title={path === "/admin/campaigns" ? "Campaign workspace" : "Tenant settings"}
        description="This route is protected for tenant admins and will be built after the foundation is confirmed."
      />
    );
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

  async function addDepartment(event: FormEvent) {
    event.preventDefault();
    await createDepartment(token, departmentName);
    setDepartmentName("");
    setMessage("Department created.");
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
