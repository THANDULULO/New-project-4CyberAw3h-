import { type FormEvent, useEffect, useState } from "react";
import { Bell, Building2, History, KeyRound, Mail, Megaphone, Palette, Save, Send, Settings, Shield, Zap } from "lucide-react";
import {
  type AnnouncementAudience,
  type EmailDelivery,
  type InstitutionSettings,
  type SsoConfig,
  type UserPreferences,
  getEmailDeliveries,
  getInstitutionSettings,
  getSsoConfig,
  getThreatFeedControls,
  getUserPreferences,
  sendAnnouncement,
  sendWeeklyDigest,
  updateInstitutionSettings,
  updateSsoConfig,
  updateThreatFeedControls,
  updateUserPreferences
} from "../../lib/api";
import { PageHeader } from "../shared/PageHeader";

const defaultPreferences: UserPreferences = {
  theme: "system",
  notificationsEmail: true,
  notificationsInApp: true,
  soundEnabled: true,
  musicEnabled: true,
  reducedMotion: false,
  language: "en"
};

const THREAT_TOPICS = [
  "Password Security",
  "Phishing Awareness",
  "Data Handling",
  "Malware Awareness",
  "Multi-Factor Authentication",
  "Social Engineering",
  "Insider Threats",
  "Network Security",
  "Physical Security",
  "Email Security",
  "Access Management",
  "Device Security",
  "Compliance & Privacy"
];

