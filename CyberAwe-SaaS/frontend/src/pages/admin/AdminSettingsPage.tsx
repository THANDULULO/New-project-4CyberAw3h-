import { type FormEvent, useEffect, useState } from "react";
import { Palette, Save, Settings, Zap } from "lucide-react";
import {
  type InstitutionSettings,
  getInstitutionSettings,
  updateInstitutionSettings
} from "../../lib/api";
import { PageHeader } from "../shared/PageHeader";

export function AdminSettingsPage({ token }: { token: string }) {
  const [settings, setSettings] = useState<InstitutionSettings | null>(null);
  const [form, setForm] = useState({
    name: "",
    productName: "CyberAw3h",
    primaryColor: "#2563eb",
    accentColor: "#7c3aed",
    maxCyberChips: 5,
    cyberChipRegenMinutes: 30
  });
  const [notice, setNotice] = useState("");

  useEffect(() => {
    getInstitutionSettings(token)
      .then((response) => {
        const institution = response.institution;
        setSettings(institution);
        setForm({
          name: institution.name,
          productName: institution.branding?.productName ?? "CyberAw3h",
          primaryColor: institution.branding?.primaryColor ?? "#2563eb",
          accentColor: institution.branding?.accentColor ?? "#7c3aed",
          maxCyberChips: institution.maxCyberChips,
          cyberChipRegenMinutes: institution.cyberChipRegenMinutes
        });
      })
      .catch((error: Error) => setNotice(error.message));
  }, [token]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const response = await updateInstitutionSettings(token, form);
    setSettings(response.institution);
    setNotice("Institution settings saved.");
  }

  return (
    <>
      <PageHeader
        eyebrow="Institution Controls"
        title="Identity, branding, and game policy"
        description="These settings define how this institution appears after login and how Cyber Chips behave for its users."
      />

      {notice ? <div className="notice">{notice}</div> : null}

      <section className="content-grid">
        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Institution Identity</span>
              <h2>{settings?.slug.toUpperCase() ?? "Institution ID"}</h2>
            </div>
            <Settings size={22} />
          </div>
          <form className="form-stack" onSubmit={submit}>
            <label>
              Institution Name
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
            <button className="gradient-button" type="submit">
              <Save size={16} /> Save Settings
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
              <strong>Institution policy is now data-backed.</strong>
              <span>
                Updates are saved to the database and audit logged for governance review.
              </span>
            </div>
          </div>
        </article>
      </section>
    </>
  );
}
