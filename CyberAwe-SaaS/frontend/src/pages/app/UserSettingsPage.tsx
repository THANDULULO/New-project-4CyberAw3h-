import { Activity, Bell, LockKeyhole, Moon, ShieldCheck, Volume2 } from "lucide-react";
import { type LoginResponse } from "../../lib/api";
import { PageHeader } from "../shared/PageHeader";

export function UserSettingsPage({ session }: { session: LoginResponse }) {
  const settings = [
    { icon: Moon, title: "Appearance", detail: "Light or dark mode is already available from the sidebar.", enabled: true },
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