export function AdminSettingsPage({ token }: { token: string }) {
  const [settings, setSettings] = useState<InstitutionSettings | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences>(defaultPreferences);
  const [ssoConfig, setSsoConfig] = useState<SsoConfig | null>(null);
  const [threatControls, setThreatControls] = useState<{ enabled: boolean; preferredTopics: string[] }>({
    enabled: true,
    preferredTopics: []
  });
  const [form, setForm] = useState({
    name: "",
    productName: "CyberAw3h",
    logoUrl: "",
    primaryColor: "#2563eb",
    accentColor: "#7c3aed",
    maxCyberChips: 5,
    cyberChipRegenMinutes: 30
  });
  const [ssoForm, setSsoForm] = useState({ azureTenantId: "", azureClientId: "", azureClientSecret: "", enabled: true });
  const [announcementForm, setAnnouncementForm] = useState({
    subject: "",
    heading: "",
    body: "",
    ctaLabel: "",
    ctaUrl: "",
    audience: "all" as AnnouncementAudience
  });
  const [deliveries, setDeliveries] = useState<EmailDelivery[]>([]);
  const [notice, setNotice] = useState("");
  const [ssoNotice, setSsoNotice] = useState("");
  const [threatNotice, setThreatNotice] = useState("");
  const [announcementNotice, setAnnouncementNotice] = useState("");
  const [digestNotice, setDigestNotice] = useState("");
  const [deliveriesNotice, setDeliveriesNotice] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isSavingSso, setIsSavingSso] = useState(false);
  const [isSavingThreat, setIsSavingThreat] = useState(false);
  const [isSendingAnnouncement, setIsSendingAnnouncement] = useState(false);
  const [isSendingDigest, setIsSendingDigest] = useState(false);

  useEffect(() => {
    getInstitutionSettings(token)
      .then((response) => {
        const institution = response.institution;
        setSettings(institution);
        setForm({
          name: institution.name,
          productName: institution.branding?.productName ?? "CyberAw3h",
          logoUrl: institution.branding?.logoUrl ?? "",
          primaryColor: institution.branding?.primaryColor ?? "#2563eb",
          accentColor: institution.branding?.accentColor ?? "#7c3aed",
          maxCyberChips: institution.maxCyberChips,
          cyberChipRegenMinutes: institution.cyberChipRegenMinutes
        });
      })
      .catch((error: Error) => setNotice(error.message));

    getUserPreferences(token)
      .then((response) => setPreferences(response.preferences))
      .catch((error: Error) => setNotice(error.message));

    getSsoConfig(token)
      .then((response) => {
        setSsoConfig(response.config);
        if (response.config) {
          setSsoForm({
            azureTenantId: response.config.azureTenantId,
            azureClientId: response.config.azureClientId,
            azureClientSecret: "",
            enabled: response.config.enabled
          });
        }
      })
      .catch(() => {});

    getThreatFeedControls(token)
      .then((response) => setThreatControls(response.controls))
      .catch(() => {});

    refreshDeliveries();
  }, [token]);

  function refreshDeliveries() {
    getEmailDeliveries(token, { page: 1, pageSize: 10 })
      .then((response) => setDeliveries(response.deliveries))
      .catch((error: Error) => setDeliveriesNotice(error.message));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setNotice("");
    setIsSaving(true);
    try {
      const response = await updateInstitutionSettings(token, form);
      setSettings(response.institution);
      setNotice("Workspace settings saved.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to save workspace settings right now.");
    } finally {
      setIsSaving(false);
    }
  }

  async function saveSsoConfig(event: FormEvent) {
    event.preventDefault();
    setSsoNotice("");
    setIsSavingSso(true);
    try {
      const { azureClientSecret, ...rest } = ssoForm;
      const response = await updateSsoConfig(token, {
        ...rest,
        ...(azureClientSecret.trim() ? { azureClientSecret: azureClientSecret.trim() } : {})
      });
      setSsoConfig(response.config);
      setSsoForm((current) => ({ ...current, azureClientSecret: "" }));
      setSsoNotice("Microsoft SSO configuration saved.");
    } catch (error) {
      setSsoNotice(error instanceof Error ? error.message : "Unable to save SSO configuration.");
    } finally {
      setIsSavingSso(false);
    }
  }

  async function saveThreatControls(event: FormEvent) {
    event.preventDefault();
    setThreatNotice("");
    setIsSavingThreat(true);
    try {
      await updateThreatFeedControls(token, threatControls);
      setThreatNotice("Threat feed controls saved.");
    } catch (error) {
      setThreatNotice(error instanceof Error ? error.message : "Unable to save threat feed controls.");
    } finally {
      setIsSavingThreat(false);
    }
  }

  async function submitAnnouncement(event: FormEvent) {
    event.preventDefault();
    setAnnouncementNotice("");
    setIsSendingAnnouncement(true);
    try {
      const { ctaLabel, ctaUrl, ...rest } = announcementForm;
      const response = await sendAnnouncement(token, {
        ...rest,
        ...(ctaLabel.trim() ? { ctaLabel: ctaLabel.trim() } : {}),
        ...(ctaUrl.trim() ? { ctaUrl: ctaUrl.trim() } : {})
      });
      setAnnouncementNotice(
        `Announcement sent to ${response.result.sentCount} of ${response.result.recipientCount} recipients.`
      );
      setAnnouncementForm({ subject: "", heading: "", body: "", ctaLabel: "", ctaUrl: "", audience: "all" });
      refreshDeliveries();
    } catch (error) {
      setAnnouncementNotice(error instanceof Error ? error.message : "Unable to send announcement.");
    } finally {
      setIsSendingAnnouncement(false);
    }
  }

  async function triggerWeeklyDigest() {
    setDigestNotice("");
    setIsSendingDigest(true);
    try {
      const response = await sendWeeklyDigest(token);
      setDigestNotice(
        `Digest sent to ${response.result.sentCount} of ${response.result.recipientCount} workspace leaders.`
      );
      refreshDeliveries();
    } catch (error) {
      setDigestNotice(error instanceof Error ? error.message : "Unable to send the weekly digest.");
    } finally {
      setIsSendingDigest(false);
    }
  }

  function togglePreferredTopic(topic: string) {
    setThreatControls((current) => ({
      ...current,
      preferredTopics: current.preferredTopics.includes(topic)
        ? current.preferredTopics.filter((t) => t !== topic)
        : [...current.preferredTopics, topic]
    }));
  }

  async function savePreference(update: Partial<UserPreferences>) {
    const optimisticPreferences = { ...preferences, ...update };
    setPreferences(optimisticPreferences);
    try {
      const response = await updateUserPreferences(token, update);
      setPreferences(response.preferences);
      setNotice("Personal notification preference saved.");
    } catch (error) {
      setPreferences(preferences);
      setNotice(error instanceof Error ? error.message : "Preference could not be saved.");
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Workspace Controls"
        title="Identity, branding, and integrations"
        description="Manage workspace appearance, Microsoft SSO, threat feed, and notification preferences."
      />

      {notice ? <div className="notice">{notice}</div> : null}

      <section className="content-grid">
        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Workspace Identity</span>
              <h2>{settings?.slug.toUpperCase() ?? "Workspace ID"}</h2>
            </div>
            <Settings size={22} />
          </div>
          <form className="form-stack" onSubmit={submit}>
            <label>
              Workspace Name
              <input
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
              />
            </label>
            <label>
              Workspace Product Name
              <input
                value={form.productName}
                onChange={(event) => setForm({ ...form, productName: event.target.value })}
              />
            </label>
            <label>
              Workspace Logo URL
              <input
                placeholder="/institutions/ump-logo.png"
                value={form.logoUrl}
                onChange={(event) => setForm({ ...form, logoUrl: event.target.value })}
              />
            </label>
            {form.logoUrl ? (
              <div className="settings-logo-preview">
                <img alt={`${form.name || "Workspace"} logo preview`} src={form.logoUrl} />
              </div>
            ) : null}
            <button
              aria-busy={isSaving}
              className="gradient-button"
              disabled={isSaving || !form.name.trim() || !form.productName.trim()}
              type="submit"
            >
              <Save size={16} /> {isSaving ? "Saving Settings..." : "Save Settings"}
            </button>
          </form>
        </article>

        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Brand & Gamification</span>
              <h2>Operational defaults</h2>
            </div>
            <Palette size={22} />
          </div>
          <div className="settings-grid">
            <label className="setting-card">
              Primary Color
              <input
                type="color"
                value={form.primaryColor}
                onChange={(event) => setForm({ ...form, primaryColor: event.target.value })}
              />
            </label>
            <label className="setting-card">
              Accent Color
              <input
                type="color"
                value={form.accentColor}
                onChange={(event) => setForm({ ...form, accentColor: event.target.value })}
              />
            </label>
            <label className="setting-card">
              Max Cyber Chips
              <input
                min="1"
                max="20"
                type="number"
                value={form.maxCyberChips}
                onChange={(event) => setForm({ ...form, maxCyberChips: Number(event.target.value) })}
              />
            </label>
            <label className="setting-card">
              Regen Minutes
              <input
                min="5"
                max="240"
                type="number"
                value={form.cyberChipRegenMinutes}
                onChange={(event) => setForm({ ...form, cyberChipRegenMinutes: Number(event.target.value) })}
              />
            </label>
          </div>
          <div className="policy-callout">
            <Zap size={20} />
            <div>
              <strong>Workspace policy is data-backed.</strong>
              <span>Updates are saved to the database and audit logged for governance review.</span>
            </div>
          </div>
          <div className="settings-grid notification-settings-grid">
            <article className="setting-item">
              <Bell size={22} />
              <div>
                <strong>In-app notifications</strong>
                <span>Show content, quiz, simulation, and CyberAw3h content reminders in your management workspace.</span>
              </div>
              <input
                checked={preferences.notificationsInApp}
                type="checkbox"
                onChange={(event) => void savePreference({ notificationsInApp: event.target.checked })}
              />
            </article>
            <article className="setting-item">
              <Bell size={22} />
              <div>
                <strong>Email notifications</strong>
                <span>Receive important alerts and reminders to your institutional email.</span>
              </div>
              <input
                checked={preferences.notificationsEmail}
                type="checkbox"
                onChange={(event) => void savePreference({ notificationsEmail: event.target.checked })}
              />
            </article>
          </div>
        </article>
      </section>

      <section className="content-grid">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Single Sign-On</span>
              <h2>Microsoft Entra ID (Azure AD)</h2>
            </div>
            <KeyRound size={22} />
          </div>
          <p className="panel-copy">
            When SSO is configured and enabled, users imported with the Microsoft Entra provider will be redirected
            to Microsoft to authenticate. Your institution's Microsoft tenant handles passwords, MFA, and session
            expiry — CyberAw3h never stores or sees any passwords.
          </p>
          {ssoConfig ? (
            <div className="policy-callout">
              <Shield size={20} />
              <div>
                <strong>SSO is {ssoConfig.enabled ? "active" : "disabled"}</strong>
                <span>Provider: {ssoConfig.provider} — Client ID: {ssoConfig.azureClientId.slice(0, 8)}…</span>
                <span>
                  Client secret: {ssoConfig.hasClientSecret ? "configured" : "not set — Microsoft sign-in cannot complete without it"}
                </span>
              </div>
            </div>
          ) : (
            <div className="notice">No SSO configuration found. Enter your Azure App Registration details below.</div>
          )}
          {ssoNotice ? <div className="notice">{ssoNotice}</div> : null}
          <form className="form-stack" onSubmit={saveSsoConfig}>
            <label>
              Azure Tenant ID
              <input
                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                value={ssoForm.azureTenantId}
                onChange={(e) => setSsoForm({ ...ssoForm, azureTenantId: e.target.value })}
              />
              <small>Found in Azure Portal → Azure Active Directory → Overview → Tenant ID</small>
            </label>
            <label>
              Azure App Client ID
              <input
                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                value={ssoForm.azureClientId}
                onChange={(e) => setSsoForm({ ...ssoForm, azureClientId: e.target.value })}
              />
              <small>Found in Azure Portal → App Registrations → your app → Application (client) ID</small>
            </label>
            <label>
              Azure Client Secret
              <input
                placeholder={ssoConfig?.hasClientSecret ? "•••••••••••• (leave blank to keep current secret)" : "Paste the client secret value"}
                type="password"
                value={ssoForm.azureClientSecret}
                onChange={(e) => setSsoForm({ ...ssoForm, azureClientSecret: e.target.value })}
              />
              <small>Found in Azure Portal → App Registrations → your app → Certificates &amp; secrets → Client secrets</small>
            </label>
            <article className="setting-item">
              <Building2 size={22} />
              <div>
                <strong>Enable Microsoft SSO for this workspace</strong>
                <span>When enabled, MICROSOFT_ENTRA users will be redirected to Microsoft for authentication.</span>
              </div>
              <input
                checked={ssoForm.enabled}
                type="checkbox"
                onChange={(e) => setSsoForm({ ...ssoForm, enabled: e.target.checked })}
              />
            </article>
            <button
              className="gradient-button"
              disabled={
                isSavingSso ||
                !ssoForm.azureTenantId.trim() ||
                !ssoForm.azureClientId.trim() ||
                (!ssoConfig?.hasClientSecret && !ssoForm.azureClientSecret.trim())
              }
              type="submit"
            >
              <Save size={16} /> {isSavingSso ? "Saving SSO Config..." : "Save SSO Configuration"}
            </button>
          </form>
        </article>

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Threat Intelligence Feed</span>
              <h2>Workspace threat focus</h2>
            </div>
            <Shield size={22} />
          </div>
          <p className="panel-copy">
            Choose which threat topics appear first in the threat feed for your workspace users. All topics remain
            visible — preferred topics float to the top.
          </p>
          {threatNotice ? <div className="notice">{threatNotice}</div> : null}
          <form className="form-stack" onSubmit={saveThreatControls}>
            <article className="setting-item">
              <Shield size={22} />
              <div>
                <strong>Enable threat feed</strong>
                <span>Show the threat intelligence feed to users in this workspace.</span>
              </div>
              <input
                checked={threatControls.enabled}
                type="checkbox"
                onChange={(e) => setThreatControls({ ...threatControls, enabled: e.target.checked })}
              />
            </article>
            <div>
              <strong style={{ display: "block", marginBottom: "0.5rem" }}>Preferred topics</strong>
              <div className="tag-grid">
                {THREAT_TOPICS.map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    className={`tag-button ${threatControls.preferredTopics.includes(topic) ? "active" : ""}`}
                    onClick={() => togglePreferredTopic(topic)}
                  >
                    {topic}
                  </button>
                ))}
              </div>
            </div>
            <button className="gradient-button" disabled={isSavingThreat} type="submit">
              <Save size={16} /> {isSavingThreat ? "Saving..." : "Save Threat Controls"}
            </button>
          </form>
        </article>
      </section>

      <section className="content-grid">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Admin Communications</span>
              <h2>Send a workspace announcement</h2>
            </div>
            <Megaphone size={22} />
          </div>
          <p className="panel-copy">
            Compose an email announcement for your workspace. Messages are delivered via SMTP and recorded in the
            delivery log below — recipients who have opted out of email notifications are skipped automatically.
          </p>
          {announcementNotice ? <div className="notice">{announcementNotice}</div> : null}
          <form className="form-stack" onSubmit={submitAnnouncement}>
            <label>
              Audience
              <select
                value={announcementForm.audience}
                onChange={(e) =>
                  setAnnouncementForm({ ...announcementForm, audience: e.target.value as AnnouncementAudience })
                }
              >
                <option value="all">Everyone in the workspace</option>
                <option value="admins">Admins &amp; department managers</option>
                <option value="learners">Learners</option>
              </select>
            </label>
            <label>
              Email subject
              <input
                placeholder="e.g. New phishing simulation launching this week"
                value={announcementForm.subject}
                onChange={(e) => setAnnouncementForm({ ...announcementForm, subject: e.target.value })}
              />
            </label>
            <label>
              Heading
              <input
                placeholder="e.g. A quick update from your security team"
                value={announcementForm.heading}
                onChange={(e) => setAnnouncementForm({ ...announcementForm, heading: e.target.value })}
              />
            </label>
            <label>
              Message
              <textarea
                placeholder="Write the announcement body. Plain text and basic punctuation only."
                rows={5}
                value={announcementForm.body}
                onChange={(e) => setAnnouncementForm({ ...announcementForm, body: e.target.value })}
              />
            </label>
            <label>
              Call-to-action label (optional)
              <input
                placeholder="e.g. Open CyberAw3h"
                value={announcementForm.ctaLabel}
                onChange={(e) => setAnnouncementForm({ ...announcementForm, ctaLabel: e.target.value })}
              />
            </label>
            <label>
              Call-to-action link (optional)
              <input
                placeholder="https://"
                value={announcementForm.ctaUrl}
                onChange={(e) => setAnnouncementForm({ ...announcementForm, ctaUrl: e.target.value })}
              />
            </label>
            <button
              className="gradient-button"
              disabled={
                isSendingAnnouncement ||
                announcementForm.subject.trim().length < 3 ||
                announcementForm.heading.trim().length < 3 ||
                announcementForm.body.trim().length < 10
              }
              type="submit"
            >
              <Send size={16} /> {isSendingAnnouncement ? "Sending..." : "Send Announcement"}
            </button>
          </form>
        </article>

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Admin Communications</span>
              <h2>Weekly workspace digest</h2>
            </div>
            <Mail size={22} />
          </div>
          <p className="panel-copy">
            Send a summary email to admins and department managers covering active campaigns, training completions,
            overdue assignments, and the top threat to brief teams on this week.
          </p>
          {digestNotice ? <div className="notice">{digestNotice}</div> : null}
          <button className="gradient-button" disabled={isSendingDigest} onClick={triggerWeeklyDigest} type="button">
            <Send size={16} /> {isSendingDigest ? "Sending digest..." : "Send Weekly Digest Now"}
          </button>
        </article>

        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Admin Communications</span>
              <h2>Email delivery log</h2>
            </div>
            <History size={22} />
          </div>
          <p className="panel-copy">
            The most recent emails CyberAw3h has attempted to send for this workspace, including announcements,
            digests, and notification emails. Status reflects whether SMTP delivery succeeded, failed, or was skipped
            by the {" "}
            <code>EMAIL_DELIVERY_ENABLED</code> safety switch.
          </p>
          {deliveriesNotice ? <div className="notice">{deliveriesNotice}</div> : null}
          <div className="module-list">
            {deliveries.length === 0 ? (
              <p className="panel-copy">No email deliveries recorded for this workspace yet.</p>
            ) : (
              deliveries.map((delivery) => (
                <div className="content-module-row" key={delivery.id}>
                  <div>
                    <strong>{delivery.subject}</strong>
                    <span>
                      To {delivery.toEmail} — {delivery.template.replace(/_/g, " ")}
                    </span>
                    <p>{new Date(delivery.sentAt ?? delivery.createdAt).toLocaleString("en-ZA")}</p>
                  </div>
                  <div className="content-module-meta">
                    <span
                      className={`status-pill ${
                        delivery.status === "SENT"
                          ? "success"
                          : delivery.status === "FAILED"
                            ? "danger"
                            : "warning"
                      }`}
                    >
                      {delivery.status.replace(/_/g, " ")}
                    </span>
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
