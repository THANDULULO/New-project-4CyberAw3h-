import { Activity, Bell, LockKeyhole, Moon, ShieldCheck, Sun, Volume2 } from "lucide-react";
import { type LoginResponse } from "../../lib/api";
import { PageHeader } from "../shared/PageHeader";
import { type Theme } from "../types";

export function UserSettingsPage({
  session,
  theme,
  onToggleTheme
}: {
  session: LoginResponse;
  theme: Theme;
  onToggleTheme: () => void;
}) {
  const settings = [
    { icon: Bell, title: "Notifications", detail: "Control training reminders, simulation alerts, and campaign nudges.", enabled: true },
    { icon: Volume2, title: "Game sound", detail: "Enable or disable sound effects and game music.", enabled: true },
    { icon: Activity, title: "Reduced motion", detail: "Reduce movement-heavy effects for accessibility.", enabled: false },
    { icon: LockKeyhole, title: "Account security", detail: `Signed in as ${session.user.email}.`, enabled: true },
    { icon: ShieldCheck, title: "Privacy", detail: "Review how risk and progress signals are used inside your institution.", enabled: true }
  ];

  return (
    <>
      <PageHeader
        eyebrow="Personal Settings"
        title="Tailor CyberAw3h to your needs"
        description="These preferences affect the personal app experience without changing tenant-wide admin settings."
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
      </section>
      <section className="settings-grid">
        {settings.map(({ icon: Icon, title, detail, enabled }) => (
          <article className="setting-item" key={title}>
            <Icon size={22} />
            <div>
              <strong>{title}</strong>
              <span>{detail}</span>
            </div>
            <input type="checkbox" defaultChecked={enabled} />
          </article>
        ))}
      </section>
    </>
  );
}
