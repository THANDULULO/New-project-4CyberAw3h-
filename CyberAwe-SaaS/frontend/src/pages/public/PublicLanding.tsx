import { useState } from "react";
import {
  ArrowUpRight,
  BarChart3,
  Brain,
  ChevronDown,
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

const heroImage =
  "https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&w=1600&q=80";
const riskImage =
  "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1200&q=80";

const marketingMenus = [
  {
    id: "platform",
    label: "Platform",
    columns: [
      {
        title: "CyberAw3h Platform",
        links: [
          { label: "Adaptive training", target: "#modules" },
          { label: "Risk intelligence", target: "#risk" },
          { label: "Threat simulations", target: "#modules" },
          { label: "Cyber Chips game", target: "#game" }
        ]
      },
      {
        title: "Operations",
        links: [
          { label: "Workspace management", target: "#trust" },
          { label: "Department analytics", target: "#risk" },
          { label: "CyberModStore", target: "#modules" },
          { label: "Evidence reports", target: "#trust" }
        ]
      }
    ],
    feature: {
      title: "Behavior-led awareness",
      copy: "Training, quizzes, simulations, and game sessions become one adaptive human-risk profile."
    }
  },
  {
    id: "solutions",
    label: "Solutions",
    columns: [
      {
        title: "For Institutions",
        links: [
          { label: "Students", target: "#about" },
          { label: "Lecturers", target: "#about" },
          { label: "Admin staff", target: "#about" },
          { label: "IT teams", target: "#about" }
        ]
      },
      {
        title: "Risk Programs",
        links: [
          { label: "Phishing readiness", target: "#modules" },
          { label: "Credential safety", target: "#modules" },
          { label: "Data protection", target: "#risk" },
          { label: "Incident reporting", target: "#trust" }
        ]
      }
    ],
    feature: {
      title: "Simple at the surface",
      copy: "Every member sees a focused workspace while managers get the operational power underneath."
    }
  },
  {
    id: "resources",
    label: "Resources",
    columns: [
      {
        title: "Learn",
        links: [
          { label: "Security culture", target: "#about" },
          { label: "Human risk", target: "#risk" },
          { label: "Adaptive learning", target: "#modules" },
          { label: "Gamified practice", target: "#game" }
        ]
      },
      {
        title: "Readiness",
        links: [
          { label: "Trust architecture", target: "#trust" },
          { label: "Audit trail", target: "#trust" },
          { label: "Workspace access", target: "#access" },
          { label: "Contact", target: "#access" }
        ]
      }
    ],
    feature: {
      title: "Executive-ready evidence",
      copy: "Dashboards and reports are designed to support governance reviews, not just training completion."
    }
  },
  {
    id: "company",
    label: "About",
    columns: [
      {
        title: "CyberAw3h",
        links: [
          { label: "About the platform", target: "#about" },
          { label: "Trust and readiness", target: "#trust" },
          { label: "Contact", target: "#access" }
        ]
      }
    ],
    feature: {
      title: "Built to evolve",
      copy: "CyberAw3h keeps the proven awareness-platform foundation and adds behavior learning plus gamified practice."
    }
  }
];

export function PublicLanding({
  onNavigate
}: {
  onNavigate: (path: string) => void;
}) {
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const activeMenu = marketingMenus.find((menu) => menu.id === activeMenuId);

  function closeMenus() {
    setActiveMenuId(null);
    setMobileMenuOpen(false);
  }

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
            {marketingMenus.map((menu) => (
              <button
                aria-expanded={activeMenuId === menu.id}
                className={activeMenuId === menu.id ? "is-active" : ""}
                key={menu.id}
                type="button"
                onClick={() => setActiveMenuId((current) => (current === menu.id ? null : menu.id))}
              >
                {menu.label}
                <ChevronDown size={16} />
              </button>
            ))}
          </nav>

          <div className="marketing-header-actions">
            <button className="marketing-signin" type="button" onClick={() => onNavigate("/login")}>
              Sign in
            </button>
            <button className="marketing-cta" type="button" onClick={() => onNavigate("/login")}>
              Enter workspace <ArrowUpRight size={18} />
            </button>
          </div>
          <button
            aria-expanded={mobileMenuOpen}
            className="marketing-menu-button"
            type="button"
            onClick={() => setMobileMenuOpen((current) => !current)}
          >
            Menu
          </button>
        </div>
        {activeMenu ? (
          <div className="marketing-mega-panel">
            <div className="marketing-mega-inner">
              {activeMenu.columns.map((column) => (
                <div className="mega-column" key={column.title}>
                  <span>{column.title}</span>
                  {column.links.map((link) => (
                    <a href={link.target} key={link.label} onClick={closeMenus}>
                      {link.label}
                    </a>
                  ))}
                </div>
              ))}
              <article className="mega-feature-card">
                <ShieldCheck size={24} />
                <strong>{activeMenu.feature.title}</strong>
                <p>{activeMenu.feature.copy}</p>
                <button type="button" onClick={() => onNavigate("/login")}>
                  Secure sign in <ArrowUpRight size={16} />
                </button>
              </article>
            </div>
          </div>
        ) : null}
        {mobileMenuOpen ? (
          <div className="marketing-mobile-menu">
            {marketingMenus.map((menu) => (
              <div key={menu.id}>
                <strong>{menu.label}</strong>
                {menu.columns.flatMap((column) => column.links).map((link) => (
                  <a href={link.target} key={`${menu.id}-${link.label}`} onClick={closeMenus}>
                    {link.label}
                  </a>
                ))}
              </div>
            ))}
            <button type="button" onClick={() => onNavigate("/login")}>
              Sign in
            </button>
          </div>
        ) : null}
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
            <button className="gradient-button" type="button" onClick={() => onNavigate("/login")}>
              Enter workspace
            </button>
            <button className="hero-secondary-button" type="button" onClick={() => onNavigate("/login")}>
              Secure sign in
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
            The platform keeps every role focused on the right work while connecting training,
            simulations, content, and reporting to defensible risk evidence.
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
            <p>Reviewed CyberAw3h content that workspace managers can extract, tailor, and assign.</p>
          </article>
          <article className="showcase-card">
            <Brain size={30} />
            <h3>Threat Pulse</h3>
            <p>Threat context, highest-risk topics, and recommended next actions in one member view.</p>
          </article>
          <article className="showcase-card">
            <UserRoundCog size={30} />
            <h3>Guided Workspaces</h3>
            <p>Each user lands in a focused workspace with the navigation and actions their account needs.</p>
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
              Workspace leaders get risk, completion, audit, and campaign reports they can export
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
            CyberAw3h is structured for workspace isolation, permission-based access, institution-specific
            branding, auditable management actions, and exportable evidence packs.
          </p>
        </div>
        <div className="trust-grid">
          <span>Workspace isolation</span>
          <span>Permission-aware navigation</span>
          <span>Workspace ID sign-in</span>
          <span>Audit event trail</span>
          <span>CSV user import</span>
          <span>Executive reporting</span>
        </div>
      </section>

      <footer className="marketing-footer enterprise-marketing-footer" id="access">
        <div className="footer-cta-panel">
          <div>
            <span className="kicker">CyberAw3h Access</span>
            <h2>Reduce human risk with one adaptive awareness workspace.</h2>
          </div>
          <button type="button" onClick={() => onNavigate("/login")}>
            Enter workspace <ArrowUpRight size={18} />
          </button>
        </div>

        <div className="footer-grid">
          <div className="footer-positioning">
            <div className="marketing-footer-brand">
              <span className="logo-box">
                <img alt="" className="brand-mark" src="/cyberaw3h-mark.svg" />
              </span>
              <strong>CyberAw3h</strong>
            </div>
            <p>
              Adaptive cybersecurity awareness, simulations, department risk analytics,
              content governance, and gamified practice in one enterprise-ready platform.
            </p>
          </div>

          <nav aria-label="CyberAw3h platform footer">
            <strong>Platform</strong>
            <a href="#modules">Training</a>
            <a href="#risk">Risk analytics</a>
            <a href="#modules">Simulations</a>
            <a href="#game">Cyber Chips game</a>
          </nav>

          <nav aria-label="CyberAw3h resources footer">
            <strong>Resources</strong>
            <a href="#about">Security culture</a>
            <a href="#trust">Trust readiness</a>
            <a href="#modules">CyberModStore</a>
            <a href="#access">Workspace access</a>
          </nav>

          <div className="footer-contact">
            <strong>Contact</strong>
            <a href="mailto:hello@cyberaw3h.example">
              <Mail size={16} />
              hello@cyberaw3h.example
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
        </div>

        <div className="footer-bottom-bar">
          <span>Copyright 2026 CyberAw3h</span>
          <span>Security statement</span>
          <span>Privacy</span>
          <span>Service status</span>
        </div>
      </footer>
    </main>
  );
}
