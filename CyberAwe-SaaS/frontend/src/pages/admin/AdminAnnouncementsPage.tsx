import { type FormEvent, useEffect, useMemo, useState } from "react";
import {
  Bell,
  CheckCircle2,
  ClipboardList,
  Eye,
  LayoutTemplate,
  Mail,
  RadioTower,
  RotateCw,
  Send,
  ShieldAlert,
  UsersRound
} from "lucide-react";
import {
  type Campaign,
  type Department,
  type EmailDeliveryLogRecord,
  type EmailDeliverySummary,
  getCampaignWorkspace,
  getEmailDeliveryLogs,
  sendAdminAnnouncement,
  sendAdminWeeklyDigest as sendWeeklyDigest
} from "../../lib/api";
import { MetricCard } from "../shared/MetricCard";
import { PageHeader } from "../shared/PageHeader";

type AnnouncementAudience = "all" | "department" | "role" | "campaign" | "overdue";
type DigestAudience = "all" | "department" | "role";
type CommunicationTab = "compose" | "templates" | "digest" | "delivery";

type Template = {
  id: string;
  title: string;
  subject: string;
  message: string;
  targetUrl: string;
  audience: AnnouncementAudience;
};

const roleOptions = [
  { value: "LEARNER", label: "Members" },
  { value: "DEPARTMENT_MANAGER", label: "Department managers" },
  { value: "CONTENT_AUTHOR", label: "Content authors" },
  { value: "AUDITOR", label: "Auditors" },
  { value: "TENANT_ADMIN", label: "Workspace managers" }
];

const templates: Template[] = [
  {
    id: "quiz-due",
    title: "Quiz Due Reminder",
    subject: "CyberAw3h quiz due soon",
    message: "You have a CyberAw3h quiz due soon. Please complete it so your training record and risk evidence stay current.",
    targetUrl: "/app/training",
    audience: "overdue"
  },
  {
    id: "new-content",
    title: "New Content Assigned",
    subject: "New CyberAw3h training content is available",
    message: "New training content has been assigned to you. Open CyberAw3h to review the module and complete the related activity.",
    targetUrl: "/app/training",
    audience: "campaign"
  },
  {
    id: "simulation",
    title: "Simulation Practice",
    subject: "CyberAw3h simulation practice reminder",
    message: "A simulation is available for practice. Completing it helps CyberAw3h personalize your next awareness steps.",
    targetUrl: "/app/simulations",
    audience: "all"
  },
  {
    id: "policy-update",
    title: "Policy Or Content Change",
    subject: "CyberAw3h content update",
    message: "CyberAw3h content or guidance has been updated. Please review the latest version when you next sign in.",
    targetUrl: "/app/notifications",
    audience: "all"
  }
];

const emptySummary: EmailDeliverySummary = {
  total: 0,
  sentLast30Days: 0,
  failedLast30Days: 0,
  uniqueRecipientsLast30Days: 0,
  failureRateLast30Days: 0
};

