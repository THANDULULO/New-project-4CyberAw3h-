import { type FormEvent, useState } from "react";
import { Building2, CheckCircle2, Eye, EyeOff, LockKeyhole, ShieldCheck } from "lucide-react";
import { type LoginResponse, login, resolveInstitution } from "../../lib/api";

type TenantBranding = NonNullable<LoginResponse["tenant"]["branding"]>;

export function LoginPage({
  onLogin,
  onNavigate
}: {
  onLogin: (session: LoginResponse) => void;
  onNavigate: (path: string) => void;
}) {
  const [institutionId, setInstitutionId] = useState("");
  const [institutionName, setInstitutionName] = useState("");
  const [institutionBranding, setInstitutionBranding] = useState<TenantBranding | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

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
      setError("Workspace ID not found. Check the ID issued by your organization.");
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

  const workspaceCode = institutionId.trim() ? institutionId.trim().toUpperCase() : "Workspace";
  const institutionLabel = institutionName || workspaceCode;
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
          <h1>Sign in to your cybersecurity workspace.</h1>
          <p>
            Enter the workspace ID issued by your organization. CyberAw3h verifies your workspace,
            applies your permissions in the background, and opens the correct experience automatically.
          </p>

          {institutionLogoUrl ? (
            <div className="institution-brand-card">
              <img alt={`${institutionLabel} logo`} src={institutionLogoUrl} />
              <div>
                <strong>{institutionLabel}</strong>
                <span>{workspaceCode} verified workspace</span>
              </div>
            </div>
          ) : null}

          <div className="access-assurance-grid">
            <div>
              <ShieldCheck size={20} />
              <span>Role-aware workspace routing</span>
            </div>
            <div>
              <LockKeyhole size={20} />
              <span>Secure session protection</span>
            </div>
            <div>
              <Building2 size={20} />
              <span>Organization-specific branding</span>
            </div>
          </div>
        </div>

        <form className="access-card" onSubmit={handleSubmit}>
          {institutionLogoUrl ? (
            <div className="access-institution-logo">
              <img alt={`${institutionLabel} logo`} src={institutionLogoUrl} />
            </div>
          ) : null}
          <span className="kicker">{institutionName ? "Workspace Verified" : "Single Sign-In"}</span>
          <h2>{institutionName ? institutionLabel : "Continue securely"}</h2>
          <p>
            Your account determines the correct workspace after authentication. No separate access
            selection is required.
          </p>

          <label>
            Workspace ID
            <input
              autoComplete="organization"
              placeholder="Example: ump"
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
            <span className="password-input-shell">
              <input
                autoComplete="current-password"
                placeholder="Your password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
              <button
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                className="password-toggle"
                type="button"
                onClick={() => setShowPassword((current) => !current)}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </span>
          </label>

          {error ? <div className="notice error">{error}</div> : null}

          <button className="gradient-button" disabled={isLoading} type="submit">
            {isLoading ? "Signing in..." : "Continue"}
          </button>
          <div className="access-footnote">
            <CheckCircle2 size={16} />
            <span>CyberAw3h opens the right workspace based on your verified account.</span>
          </div>
          <button className="link-button" type="button" onClick={() => onNavigate("/")}>
            Back to CyberAw3h overview
          </button>
        </form>
      </section>
    </main>
  );
}
