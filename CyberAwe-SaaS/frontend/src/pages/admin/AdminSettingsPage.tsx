import { type ChangeEvent, type FormEvent, useEffect, useState } from "react";
import { Bell, Building2, History, KeyRound, Mail, Megaphone, Palette, Save, Send, Settings, Shield, UploadCloud, Zap } from "lucide-react";
import {
  type AnnouncementAudience,
  type EmailDelivery,
  type InstitutionSettings,
  type SsoConfig,
  type TenantSector,
  type UserPreferences,
  getEmailDeliveries,
  getInstitutionSettings,
  getMicrosoftAdminConsentUrl,
  getSsoConfig,
  getThreatFeedControls,
  getUserPreferences,
  sendAnnouncement,
  sendWeeklyDigest,
  updateInstitutionSettings,
  updateSsoConfig,
  updateThreatFeedControls,
  updateUserPreferences,
  uploadCertificateSignature,
  uploadCurrentTenantLogo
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
    sector: "HIGHER_EDUCATION" as TenantSector,
    productName: "CyberAw3h",
    logoUrl: "",
    primaryColor: "#2563eb",
    accentColor: "#7c3aed",
    maxCyberChips: 5,
    cyberChipRegenMinutes: 30,
    signerName: "",
    signerTitle: "",
    cosignerName: "",
    cosignerTitle: ""
  });
  const [ssoForm, setSsoForm] = useState({ enabled: true });
  const [isConnectingMicrosoft, setIsConnectingMicrosoft] = useState(false);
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
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [isUploadingSignature, setIsUploadingSignature] = useState(false);
  const [signatureUrl, setSignatureUrl] = useState<string | null>(null);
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
          sector: institution.sector,
          productName: institution.branding?.productName ?? "CyberAw3h",
          logoUrl: institution.branding?.logoUrl ?? "",
          primaryColor: institution.branding?.primaryColor ?? "#2563eb",
          accentColor: institution.branding?.accentColor ?? "#7c3aed",
          maxCyberChips: institution.maxCyberChips,
          cyberChipRegenMinutes: institution.cyberChipRegenMinutes,
          signerName: institution.branding?.signerName ?? "",
          signerTitle: institution.branding?.signerTitle ?? "",
          cosignerName: institution.branding?.cosignerName ?? "",
          cosignerTitle: institution.branding?.cosignerTitle ?? ""
        });
        setSignatureUrl(institution.branding?.signatureUrl ?? null);
      })
      .catch((error: Error) => setNotice(error.message));

    getUserPreferences(token)
      .then((response) => setPreferences(response.preferences))
      .catch((error: Error) => setNotice(error.message));

    getSsoConfig(token)
      .then((response) => {
        setSsoConfig(response.config);
        if (response.config) {
          setSsoForm({ enabled: response.config.enabled });
        }
      })
      .catch(() => {});

    getThreatFeedControls(token)
      .then((response) => setThreatControls(response.controls))
      .catch(() => {});

    refreshDeliveries();
  }, [token]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const consentResult = params.get("ssoConsent");
    if (!consentResult) return;

    if (consentResult === "success") {
      setSsoNotice("Microsoft 365 connected. SSO is now enabled for this workspace.");
      getSsoConfig(token)
        .then((response) => {
          setSsoConfig(response.config);
          if (response.config) setSsoForm({ enabled: response.config.enabled });
        })
        .catch(() => {});
    } else {
      setSsoNotice(params.get("reason") ?? "Connecting Microsoft 365 did not complete. Please try again.");
    }

    params.delete("ssoConsent");
    params.delete("reason");
    const query = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
  }, [token]);

  async function connectMicrosoft() {
    setSsoNotice("");
    setIsConnectingMicrosoft(true);
    try {
      const response = await getMicrosoftAdminConsentUrl(token);
      window.location.href = response.url;
    } catch (error) {
      setSsoNotice(error instanceof Error ? error.message : "Unable to start the Microsoft connection.");
      setIsConnectingMicrosoft(false);
    }
  }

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

  async function handleLogoFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setNotice("");
    setIsUploadingLogo(true);

    try {
      const { branding } = await uploadCurrentTenantLogo(token, file);
      setForm((current) => ({ ...current, logoUrl: branding.logoUrl ?? "" }));
      setNotice("Logo uploaded and saved.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to upload logo right now.");
    } finally {
      setIsUploadingLogo(false);
    }
  }

  async function handleSignatureFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setNotice("");
    setIsUploadingSignature(true);

    try {
      const { branding } = await uploadCertificateSignature(token, file);
      setSignatureUrl(branding.signatureUrl ?? null);
      setNotice("Signature uploaded and saved.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to upload signature right now.");
    } finally {
      setIsUploadingSignature(false);
    }
  }

  async function saveSsoConfig(event: FormEvent) {
    event.preventDefault();
    setSsoNotice("");
    setIsSavingSso(true);
    try {
      const response = await updateSsoConfig(token, ssoForm);
      setSsoConfig(response.config);
      setSsoNotice(response.config.enabled ? "Microsoft SSO is now enabled." : "Microsoft SSO is now disabled.");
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
              Organization Type
              <select
                value={form.sector}
                onChange={(event) => setForm({ ...form, sector: event.target.value as TenantSector })}
              >
                <option value="HIGHER_EDUCATION">Higher Education</option>
                <option value="FINANCIAL_SERVICES">Financial Services</option>
                <option value="HEALTHCARE">Healthcare</option>
                <option value="GOVERNMENT">Government</option>
                <option value="CORPORATE">Corporate</option>
                <option value="OTHER">Other</option>
              </select>
              <small>Controls which people-category options (Student, Lecturer, etc.) make sense to offer under People.</small>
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
            <label>
              <UploadCloud size={14} /> Or upload a logo file (PNG, JPEG, or WebP, up to 2MB)
              {isUploadingLogo ? " — uploading..." : ""}
              <input
                accept="image/png,image/jpeg,image/webp"
                disabled={isUploadingLogo}
                id="workspace-logo-file"
                onChange={handleLogoFile}
                type="file"
              />
            </label>
            {form.logoUrl ? (
              <div className="settings-logo-preview">
                <img alt={`${form.name || "Workspace"} logo preview`} src={form.logoUrl} />
              </div>
            ) : null}

            <div className="form-divider">
              <span>Certificate signatories</span>
              <small>Shown on every Certificate of Achievement issued to your learners.</small>
            </div>
            <label>
              Signer name
              <input
                placeholder="Defaults to whichever admin clicks Issue Certificates"
                value={form.signerName}
                onChange={(event) => setForm({ ...form, signerName: event.target.value })}
              />
            </label>
            <label>
              Signer title
              <input
                placeholder="Tenant Administrator"
                value={form.signerTitle}
                onChange={(event) => setForm({ ...form, signerTitle: event.target.value })}
              />
            </label>
            <label>
              <UploadCloud size={14} /> Upload your signature (PNG or JPEG, up to 2MB)
              {isUploadingSignature ? " — uploading..." : ""}
              <input
                accept="image/png,image/jpeg"
                disabled={isUploadingSignature}
                id="certificate-signature-file"
                onChange={handleSignatureFile}
                type="file"
              />
            </label>
            {signatureUrl ? (
              <div className="settings-logo-preview">
                <img alt="Uploaded signature preview" src={signatureUrl} />
              </div>
            ) : null}
            <label>
              Co-signer name
              <input
                placeholder="CyberAw3h Certification Team"
                value={form.cosignerName}
                onChange={(event) => setForm({ ...form, cosignerName: event.target.value })}
              />
              <small>Rendered in a script font on the certificate - no image needed for this signatory.</small>
            </label>
            <label>
              Co-signer title
              <input
                placeholder="Issued on behalf of the CyberAw3h Platform"
                value={form.cosignerTitle}
                onChange={(event) => setForm({ ...form, cosignerTitle: event.target.value })}
              />
            </label>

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
            CyberAw3h signs your organization in through its own Microsoft-registered app — there's nothing to
            register or configure on your side. Click connect, sign in as a Microsoft 365 admin, and approve the
            request once. Your organization's Microsoft tenant handles passwords, MFA, and session expiry —
            CyberAw3h never stores or sees any passwords.
          </p>
          {ssoConfig ? (
            <div className="policy-callout">
              <Shield size={20} />
              <div>
                <strong>SSO is {ssoConfig.enabled ? "active" : "disabled"}</strong>
                <span>Connected Microsoft tenant: {ssoConfig.azureTenantId}</span>
              </div>
            </div>
          ) : (
            <div className="notice">Not connected yet. Connect Microsoft 365 below to enable SSO for this workspace.</div>
          )}
          {ssoNotice ? <div className="notice">{ssoNotice}</div> : null}
          <div className="form-stack">
            <button
              className="gradient-button"
              disabled={isConnectingMicrosoft}
              onClick={connectMicrosoft}
              type="button"
            >
              <Building2 size={16} />{" "}
              {isConnectingMicrosoft ? "Redirecting to Microsoft..." : ssoConfig ? "Reconnect Microsoft 365" : "Connect Microsoft 365"}
            </button>
            {ssoConfig ? (
              <form className="form-stack" onSubmit={saveSsoConfig}>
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
                <button className="gradient-button" disabled={isSavingSso} type="submit">
                  <Save size={16} /> {isSavingSso ? "Saving..." : "Save"}
                </button>
              </form>
            ) : null}
          </div>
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
            Compose an email announcement for your workspace. Messages are delivered via Brevo and recorded in the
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
            digests, and notification emails. Status reflects whether Brevo delivery succeeded, failed, or was skipped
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
