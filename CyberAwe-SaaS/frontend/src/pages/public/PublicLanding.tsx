import {
  BarChart3,
  Brain,
  FileCheck2,
  Gamepad2,
  GraduationCap,
  LockKeyhole,
  Mail,
  MessageCircle,
  Shield,
  ShieldCheck,
  Siren,
  Store,
  UserRoundCog,
  UsersRound
} from "lucide-react";
import { type Theme } from "../types";

const heroImage =
  "https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&w=1600&q=80";
const riskImage =
  "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1200&q=80";

export function PublicLanding({
  onNavigate
}: {
  onNavigate: (path: string) => void;
  theme: Theme;
  onToggleTheme: () => void;
}) {
  return (
    <main className="marketing-page product-landing">
      <header className="marketing-header">
        <div className="marketing-header-inner">
          <button className="marketing-brand" onClick={() => onNavigate("/")} type="button">
            <span className="logo-box">
              <img alt="" className="brand-mark" src="/cyberaw3h-mark.svg" />
            </span>
            <strong>CyberAw3h</strong>
          </button>

          <nav className="marketing-nav" aria-label="CyberAw3h sections">
            <a className="is-active" href="#home">Home</a>
            <a href="#modules">Modules</a>
            <a href="#game">Game</a>
            <a href="#risk">Risk Meter</a>
            <a href="#about">About</a>
            <a href="#trust">Trust</a>
            <a href="#access">Access</a>
          </nav>

          <button className="marketing-signin" type="button" onClick={() => onNavigate("/login?portal=institution")}>
            Institution sign in
          </button>
        </div>
      </header>

      <section className="product-hero" id="home">
        <div className="product-hero-copy">
          <span className="hero-pill">
            <span />
            Cybersecurity Platform Live
          </span>
          <h1>
            Your institution's <strong>human firewall</strong>
          </h1>
          <p>
            CyberAw3h turns training, phishing simulations, game behavior, CyberModStore
            content, and reporting evidence into one adaptive cybersecurity awareness platform.
          </p>

          <div className="hero-actions-row">
            <button className="gradient-button" type="button" onClick={() => onNavigate("/login?portal=institution")}>
              Enter institution ID
            </button>
            <button className="hero-secondary-button" type="button" onClick={() => onNavigate("/login?portal=user")}>
              View user workspace
            </button>
          </div>
        </div>

        <div className="product-visual-shell">
          <div className="product-visual">
            <img alt="Cybersecurity dashboard with network monitoring" src={heroImage} />
            <div className="product-visual-overlay" />
            <div className="product-visual-content">
              <span className="hero-visual-badge">
                <LockKeyhole size={16} />
                Real-time awareness defense
              </span>
              <h2>Secure people. Strengthen behavior.</h2>
              <p>
                Every quiz, simulation, Cyber Chips game stage, and campaign becomes measurable
                evidence for institutional cyber risk improvement.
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
        </div>
      </section>

      <section className="marketing-modules" id="modules">
        <div className="section-heading">
          <span className="kicker">Security Modules</span>
          <h2>A complete awareness ecosystem</h2>
          <p>
            The platform separates CyberAw3h ownership, institution administration, and member
            workspaces while keeping every workflow connected to evidence and risk.
          </p>
        </div>

        <div className="module-showcase">
          <article className="showcase-card large-card">
            <FileCheck2 size={34} />
            <h3>Assessment Engine</h3>
            <p>Baseline questions map user risk by topic so learning can start from the right place.</p>
          </article>
          <article className="showcase-card wide-card">
            <GraduationCap size={34} />
            <h3>Adaptive Training</h3>
            <p>Assigned modules, quizzes, weak-topic capture, and tailored remediation for real users.</p>
          </article>
          <article className="showcase-card" id="game">
            <Gamepad2 size={30} />
            <h3>Cyber Chips Game</h3>
            <p>Playable stages, XP, stars, chip economy, and behavior signals that feed risk insights.</p>
          </article>
          <article className="showcase-card">
            <Siren size={30} />
            <h3>Simulations</h3>
            <p>Phishing and social-engineering exercises for realistic readiness.</p>
          </article>
          <article className="showcase-card">
            <Store size={30} />
            <h3>CyberModStore</h3>
            <p>Reviewed CyberAw3h content that institution admins can extract, tailor, and assign.</p>
          </article>
          <article className="showcase-card">
            <Brain size={30} />
            <h3>Threat Pulse</h3>
            <p>Threat context, highest-risk topics, and recommended next actions in one member view.</p>
          </article>
          <article className="showcase-card">
            <UserRoundCog size={30} />
            <h3>Role-Aware Access</h3>
            <p>CyberAw3h platform, institution admin, and member workspaces each get the right navigation.</p>
          </article>
        </div>
      </section>

      <section className="risk-meter-section" id="risk">
        <div className="risk-meter-card">
          <div className="risk-meter-accent" />
          <div className="risk-meter-content">
            <div className="risk-copy">
              <span className="kicker">Risk Intelligence</span>
              <h2>Measure what matters</h2>
              <p>
                CyberAw3h combines assessment results, quiz attempts, simulations, and game outcomes
                into a practical view of human risk across departments and roles.
              </p>
              <div className="risk-bars" aria-label="Institutional risk profile">
                <div className="risk-bars-header">
                  <strong>Institution Risk Profile</strong>
                  <span>Low-Medium</span>
                </div>
                <div className="risk-segments">
                  <span className="filled" />
                  <span className="filled" />
                  <span className="filled" />
                  <span className="soft" />
                  <span />
                  <span />
                  <span />
                  <span />
                </div>
              </div>
              <div className="risk-stats">
                <div>
                  <strong>94%</strong>
                  <span>Policy completion</span>
                </div>
                <div>
                  <strong>12</strong>
                  <span>Open evidence items</span>
                </div>
              </div>
            </div>

            <div className="risk-image">
              <img alt="Security team reviewing a digital risk dashboard" src={riskImage} />
              <div>
                <Shield size={18} />
                <span>Threat blocked</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="about-us-section" id="about">
        <div className="section-heading">
          <span className="kicker">About CyberAw3h</span>
          <h2>Built for institutions that want measurable human-risk reduction</h2>
          <p>
            CyberAw3h is a multi-institution security awareness platform designed around adaptive
            learning, realistic simulations, game-based behavior signals, and executive-grade evidence.
          </p>
        </div>

        <div className="about-grid">
          <article>
            <UsersRound size={30} />
            <h3>People-first security</h3>
            <p>
              The platform treats every institution member as part of the defense system, with role-aware
              training paths for students, lecturers, staff, managers, technical teams, and auditors.
            </p>
          </article>
          <article>
            <Brain size={30} />
            <h3>Adaptive by design</h3>
            <p>
              Assessments, quizzes, simulations, and Cyber Chips game sessions all become signals
              that help the next learning action match the user’s actual risk.
            </p>
          </article>
          <article>
            <FileCheck2 size={30} />
            <h3>Evidence for leaders</h3>
            <p>
              Institution admins get risk, completion, audit, and campaign reports they can export
              for governance meetings and security-program reviews.
            </p>
          </article>
        </div>
      </section>

      <section className="trust-section" id="trust">
        <div>
          <span className="kicker">Trust and Readiness</span>
          <h2>Enterprise expectations, startup speed</h2>
          <p>
            CyberAw3h is structured for tenant isolation, role-based access, institution-specific
            branding, auditable admin actions, and exportable evidence packs.
          </p>
        </div>
        <div className="trust-grid">
          <span>Multi-tenant architecture</span>
          <span>Role-aware navigation</span>
          <span>Institution ID login</span>
          <span>Audit event trail</span>
          <span>CSV user import</span>
          <span>Executive reporting</span>
        </div>
      </section>

      <footer className="marketing-footer" id="access">
        <div className="marketing-footer-brand">
          <span className="logo-box">
            <img alt="" className="brand-mark" src="/cyberaw3h-mark.svg" />
          </span>
          <strong>CyberAw3h</strong>
        </div>
        <nav>
          <button type="button" onClick={() => onNavigate("/login?portal=user")}>
            User Access
          </button>
          <button type="button" onClick={() => onNavigate("/login?portal=institution")}>
            Institution Admin Access
          </button>
          <button type="button" onClick={() => onNavigate("/login?portal=cyberaw3h")}>
            Platform Access
          </button>
        </nav>
        <div className="social-links" aria-label="CyberAw3h social links">
          <a href="mailto:hello@cyberaw3h.example">
            <Mail size={16} />
            Contact
          </a>
          <a href="https://www.linkedin.com/company/cyberaw3h" rel="noreferrer" target="_blank">
            <ShieldCheck size={16} />
            LinkedIn
          </a>
          <a href="https://x.com/cyberaw3h" rel="noreferrer" target="_blank">
            <MessageCircle size={16} />
            X
          </a>
        </div>
      </footer>
    </main>
  );
}
