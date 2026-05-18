import { type FormEvent, useEffect, useMemo, useState } from "react";
import { CalendarClock, CheckCircle2, GraduationCap, Send, UsersRound } from "lucide-react";
import {
  type Campaign,
  type CampaignAudienceUser,
  type Department,
  type PlatformContentModule,
  createCampaign,
  getCampaignWorkspace
} from "../../lib/api";
import { formatCategory, formatRole } from "../routeUtils";
import { PageHeader } from "../shared/PageHeader";

const roleOptions = ["", "LEARNER", "DEPARTMENT_MANAGER", "CONTENT_AUTHOR", "AUDITOR", "TENANT_ADMIN"];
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

export function CampaignsPage({ token }: { token: string }) {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [contentModules, setContentModules] = useState<PlatformContentModule[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [audienceUsers, setAudienceUsers] = useState<CampaignAudienceUser[]>([]);
  const [notice, setNotice] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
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

  async function refresh() {
    const workspace = await getCampaignWorkspace(token);
    setCampaigns(workspace.campaigns);
    setContentModules(workspace.contentModules);
    setDepartments(workspace.departments);
    setAudienceUsers(workspace.audienceUsers);

    if (!form.contentModuleId && workspace.contentModules.length > 0) {
      setForm((current) => ({ ...current, contentModuleId: workspace.contentModules[0].id }));
    }
  }

  useEffect(() => {
    refresh().catch((error: Error) => setNotice(error.message));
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

  return (
    <>
      <PageHeader
        eyebrow="Campaign Assignment"
        title="Assign workspace content to people"
        description="Campaigns connect tailored CyberModStore content to departments, roles, and member categories."
      />

      <section className="metric-grid">
        <article className="metric-card cyan">
          <GraduationCap size={24} />
          <span>Campaigns</span>
          <strong>{campaigns.length}</strong>
        </article>
        <article className="metric-card green">
          <UsersRound size={24} />
          <span>Assignments</span>
          <strong>{totalAssignments}</strong>
        </article>
        <article className="metric-card violet">
          <CheckCircle2 size={24} />
          <span>Content Ready</span>
          <strong>{contentModules.length}</strong>
        </article>
        <article className="metric-card blue">
          <CalendarClock size={24} />
          <span>Active</span>
          <strong>{campaigns.filter((campaign) => campaign.status === "ACTIVE").length}</strong>
        </article>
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
            <p className="panel-copy">
              Extract and tailor CyberModStore content first. Campaigns need institution-owned content.
            </p>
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
            {campaigns.length === 0 ? (
              <p className="panel-copy">Created campaigns will appear here with assignment counts.</p>
            ) : (
              campaigns.map((campaign) => (
                <CampaignRow campaign={campaign} departments={departments} key={campaign.id} />
              ))
            )}
          </div>
        </article>
      </section>
    </>
  );
}

function CampaignRow({ campaign, departments }: { campaign: Campaign; departments: Department[] }) {
  const department = departments.find((item) => item.id === campaign.audienceDepartmentId);

  return (
    <div className="content-module-row">
      <div>
        <strong>{campaign.name}</strong>
        <span>
          {campaign.contentModule?.title ?? "No content"} / {campaign.status}
        </span>
        <p>{campaign.description || "No campaign description provided."}</p>
      </div>
      <div className="content-module-meta">
        <span>{campaign.assignments.length} assigned</span>
        <span>{department?.name ?? "All departments"}</span>
        <span>{campaign.audienceRole ? formatRole(campaign.audienceRole) : "All roles"}</span>
        <span>{campaign.audienceCategory ? formatCategory(campaign.audienceCategory) : "All categories"}</span>
        <strong>{campaign.dueDate ? new Date(campaign.dueDate).toLocaleDateString() : "No due date"}</strong>
      </div>
    </div>
  );
}
