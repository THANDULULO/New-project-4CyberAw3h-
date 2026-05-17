import { type FormEvent, useMemo, useState } from "react";
import { Building2, type LucideIcon, UserRound, Wrench } from "lucide-react";
import { type LoginResponse, login, resolveInstitution } from "../../lib/api";
import { type Theme } from "../types";

type PortalKey = "user" | "institution" | "cyberaw3h";
type TenantBranding = NonNullable<LoginResponse["tenant"]["branding"]>;

const portalPresets: Record<
  PortalKey,
  {
    email: string;
    password: string;
  }
> = {
  user: {
    email: "",
    password: ""
  },
  institution: {
    email: "",
    password: ""
  },
  cyberaw3h: {
    email: "",
    password: ""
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
  const [institutionId, setInstitutionId] = useState("");
  const [institutionName, setInstitutionName] = useState("");
  const [institutionBranding, setInstitutionBranding] = useState<TenantBranding | null>(null);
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

  async function verifyInstitution() {
    const cleanId = institutionId.trim();

    if (!cleanId) {
      setInstitutionName("");
      return;
    }

    try {
      const result = await resolveInstitution(cleanId);
      setInstitutionName(result.institution.name);
      setInstitutionBranding(result.institution.branding);
      setError("");
    } catch {
      setInstitutionName("");
      setInstitutionBranding(null);
      setError("Institution ID not found yet. Check the ID issued by your organization.");
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setIsLoading(true);
    setError("");

    try {
      onLogin(await login({ institutionId, email, password }));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Login failed.");
    } finally {
      setIsLoading(false);
    }
  }

  const tenantCode = institutionId.trim() ? institutionId.trim().toUpperCase() : "Institution";
  const institutionLabel = institutionName || tenantCode;
  const selectedCopy = getPortalCopy(activePortal, tenantCode);
  const institutionLogoUrl = institutionBranding?.logoUrl ?? null;

  return (
    <main className="access-page">
      <section className="access-shell">
        <div className="access-intro">
          <button className="marketing-brand" type="button" onClick={() => onNavigate("/")}>
            <span className="logo-box">
              <img alt="" className="brand-mark" src="/cyberaw3h-mark.svg" />
            </span>
            <strong>CyberAw3h</strong>
          </button>
          <span className="kicker">Secure Access</span>
          <h1>Choose the workspace for {institutionLabel}.</h1>
          <p>
            CyberAw3h uses one secure sign-in screen. Your role decides where you land:
            {` ${tenantCode} member workspace, ${tenantCode} admin console, or CyberAw3h platform administration.`}
          </p>

          {institutionLogoUrl ? (
            <div className="institution-brand-card">
              <img alt={`${institutionLabel} logo`} src={institutionLogoUrl} />
              <div>
                <strong>{institutionLabel}</strong>
                <span>{tenantCode} verified workspace</span>
              </div>
            </div>
          ) : null}

          <div className="portal-card-list">
            <PortalCard
              active={activePortal === "user"}
              icon={UserRound}
              label={`${institutionLabel} User Access`}
              onClick={() => selectPortal("user")}
              text="Students, lecturers, staff, and management member experience."
            />
            <PortalCard
              active={activePortal === "institution"}
              icon={Building2}
              label={`${institutionLabel} Admin Access`}
              onClick={() => selectPortal("institution")}
              text={`${institutionLabel} user management, campaigns, CyberModStore, and reports.`}
            />
            <PortalCard
              active={activePortal === "cyberaw3h"}
              icon={Wrench}
              label="CyberAw3h Platform Access"
              onClick={() => selectPortal("cyberaw3h")}
              text="CyberAw3h system ownership, master content, institutions, and audit."
            />
          </div>
        </div>

        <form className="access-card" onSubmit={handleSubmit}>
          {institutionLogoUrl ? (
            <div className="access-institution-logo">
              <img alt={`${institutionLabel} logo`} src={institutionLogoUrl} />
            </div>
          ) : null}
          <span className="kicker">{selectedCopy.label}</span>
          <h2>{selectedCopy.title}</h2>
          <p>{selectedCopy.description}</p>

          <label>
            Institution ID
            <input
              autoComplete="organization"
              placeholder="Enter your institution ID"
              value={institutionId}
              onBlur={verifyInstitution}
              onChange={(event) => {
                setInstitutionId(event.target.value);
                setInstitutionName("");
                setInstitutionBranding(null);
              }}
            />
          </label>
          <label>
            Email
            <input
              autoComplete="email"
              placeholder="name@your-organization.edu"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label>
            Password
            <input
              autoComplete="current-password"
              placeholder="Your password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>

          {error ? <div className="notice error">{error}</div> : null}

          <button className="gradient-button" disabled={isLoading} type="submit">
            {isLoading ? "Signing in..." : `Continue to ${selectedCopy.label}`}
          </button>
          <button className="link-button" type="button" onClick={() => onNavigate("/")}>
            Back to CyberAw3h overview
          </button>
        </form>
      </section>
    </main>
  );
}

function getPortalCopy(portal: PortalKey, tenantCode: string) {
  if (portal === "institution") {
    return {
      label: `${tenantCode} Admin Access`,
      title: `${tenantCode} management console`,
      description: `For ${tenantCode} security, ICT, and management users who provision people, assign campaigns, and review analytics.`
    };
  }

  if (portal === "cyberaw3h") {
    return {
      label: "CyberAw3h Platform Access",
      title: "Platform owner console",
      description: "For CyberAw3h platform owners managing institutions, master content, and platform-level governance."
    };
  }

  return {
    label: `${tenantCode} User Access`,
    title: `${tenantCode} member workspace`,
    description: `For ${tenantCode} students, lecturers, staff, and management completing training, quizzes, simulations, and Cyber Chips stages.`
  };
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
