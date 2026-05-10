import { BarChart3, Gamepad2, Gauge, Moon, ShieldCheck, Store, Sun } from "lucide-react";
import { type Theme } from "../types";

export function PublicLanding({
  onNavigate,
  theme,
  onToggleTheme
}: {
  onNavigate: (path: string) => void;
  theme: Theme;
  onToggleTheme: () => void;
}) {
  return (
    <main className="public-page">
      <nav className="public-nav">
        <div className="brand-row compact-brand">
          <span className="logo-box">
            <ShieldCheck size={22} />
          </span>
          <strong>CyberAw3h</strong>
        </div>
        <div className="public-actions">
          <button className="icon-text-button" type="button" onClick={onToggleTheme}>
            {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
            {theme === "light" ? "Dark" : "Light"}
          </button>
          <button className="gradient-button compact-button" type="button" onClick={() => onNavigate("/login")}>
            Institutional sign in
          </button>
        </div>
      </nav>

      <section className="public-hero">
        <div>
          <span className="kicker">Adaptive Cybersecurity Awareness</span>
          <h1>Training, game behavior, and risk intelligence in one institutional platform.</h1>
          <p>
            CyberAw3h helps institutions provision users, assign awareness content, measure risk,
            run simulations, and use gamified learning to improve security behavior.
          </p>
          <div className="hero-actions">
            <button className="gradient-button" type="button" onClick={() => onNavigate("/login")}>
              Continue with institutional credentials
            </button>
            <span>Users are provisioned by their institution. No public self-registration.</span>
          </div>
        </div>
        <div className="public-snapshot" aria-label="CyberAw3h system summary">
          <div>
            <Gauge size={22} />
            <span>Risk scoring</span>
            <strong>Adaptive</strong>
          </div>
          <div>
            <Store size={22} />
            <span>CyberModStore</span>
            <strong>Curated</strong>
          </div>
          <div>
            <Gamepad2 size={22} />
            <span>Cyber Chips</span>
            <strong>Game-ready</strong>
          </div>
          <div>
            <BarChart3 size={22} />
            <span>Analytics</span>
            <strong>Tenant-aware</strong>
          </div>
        </div>
      </section>
    </main>
  );
}
