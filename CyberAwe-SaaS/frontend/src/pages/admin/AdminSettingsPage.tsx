import { type FormEvent, useEffect, useState } from "react";
import { Bell, Palette, Save, Settings, Zap } from "lucide-react";
import {
  type InstitutionSettings,
  type UserPreferences,
  getInstitutionSettings,
  getUserPreferences,
  updateInstitutionSettings,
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

export function AdminSettingsPage({ token }: { token: string }) {
  const [settings, setSettings] = useState<InstitutionSettings | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences>(defaultPreferences);
  const [form, setForm] = useState({
    name: "",
    productName: "CyberAw3h",
    logoUrl: "",
    primaryColor: "#2563eb",
    accentColor: "#7c3aed",
    maxCyberChips: 5,
    cyberChipRegenMinutes: 30
  });
  const [notice, setNotice] = useState("");
  const [isSaving, setIsSaving] = useState(false);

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
  }, [token]);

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
        title="Identity, branding, and game policy"
        description="These settings define how this workspace appears after login and how Cyber Chips behave for its users."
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
                onChange={(event) =>
                  setForm({ ...form, maxCyberChips: Number(event.target.value) })
                }
              />
            </label>
            <label className="setting-card">
              Regen Minutes
              <input
                min="5"
                max="240"
                type="number"
                value={form.cyberChipRegenMinutes}
                onChange={(event) =>
                  setForm({ ...form, cyberChipRegenMinutes: Number(event.target.value) })
                }
              />
            </label>
          </div>
          <div className="policy-callout">
            <Zap size={20} />
            <div>
              <strong>Workspace policy is now data-backed.</strong>
              <span>
                Updates are saved to the database and audit logged for governance review.
              </span>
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
                <span>Keep this preference ready for the email delivery worker.</span>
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
    </>
  );
}
