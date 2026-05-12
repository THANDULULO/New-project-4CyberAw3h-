import {
  BarChart3,
  Brain,
  Gamepad2,
  GraduationCap,
  LockKeyhole,
  ShieldCheck,
  Siren,
  Store,
  UserRoundCog
} from "lucide-react";
import { type Theme } from "../types";

export function PublicLanding({
  onNavigate
}: {
  onNavigate: (path: string) => void;
  theme: Theme;
  onToggleTheme: () => void;
}) {
  return (
    <main className="marketing-page">
      <header className="marketing-header">
        <div className="marketing-header-inner">
          <button className="marketing-brand" onClick={() => onNavigate("/")} type="button">
            <span className="logo-box">
              <ShieldCheck size={22} />
            </span>
            <strong>CyberAw3h</strong>
          </button>

          <nav className="marketing-nav" aria-label="CyberAw3h sections">
            <a href="#platform">Platform</a>
            <a href="#game">Game</a>
            <a href="#training">Training</a>
            <a href="#analytics">Analytics</a>
          </nav>

          <button className="marketing-signin" type="button" onClick={() => onNavigate("/login")}>
            Access portal
          </button>
        </div>
      </header>

      <section className="marketing-hero">
        <div className="hero-copy">
          <span className="hero-pill">
            <span />
            Cybersecurity Platform Live
          </span>
          <h1>
            Your institution's <strong>human firewall</strong>, trained through play.
          </h1>
          <p>
            CyberAw3h combines institutional access, adaptive training, phishing simulations,
            CyberModStore content, analytics, and a playable cyber game into one awareness platform.
          </p>

          <div className="hero-actions-row">
            <button className="gradient-button" type="button" onClick={() => onNavigate("/login?portal=user")}>
              User access
            </button>
            <button className="hero-secondary-button" type="button" onClick={() => onNavigate("/login?portal=institution")}>
              Institution admin
            </button>
          </div>
        </div>

        <div className="hero-visual" id="platform">
          <div className="hero-visual-bg" />
          <div className="hero-visual-content">
            <span className="hero-visual-badge">
              <LockKeyhole size={16} />
              Real-time awareness defense
            </span>
            <h2>Secure people. Strengthen behavior.</h2>
            <p>
              Every quiz, simulation, game stage, and campaign becomes measurable evidence for
              institutional cyber risk improvement.
            </p>
          </div>
          <div className="hero-orbit-card">
            <BarChart3 size={22} />
            <div>
              <strong>Behavioral analytics</strong>
              <span>Risk, progress, and engagement signals</span>
            </div>
          </div>
        </div>
      </section>

      <section className="marketing-modules" id="training">
        <div className="section-heading">
          <span className="kicker">Security Modules</span>
          <h2>A complete awareness ecosystem</h2>
          <p>
            The platform separates system administration, institution administration, and user
            learning while keeping the experience polished and role-aware.
          </p>
        </div>

        <div className="module-showcase">
          <article className="showcase-card large-card">
            <GraduationCap size={32} />
            <h3>Adaptive Training</h3>
            <p>Assigned learning, quizzes, weak-topic capture, and future AI-generated practice.</p>
          </article>
          <article className="showcase-card wide-card" id="game">
            <Gamepad2 size={32} />
            <h3>Cyber Chips Game</h3>
            <p>Phaser-powered stages, Cyber Chips, XP, stars, progression, and behavioral evidence.</p>
          </article>
          <article className="showcase-card">
            <Store size={28} />
            <h3>CyberModStore</h3>
            <p>CyberAw3h-curated content that institutions can extract, tailor, and assign.</p>
          </article>
          <article className="showcase-card">
            <Siren size={28} />
            <h3>Simulations</h3>
            <p>Phishing and social-engineering exercises for realistic readiness.</p>
          </article>
          <article className="showcase-card" id="analytics">
            <Brain size={28} />
            <h3>Risk Intelligence</h3>
            <p>Quiz and game evidence becomes the foundation for adaptive recommendations.</p>
          </article>
          <article className="showcase-card">
            <UserRoundCog size={28} />
            <h3>Role-Aware Access</h3>
            <p>CyberAw3h admins, institution admins, and users each get their own workspace.</p>
          </article>
        </div>
      </section>
    </main>
  );
}