export function AdminAnnouncementsPage({ token }: { token: string }) {
  const [tab, setTab] = useState<CommunicationTab>("compose");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [audience, setAudience] = useState<AnnouncementAudience>("all");
  const [departmentId, setDepartmentId] = useState("");
  const [role, setRole] = useState("LEARNER");
  const [campaignId, setCampaignId] = useState("");
  const [targetUrl, setTargetUrl] = useState("/app/training");
  const [digestAudience, setDigestAudience] = useState<DigestAudience>("all");
  const [digestDepartmentId, setDigestDepartmentId] = useState("");
  const [digestRole, setDigestRole] = useState("LEARNER");
  const [departments, setDepartments] = useState<Department[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [logs, setLogs] = useState<EmailDeliveryLogRecord[]>([]);
  const [summary, setSummary] = useState<EmailDeliverySummary>(emptySummary);
  const [notice, setNotice] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isDigestSending, setIsDigestSending] = useState(false);
  const [isLoadingLogs, setIsLoadingLogs] = useState(true);

  const selectedCampaign = campaigns.find((campaign) => campaign.id === campaignId);
  const audienceLabel = useMemo(
    () => formatAudienceLabel(audience, departments, departmentId, role, selectedCampaign),
    [audience, departmentId, departments, role, selectedCampaign]
  );
  const sampleRecipient = audience === "role"
    ? roleOptions.find((item) => item.value === role)?.label ?? "selected users"
    : audienceLabel;

  useEffect(() => {
    async function loadWorkspace() {
      const [workspace, deliveryLogs] = await Promise.all([
        getCampaignWorkspace(token),
        getEmailDeliveryLogs(token, { pageSize: 12 })
      ]);

      setDepartments(workspace.departments);
      setCampaigns(workspace.campaigns);
      setLogs(deliveryLogs.logs);
      setSummary(deliveryLogs.summary);
      setCampaignId(workspace.campaigns[0]?.id ?? "");
      setDepartmentId(workspace.departments[0]?.id ?? "");
      setDigestDepartmentId(workspace.departments[0]?.id ?? "");
      setIsLoadingLogs(false);
    }

    loadWorkspace().catch((error: Error) => {
      setNotice(error.message);
      setIsLoadingLogs(false);
    });
  }, [token]);

  async function refreshLogs() {
    setIsLoadingLogs(true);
    try {
      const result = await getEmailDeliveryLogs(token, { pageSize: 12 });
      setLogs(result.logs);
      setSummary(result.summary);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to load email delivery logs.");
    } finally {
      setIsLoadingLogs(false);
    }
  }

  function applyTemplate(template: Template) {
    setSubject(template.subject);
    setMessage(template.message);
    setTargetUrl(template.targetUrl);
    setAudience(template.audience);
    setTab("compose");
    setNotice(`${template.title} template loaded.`);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setNotice("");
    setIsSending(true);

    try {
      const payload = {
        subject,
        message,
        audience,
        targetUrl,
        ...(audience === "department" ? { departmentId } : {}),
        ...(audience === "role" ? { role } : {}),
        ...(audience === "campaign" || audience === "overdue" ? { campaignId } : {})
      };
      const result = await sendAdminAnnouncement(token, payload);
      setNotice(
        `Announcement queued for ${result.matchedUsers} user(s). ${result.notificationCount} notification record(s) created.`
      );
      setMessage("");
      await refreshLogs();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to send announcement.");
    } finally {
      setIsSending(false);
    }
  }

  async function submitDigest() {
    setNotice("");
    setIsDigestSending(true);

    try {
      const result = await sendWeeklyDigest(token, {
        audience: digestAudience,
        ...(digestAudience === "department" ? { departmentId: digestDepartmentId } : {}),
        ...(digestAudience === "role" ? { role: digestRole } : {})
      });
      setNotice(`Weekly digest queued for ${result.matchedUsers} user(s).`);
      await refreshLogs();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to send weekly digest.");
    } finally {
      setIsDigestSending(false);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Communication Center"
        title="Admin email announcements"
        description="Preview, template, digest, and monitor CyberAw3h notification emails from one workspace."
      />

      {notice ? <div className="notice">{notice}</div> : null}

      <section className="metric-grid">
        <MetricCard label="Sent 30d" value={summary.sentLast30Days.toString()} icon={Mail} tone="green" />
        <MetricCard label="Failed 30d" value={summary.failedLast30Days.toString()} icon={ShieldAlert} tone="violet" />
        <MetricCard label="Recipients 30d" value={summary.uniqueRecipientsLast30Days.toString()} icon={UsersRound} tone="cyan" />
        <MetricCard label="Failure Rate" value={`${summary.failureRateLast30Days}%`} icon={RadioTower} tone="blue" />
      </section>

      <div className="notification-filter-tabs communication-tabs" role="tablist" aria-label="Communication center tabs">
        {(["compose", "templates", "digest", "delivery"] as const).map((item) => (
          <button className={tab === item ? "is-active" : ""} key={item} type="button" onClick={() => setTab(item)}>
            {tabLabel(item)}
          </button>
        ))}
      </div>

      {tab === "compose" ? (
        <section className="content-grid">
          <article className="glass-panel wide-panel">
            <div className="panel-heading">
              <div>
                <span className="kicker">Compose</span>
                <h2>Targeted announcement</h2>
              </div>
              <Bell size={22} />
            </div>

            <form className="form-stack" onSubmit={submit}>
              <label>
                <span>Subject</span>
                <input
                  placeholder="e.g. New phishing simulation launching this week"
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                />
              </label>
              <label>
                <span>Message</span>
                <textarea
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  placeholder="Tell users what changed, what is due, or what action they should take."
                />
              </label>
              <AudienceControls
                audience={audience}
                campaigns={campaigns}
                campaignId={campaignId}
                departmentId={departmentId}
                departments={departments}
                role={role}
                targetUrl={targetUrl}
                onAudienceChange={setAudience}
                onCampaignChange={setCampaignId}
                onDepartmentChange={setDepartmentId}
                onRoleChange={setRole}
                onTargetUrlChange={setTargetUrl}
              />
              <button className="gradient-button" disabled={isSending || !subject.trim() || message.trim().length < 10} type="submit">
                <Send size={16} /> {isSending ? "Sending..." : "Send Announcement"}
              </button>
            </form>
          </article>

          <EmailPreview
            audienceLabel={audienceLabel}
            message={message}
            sampleRecipient={sampleRecipient}
            subject={subject}
            targetUrl={targetUrl}
          />
        </section>
      ) : null}

      {tab === "templates" ? (
        <section>
          <article className="glass-panel">
            <div className="panel-heading">
              <div>
                <span className="kicker">Templates</span>
                <h2>Reusable email patterns</h2>
              </div>
              <LayoutTemplate size={22} />
            </div>
            <div className="module-list">
              {templates.map((template) => (
                <div className="content-module-row" key={template.id}>
                  <div>
                    <strong>{template.title}</strong>
                    <span>{template.subject}</span>
                    <p>{template.message}</p>
                  </div>
                  <button className="secondary-action compact-action" type="button" onClick={() => applyTemplate(template)}>
                    <ClipboardList size={16} /> Use Template
                  </button>
                </div>
              ))}
            </div>
          </article>
        </section>
      ) : null}

      {tab === "digest" ? (
        <section>
          <article className="glass-panel">
            <div className="panel-heading">
              <div>
                <span className="kicker">Weekly Digest</span>
                <h2>Send learner summary emails</h2>
              </div>
              <Mail size={22} />
            </div>
            <p className="panel-copy">
              Each recipient gets a summary of open training, upcoming due items, available simulations, and recent quiz activity.
            </p>
            <div className="form-grid compact-form-grid">
              <label>
                <span>Audience</span>
                <select value={digestAudience} onChange={(event) => setDigestAudience(event.target.value as DigestAudience)}>
                  <option value="all">All active users</option>
                  <option value="department">Department</option>
                  <option value="role">Role</option>
                </select>
              </label>
              {digestAudience === "department" ? (
                <label>
                  <span>Department</span>
                  <select value={digestDepartmentId} onChange={(event) => setDigestDepartmentId(event.target.value)}>
                    {departments.map((department) => (
                      <option key={department.id} value={department.id}>{department.name}</option>
                    ))}
                  </select>
                </label>
              ) : null}
              {digestAudience === "role" ? (
                <label>
                  <span>Role</span>
                  <select value={digestRole} onChange={(event) => setDigestRole(event.target.value)}>
                    {roleOptions.map((item) => (
                      <option key={item.value} value={item.value}>{item.label}</option>
                    ))}
                  </select>
                </label>
              ) : null}
            </div>
            <button className="gradient-button" disabled={isDigestSending} type="button" onClick={() => void submitDigest()}>
              <Send size={16} /> {isDigestSending ? "Sending Digest..." : "Send Weekly Digest"}
            </button>
          </article>
        </section>
      ) : null}

      {tab === "delivery" ? (
        <DeliveryPanel isLoading={isLoadingLogs} logs={logs} onRefresh={refreshLogs} />
      ) : null}
    </>
  );
}

function AudienceControls({
  audience,
  campaigns,
  campaignId,
  departmentId,
  departments,
  role,
  targetUrl,
  onAudienceChange,
  onCampaignChange,
  onDepartmentChange,
  onRoleChange,
  onTargetUrlChange
}: {
  audience: AnnouncementAudience;
  campaigns: Campaign[];
  campaignId: string;
  departmentId: string;
  departments: Department[];
  role: string;
  targetUrl: string;
  onAudienceChange: (value: AnnouncementAudience) => void;
  onCampaignChange: (value: string) => void;
  onDepartmentChange: (value: string) => void;
  onRoleChange: (value: string) => void;
  onTargetUrlChange: (value: string) => void;
}) {
  return (
    <div className="form-grid">
      <label>
        <span>Audience</span>
        <select value={audience} onChange={(event) => onAudienceChange(event.target.value as AnnouncementAudience)}>
          <option value="all">All active users</option>
          <option value="department">Department</option>
          <option value="role">Role</option>
          <option value="campaign">Campaign assignees</option>
          <option value="overdue">Overdue campaign learners</option>
        </select>
      </label>
      {audience === "department" ? (
        <label>
          <span>Department</span>
          <select value={departmentId} onChange={(event) => onDepartmentChange(event.target.value)}>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>{department.name}</option>
            ))}
          </select>
        </label>
      ) : null}
      {audience === "role" ? (
        <label>
          <span>Role</span>
          <select value={role} onChange={(event) => onRoleChange(event.target.value)}>
            {roleOptions.map((item) => (
              <option key={item.value} value={item.value}>{item.label}</option>
            ))}
          </select>
        </label>
      ) : null}
      {audience === "campaign" || audience === "overdue" ? (
        <label>
          <span>Campaign</span>
          <select value={campaignId} onChange={(event) => onCampaignChange(event.target.value)}>
            {campaigns.map((campaign) => (
              <option key={campaign.id} value={campaign.id}>{campaign.name}</option>
            ))}
          </select>
        </label>
      ) : null}
      <label>
        <span>Action path</span>
        <input value={targetUrl} onChange={(event) => onTargetUrlChange(event.target.value)} />
      </label>
    </div>
  );
}

