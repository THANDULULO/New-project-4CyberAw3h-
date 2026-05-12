import { type FormEvent, useMemo, useState } from "react";
import { Building2, type LucideIcon, ShieldCheck, UserRound, Wrench } from "lucide-react";
import { type LoginResponse, login } from "../../lib/api";
import { type Theme } from "../types";

type PortalKey = "user" | "institution" | "cyberaw3h";

const portalPresets: Record<
  PortalKey,
  {
    label: string;
    title: string;
    description: string;
    email: string;
    password: string;
  }
> = {
  user: {
    label: "User Access",
    title: "Student, lecturer, and staff workspace",
    description: "For institutional members completing training, quizzes, simulations, and Cyber Chips stages.",
    email: "student@ump.example.edu",
    password: "CyberAw3hStudent!2026"
  },
  institution: {
    label: "Institution Admin",
    title: "Institution management console",
    description: "For UMP security, ICT, and management users who provision people, assign campaigns, and review analytics.",
    email: "admin@ump.example.edu",
    password: "CyberAw3hAdmin!2026"
  },
  cyberaw3h: {
    label: "CyberAw3h Admin",
    title: "Platform owner console",
    description: "For CyberAw3h platform owners managing tenants, master content, and platform-level governance.",
    email: "owner@cyberaw3h.example",
    password: "CyberAw3hOwner!2026"
  }
};

export function LoginPage({
  onLogin,
  onNavigate
}: {
  onLogin: (session: LoginResponse) => void;
  onNavigate: (path: string) => void;
  theme: Theme;
  onToggleTheme: () => void;
}) {
  const initialPortal = useMemo(() => {
    const requested = new URLSearchParams(window.location.search).get("portal");
    return requested === "institution" || requested === "cyberaw3h" ? requested : "user";
  }, []);
  const [activePortal, setActivePortal] = useState<PortalKey>(initialPortal);
  const [tenantSlug, setTenantSlug] = useState("ump");
  const [email, setEmail] = useState(portalPresets[initialPortal].email);
  const [password, setPassword] = useState(portalPresets[initialPortal].password);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  function selectPortal(portal: PortalKey) {
    setActivePortal(portal);
    setEmail(portalPresets[portal].email);
    setPassword(portalPresets[portal].password);
    setError("");
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setIsLoading(true);
    setError("");

    try {
      onLogin(await login({ tenantSlug, email, password }));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Login failed.");
    } finally {
      setIsLoading(false);
    }
  }

  const selected = portalPresets[activePortal];

  return (
    <main className="access-page">
      <section className="access-shell">
        <div className="access-intro">
          <button className="marketing-brand" type="button" onClick={() => onNavigate("/")}>
            <span className="logo-box">
              <ShieldCheck size={22} />
            </span>
            <strong>CyberAw3h</strong>
          </button>
          <span className="kicker">Secure Access</span>
          <h1>Choose the workspace you want to test.</h1>
          <p>
            CyberAw3h uses one secure sign-in screen. Your role decides where you land:
            user workspace, institution admin console, or CyberAw3h platform administration.
          </p>

          <div className="portal-card-list">
            <PortalCard
              active={activePortal === "user"}
              icon={UserRound}
              label={portalPresets.user.label}
              onClick={() => selectPortal("user")}
              text="Learners, lecturers, staff, and management user experience."
            />
            <PortalCard
              active={activePortal === "institution"}
              icon={Building2}
              label={portalPresets.institution.label}
              onClick={() => selectPortal("institution")}
              text="Institution-side user management, campaigns, CyberModStore, and reports."
            />
            <PortalCard
              active={activePortal === "cyberaw3h"}
              icon={Wrench}
              label={portalPresets.cyberaw3h.label}
              onClick={() => selectPortal("cyberaw3h")}
              text="CyberAw3h system ownership, master content, tenants, and audit."
            />
          </div>
        </div>

        <form className="access-card" onSubmit={handleSubmit}>
          <span className="kicker">{selected.label}</span>
          <h2>{selected.title}</h2>
          <p>{selected.description}</p>

          <label>
            Institution Code
            <input value={tenantSlug} onChange={(event) => setTenantSlug(event.target.value)} />
          </label>
          <label>
            Email
            <input value={email} onChange={(event) => setEmail(event.target.value)} />
          </label>
          <label>
            Password
            <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
          </label>

          {error ? <div className="notice error">{error}</div> : null}

          <button className="gradient-button" disabled={isLoading} type="submit">
            {isLoading ? "Signing in..." : `Continue as ${selected.label}`}
          </button>
          <button className="link-button" type="button" onClick={() => onNavigate("/")}>
            Back to CyberAw3h overview
          </button>
        </form>
      </section>
    </main>
  );
}

function PortalCard({
  active,
  icon: Icon,
  label,
  text,
  onClick
}: {
  active: boolean;
  icon: LucideIcon;
  label: string;
  text: string;
  onClick: () => void;
}) {
  return (
    <button className={active ? "portal-card is-active" : "portal-card"} onClick={onClick} type="button">
      <Icon size={22} />
      <span>
        <strong>{label}</strong>
        <small>{text}</small>
      </span>
    </button>
  );
}
