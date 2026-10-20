import { useState } from "react";
import {
  ArrowUpRight,
  Brain,
  ChevronDown,
  FileCheck2,
  Gamepad2,
  GraduationCap,
  Mail,
  MessageCircle,
  Shield,
  ShieldCheck,
  Siren,
  Store,
  UserRoundCog,
  UsersRound
} from "lucide-react";
import { AnimatedNumber } from "../../components/AnimatedNumber";
import { PlatformConstellation } from "./PlatformConstellation";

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
        title: "For Organizations",
        links: [
          { label: "Employees", target: "#about" },
          { label: "Students", target: "#about" },
          { label: "Managers", target: "#about" },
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

  function jumpToSection(target: string) {
    closeMenus();
    window.requestAnimationFrame(() => {
      document.querySelector(target)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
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
            <button className="hero-secondary-button" type="button" onClick={() => onNavigate("/signup")}>
              Start free trial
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
                <button type="button" onClick={() => jumpToSection("#modules")}>
                  Explore platform <ArrowUpRight size={16} />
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
              Enter workspace <ArrowUpRight size={18} />
            </button>
          </div>
        ) : null}
      </header>

      <section className="product-hero" id="home">
        <div className="product-visual-shell" aria-hidden="true">
          <PlatformConstellation />
        </div>

        <div className="product-hero-copy">
          <span className="hero-pill">
            <span />
            The only platform that turns training into measurable human-risk reduction
          </span>
          <h1>
            Your organization's <strong>cyber defense starts with people.</strong>
          </h1>
          <p>
            CyberAw3h unifies adaptive training, phishing simulations, gamified behavior signals,
            and executive-grade evidence reports — all in one governed, multi-tenant workspace.
          </p>

          <div className="hero-actions-row">
            <button className="gradient-button" type="button" onClick={() => onNavigate("/login")}>
              Enter workspace <ArrowUpRight size={18} />
            </button>
            <button className="hero-secondary-button" type="button" onClick={() => onNavigate("/signup")}>
              Start free trial
            </button>
            <button className="hero-secondary-button" type="button" onClick={() => jumpToSection("#modules")}>
              See how it works
            </button>
          </div>

          <div className="hero-stats-row" aria-label="Platform reach">
            <div>
              <strong><AnimatedNumber value="94%" /></strong>
              <span>avg completion rate</span>
            </div>
            <div>
              <strong><AnimatedNumber value="6" /></strong>
              <span>awareness modules</span>
            </div>
            <div>
              <strong><AnimatedNumber value="100%" /></strong>
              <span>evidence auditable</span>
            </div>
          </div>

          <div className="hero-trust-row" aria-label="CyberAw3h platform strengths">
            <span>
              <ShieldCheck size={16} />
              Multi-tenant workspace
            </span>
            <span>
              <FileCheck2 size={16} />
              Exportable evidence packs
            </span>
            <span>
              <Brain size={16} />
              Adaptive human-risk model
            </span>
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

      <section className="audience-section" id="audiences">
        <div className="section-heading">
          <span className="kicker">Who CyberAw3h is for</span>
          <h2>Built for organizations that people depend on</h2>
          <p>Any organization managing human cyber risk at scale — from universities to enterprises to financial institutions.</p>
        </div>
        <div className="audience-grid">
          <article className="audience-card">
            <div className="audience-card-icon">
              <GraduationCap size={28} />
            </div>
            <h3>Universities &amp; Colleges</h3>
            <p>Train students, lecturers, IT staff, and admin in one workspace. Department-level risk tracking keeps registrars, finance, and ICT teams separate and measurable.</p>
            <ul>
              <li>Student and staff role separation</li>
              <li>Microsoft Entra SSO integration</li>
              <li>Bulk CSV import for large cohorts</li>
            </ul>
          </article>
          <article className="audience-card is-featured">
            <div className="audience-card-icon">
              <UsersRound size={28} />
            </div>
            <h3>Enterprises &amp; Corporates</h3>
            <p>Assign targeted training by department, role, and seniority. Connect phishing simulations to real behavior data and present board-ready evidence of your security culture program.</p>
            <ul>
              <li>Executive and management reporting</li>
              <li>Phishing readiness campaigns</li>
              <li>GDPR / compliance evidence packs</li>
            </ul>
          </article>
          <article className="audience-card">
            <div className="audience-card-icon">
              <ShieldCheck size={28} />
            </div>
            <h3>Banks &amp; Financial Services</h3>
            <p>Meet regulatory cyber-awareness requirements with a defensible, auditable training trail. Risk scores, completion evidence, and simulation outcomes are exportable on demand.</p>
            <ul>
              <li>Audit-ready compliance reports</li>
              <li>Risk-scored learner profiles</li>
              <li>Evidence exports: CSV, PDF, XLSX</li>
            </ul>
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
                into a practical view of human risk across departments, roles, and business units.
              </p>
              <div className="risk-bars" aria-label="Organization risk profile">
                <div className="risk-bars-header">
                  <strong>Organization Risk Profile</strong>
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
                  <strong>
                    <AnimatedNumber value="94%" />
                  </strong>
                  <span>Policy completion</span>
                </div>
                <div>
                  <strong>
                    <AnimatedNumber value="12" />
                  </strong>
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
          <h2>Built for organizations that want measurable human-risk reduction</h2>
          <p>
            CyberAw3h is a multi-tenant security awareness platform designed around adaptive
            learning, realistic simulations, game-based behavior signals, and executive-grade evidence.
          </p>
        </div>

        <div className="about-grid">
          <article>
            <UsersRound size={30} />
            <h3>People-first security</h3>
            <p>
              The platform treats every user as part of the defense system, with role-aware
              training paths for employees, students, managers, technical teams, and auditors.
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
          <h2>Enterprise security, zero compromise</h2>
          <p>
            CyberAw3h is built on the principle that every awareness action must be defensible,
            auditable, and traceable — from login to report export.
          </p>
        </div>
        <div className="trust-badge-row">
          <div className="trust-badge">
            <ShieldCheck size={20} />
            <span>Multi-tenant isolation</span>
          </div>
          <div className="trust-badge">
            <FileCheck2 size={20} />
            <span>Full audit trail</span>
          </div>
          <div className="trust-badge">
            <Brain size={20} />
            <span>Microsoft Azure hosted</span>
          </div>
          <div className="trust-badge">
            <Siren size={20} />
            <span>RBAC enforcement</span>
          </div>
          <div className="trust-badge">
            <GraduationCap size={20} />
            <span>Evidence exports</span>
          </div>
          <div className="trust-badge">
            <UsersRound size={20} />
            <span>SSO via Microsoft Entra</span>
          </div>
        </div>
        <div className="trust-grid">
          <span>Workspace isolation</span>
          <span>Permission-aware navigation</span>
          <span>Workspace ID sign-in</span>
          <span>Audit event trail</span>
          <span>CSV user import</span>
          <span>Executive reporting</span>
          <span>HttpOnly session tokens</span>
          <span>Rate-limited endpoints</span>
          <span>RBAC middleware</span>
          <span>Bcrypt password hashing</span>
          <span>Encrypted refresh tokens</span>
          <span>Export: CSV / PDF / XLSX</span>
        </div>
      </section>

      <footer className="marketing-footer enterprise-marketing-footer" id="access">
        <div className="footer-cta-panel">
          <div>
            <span className="kicker">Ready to start?</span>
            <h2>Your organization deserves a platform that proves security awareness works.</h2>
            <p className="footer-cta-sub">Join universities, enterprises, and government institutions using CyberAw3h to measure and reduce human cyber risk.</p>
          </div>
          <div className="footer-cta-actions">
            <button type="button" onClick={() => onNavigate("/login")}>
              Enter workspace <ArrowUpRight size={18} />
            </button>
            <a href="mailto:hello@cyberaw3h.com" className="footer-cta-contact">
              <Mail size={16} />
              Contact us
            </a>
          </div>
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
            <a href="mailto:hello@cyberaw3h.com">
              <Mail size={16} />
              hello@cyberaw3h.com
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
          <button className="footer-link-button" type="button" onClick={() => onNavigate("/privacy")}>
            Privacy
          </button>
          <span>Service status</span>
        </div>
      </footer>
    </main>
  );
}