function EmailPreview({
  audienceLabel,
  message,
  sampleRecipient,
  subject,
  targetUrl
}: {
  audienceLabel: string;
  message: string;
  sampleRecipient: string;
  subject: string;
  targetUrl: string;
}) {
  return (
    <article className="glass-panel">
      <div className="panel-heading">
        <div>
          <span className="kicker">Preview</span>
          <h2>Email sample</h2>
        </div>
        <Eye size={22} />
      </div>
      <div className="draft-list">
        <div className="draft-row">
          <strong>To</strong>
          <span>{audienceLabel}</span>
        </div>
        <div className="draft-row">
          <strong>Subject</strong>
          <span>{subject || "No subject yet"}</span>
        </div>
        <div className="draft-row">
          <strong>Body</strong>
          <p>Hi {sampleRecipient},</p>
          <p>{message || "Your message preview appears here."}</p>
          <span>Open CyberAw3h: {targetUrl || "/app/dashboard"}</span>
        </div>
      </div>
    </article>
  );
}

function DeliveryPanel({
  isLoading,
  logs,
  onRefresh
}: {
  isLoading: boolean;
  logs: EmailDeliveryLogRecord[];
  onRefresh: () => Promise<void>;
}) {
  return (
    <section>
      <article className="glass-panel">
        <div className="panel-heading">
          <div>
            <span className="kicker">Delivery Dashboard</span>
            <h2>Recent email outcomes</h2>
          </div>
          <button className="secondary-action compact-action" type="button" onClick={() => void onRefresh()}>
            <RotateCw size={16} /> Refresh
          </button>
        </div>
        <div className="draft-list">
          {isLoading ? (
            <div className="draft-row">
              <strong>Loading delivery logs</strong>
              <span>Checking recent Brevo activity...</span>
            </div>
          ) : null}
          {!isLoading && logs.length === 0 ? (
            <div className="empty-state compact">
              <Mail size={24} />
              <strong>No email deliveries yet</strong>
              <span>Send a test, announcement, or digest to start collecting delivery evidence.</span>
            </div>
          ) : null}
          {logs.map((log) => (
            <div className="draft-row" key={log.id}>
              <div>
                <strong>{log.subject}</strong>
                <span>{log.recipientEmail}</span>
                <small>{formatAnnouncementDate(log.createdAt)}</small>
                {log.errorMessage ? <p>{log.errorMessage}</p> : null}
              </div>
              <span className={log.status === "SENT" ? "status-pill success" : "status-pill danger"}>
                {log.status === "SENT" ? <CheckCircle2 size={14} /> : <ShieldAlert size={14} />}
                {log.status}
              </span>
            </div>
          ))}
        </div>
      </article>
    </section>
  );
}

function formatAudienceLabel(
  audience: AnnouncementAudience,
  departments: Department[],
  departmentId: string,
  role: string,
  selectedCampaign?: Campaign
) {
  if (audience === "all") return "All active users";
  if (audience === "department") {
    return departments.find((department) => department.id === departmentId)?.name ?? "Selected department";
  }
  if (audience === "role") return roleOptions.find((item) => item.value === role)?.label ?? "Selected role";
  if (audience === "overdue") return selectedCampaign ? `Overdue in ${selectedCampaign.name}` : "Overdue learners";
  return selectedCampaign?.name ?? "Selected campaign";
}

function formatAnnouncementDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recently";

  return new Intl.DateTimeFormat("en-ZA", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
}

function tabLabel(tab: CommunicationTab) {
  if (tab === "compose") return "Compose";
  if (tab === "templates") return "Templates";
  if (tab === "digest") return "Weekly Digest";
  return "Delivery";
}
