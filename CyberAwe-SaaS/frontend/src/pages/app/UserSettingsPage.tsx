import { useEffect, useState } from "react";
import { Activity, Bell, LockKeyhole, Moon, ShieldCheck, Sun, Volume2 } from "lucide-react";
import {
  type LoginResponse,
  type UserPreferences,
  getUserPreferences,
  updateUserPreferences
} from "../../lib/api";
import { PageHeader } from "../shared/PageHeader";
import { type Theme } from "../types";

const defaultPreferences: UserPreferences = {
  theme: "system",
  notificationsEmail: true,
  notificationsInApp: true,
  soundEnabled: true,
  musicEnabled: true,
  reducedMotion: false,
  language: "en"
};

export function UserSettingsPage({
  session,
  theme,
  onToggleTheme
}: {
  session: LoginResponse;
  theme: Theme;
  onToggleTheme: () => void;
}) {
  const [preferences, setPreferences] = useState<UserPreferences>(
    session.user.preferences ?? defaultPreferences
  );
  const [notice, setNotice] = useState("");

  useEffect(() => {
    getUserPreferences(session.accessToken)
      .then((response) => setPreferences(response.preferences))
      .catch((error: Error) => setNotice(error.message));
  }, [session.accessToken]);

  async function savePreference(update: Partial<UserPreferences>) {
    setNotice("");
    const optimisticPreferences = { ...preferences, ...update };
    setPreferences(optimisticPreferences);

    try {
      const response = await updateUserPreferences(session.accessToken, update);
      setPreferences(response.preferences);
      setNotice("Settings saved.");
    } catch (error) {
      setPreferences(preferences);
      setNotice(error instanceof Error ? error.message : "Settings could not be saved.");
    }
  }

  const settings: Array<{
    icon: typeof Bell;
    title: string;
    detail: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
  }> = [
    {
      icon: Bell,
      title: "Email notifications",
      detail: "Keep email reminders enabled for quiz due dates, simulation nudges, and assigned content.",
      checked: preferences.notificationsEmail,
      onChange: (checked) => void savePreference({ notificationsEmail: checked })
    },
    {
      icon: Bell,
      title: "In-app notifications",
      detail: "Show quiz, training, simulation, and newly pushed content reminders inside CyberAw3h.",
      checked: preferences.notificationsInApp,
      onChange: (checked) => void savePreference({ notificationsInApp: checked })
    },
    {
      icon: Volume2,
      title: "Game sound",
      detail: "Enable or disable game sound effects.",
      checked: preferences.soundEnabled,
      onChange: (checked) => void savePreference({ soundEnabled: checked })
    },
    {
      icon: Volume2,
      title: "Game music",
      detail: "Enable or disable game background music.",
      checked: preferences.musicEnabled,
      onChange: (checked) => void savePreference({ musicEnabled: checked })
    },
    {
      icon: Activity,
      title: "Reduced motion",
      detail: "Reduce movement-heavy effects for accessibility.",
      checked: preferences.reducedMotion,
      onChange: (checked) => void savePreference({ reducedMotion: checked })
    }
  ];

  return (
    <>
      <PageHeader
        eyebrow="Personal Settings"
        title="Tailor CyberAw3h to your needs"
        description="These preferences affect the personal app experience without changing workspace-wide management settings."
      />
      <section className="settings-grid settings-featured">
        <article className="setting-item">
          {theme === "light" ? <Sun size={22} /> : <Moon size={22} />}
          <div>
            <strong>Appearance</strong>
            <span>Current mode: {theme === "light" ? "Light" : "Dark"}. Change it here as a personal preference.</span>
          </div>
          <button className="secondary-action" type="button" onClick={onToggleTheme}>
            Switch to {theme === "light" ? "dark" : "light"}
          </button>
        </article>
        <article className="setting-item">
          <ShieldCheck size={22} />
          <div>
            <strong>Privacy</strong>
            <span>Risk and progress signals stay scoped to your institution and authorized reporting roles.</span>
          </div>
        </article>
      </section>
      {notice ? <div className="notice">{notice}</div> : null}
      <section className="settings-grid">
        {settings.map(({ icon: Icon, title, detail, checked, onChange }) => (
          <article className="setting-item" key={title}>
            <Icon size={22} />
            <div>
              <strong>{title}</strong>
              <span>{detail}</span>
            </div>
            <input
              checked={checked}
              type="checkbox"
              onChange={(event) => onChange(event.target.checked)}
            />
          </article>
        ))}
        <article className="setting-item">
          <LockKeyhole size={22} />
          <div>
            <strong>Account security</strong>
            <span>Signed in as {session.user.email}.</span>
          </div>
        </article>
      </section>
    </>
  );
}
