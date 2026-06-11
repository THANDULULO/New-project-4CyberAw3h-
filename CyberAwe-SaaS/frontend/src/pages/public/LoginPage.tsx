import { type FormEvent, useEffect, useState } from "react";
import { Building2, CheckCircle2, ExternalLink, Eye, EyeOff, LockKeyhole, ShieldCheck } from "lucide-react";
import {
  type LoginResponse,
  type SsoCheckResult,
  checkSsoProvider,
  forgotPassword,
  login,
  refreshSession,
  resolveInstitution
} from "../../lib/api";

type TenantBranding = NonNullable<LoginResponse["tenant"]["branding"]>;
type LoginStep = "workspace" | "email" | "password" | "microsoft";

export function LoginPage({
  onLogin,
  onNavigate
}: {
  onLogin: (session: LoginResponse) => void;
  onNavigate: (path: string) => void;
}) {
  const [step, setStep] = useState<LoginStep>("workspace");
  const [institutionId, setInstitutionId] = useState("");
  const [institutionName, setInstitutionName] = useState("");
  const [institutionBranding, setInstitutionBranding] = useState<TenantBranding | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [ssoResult, setSsoResult] = useState<SsoCheckResult | null>(null);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);
  const [isCompletingSso, setIsCompletingSso] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ssoError = params.get("error");
    const reason = params.get("reason");
    const ssoStatus = params.get("sso");

    if (ssoError) {
      setError(reason ?? "Microsoft sign-in failed. Please try again or contact your IT administrator.");
      window.history.replaceState({}, "", window.location.pathname);
      return;
    }

    if (ssoStatus === "complete") {
      window.history.replaceState({}, "", window.location.pathname);
      setIsCompletingSso(true);
      refreshSession()
        .then((session) => {
          onLogin(session);
        })
        .catch(() => {
          setError("Microsoft sign-in could not be completed. Please try again.");
          setIsCompletingSso(false);
        });
    }
  }, []);

  async function verifyInstitution() {
    const cleanId = institutionId.trim();
    if (!cleanId) return;

    try {
      const result = await resolveInstitution(cleanId);
      setInstitutionName(result.institution.name);
      setInstitutionBranding(result.institution.branding);
      setError("");
      setStep("email");
    } catch {
      setInstitutionName("");
      setInstitutionBranding(null);
      setError("Workspace ID not found. Check the ID issued by your organization.");
    }
  }

  async function handleWorkspaceSubmit(event: FormEvent) {
    event.preventDefault();
    if (!institutionId.trim()) return;
    setIsLoading(true);
    setError("");
    await verifyInstitution();
    setIsLoading(false);
  }

  async function handleEmailSubmit(event: FormEvent) {
    event.preventDefault();
    if (!email.trim()) return;
    setIsLoading(true);
    setError("");

    try {
      const result = await checkSsoProvider(institutionId.trim(), email.trim());
      setSsoResult(result);

      if (result.type === "not_found") {
        setError("No account found for this email in this workspace.");
        setIsLoading(false);
        return;
      }

      if (result.type === "microsoft") {
        setStep("microsoft");
        setIsLoading(false);
        return;
      }

      setStep("password");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not verify your account. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  async function handlePasswordSubmit(event: FormEvent) {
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

  function handleMicrosoftSignIn() {
    if (ssoResult?.type !== "microsoft") return;
    window.location.href = ssoResult.authUrl;
  }

  async function handleForgotPassword() {
    if (!email.trim()) return;
    setIsLoading(true);
    setError("");
    try {
      await forgotPassword({ institutionId, email });
      setForgotSent(true);
    } catch {
      setForgotSent(true); // Always show success to prevent enumeration
    } finally {
      setIsLoading(false);
    }
  }

  function goBack() {
    setError("");
    setForgotSent(false);
    if (step === "password" || step === "microsoft") setStep("email");
    else if (step === "email") { setStep("workspace"); setInstitutionName(""); setInstitutionBranding(null); }
  }

  const displayBranding = (ssoResult?.type === "microsoft" || ssoResult?.type === "password")
    ? ssoResult.branding
    : institutionBranding;
  const displayName = (ssoResult?.type === "microsoft" || ssoResult?.type === "password")
    ? ssoResult.tenantName
    : institutionName;
  const workspaceCode = institutionId.trim() ? institutionId.trim().toUpperCase() : "Workspace";
  const institutionLabel = displayName || workspaceCode;
  const institutionLogoUrl = displayBranding?.logoUrl ?? null;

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

        <div className="access-card">
          {institutionLogoUrl ? (
            <div className="access-institution-logo">
              <img alt={`${institutionLabel} logo`} src={institutionLogoUrl} />
            </div>
          ) : null}

          {isCompletingSso ? (
            <div className="access-sso-completing">
              <ShieldCheck size={28} />
              <h2>Finishing Microsoft sign-in…</h2>
              <p>Hold on while we confirm your Microsoft account and open your workspace.</p>
            </div>
          ) : null}

          {!isCompletingSso && step === "workspace" && (
            <form onSubmit={handleWorkspaceSubmit}>
              <span className="kicker">Single Sign-In</span>
              <h2>Continue securely</h2>
              <p>Enter your organization's workspace ID to get started.</p>
              <label>
                Workspace ID
                <input
                  autoComplete="organization"
                  autoFocus
                  placeholder="Example: ump"
                  value={institutionId}
                  onChange={(e) => setInstitutionId(e.target.value)}
                />
              </label>
              {error ? <div className="notice error">{error}</div> : null}
              <button className="gradient-button" disabled={isLoading || !institutionId.trim()} type="submit">
                {isLoading ? "Verifying..." : "Continue"}
              </button>
              <button className="link-button" type="button" onClick={() => onNavigate("/")}>
                Back to CyberAw3h overview
              </button>
            </form>
          )}

          {!isCompletingSso && step === "email" && (
            <form onSubmit={handleEmailSubmit}>
              <span className="kicker">{institutionName ? "Workspace Verified" : "Step 2 of 3"}</span>
              <h2>{institutionLabel}</h2>
              <p>Enter your institutional email address to continue.</p>
              <label>
                Email
                <input
                  autoComplete="email"
                  autoFocus
                  placeholder="name@your-organization.edu"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              {error ? <div className="notice error">{error}</div> : null}
              <button className="gradient-button" disabled={isLoading || !email.trim()} type="submit">
                {isLoading ? "Checking account..." : "Continue"}
              </button>
              <button className="link-button" type="button" onClick={goBack}>
                Back
              </button>
            </form>
          )}

          {!isCompletingSso && step === "password" && (
            <form onSubmit={handlePasswordSubmit}>
              <span className="kicker">Password Sign-In</span>
              <h2>Enter your password</h2>
              <p>Signing in as <strong>{email}</strong></p>
              <label>
                Password
                <span className="password-input-shell">
                  <input
                    autoComplete="current-password"
                    autoFocus
                    placeholder="Your password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    className="password-toggle"
                    type="button"
                    onClick={() => setShowPassword((c) => !c)}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </span>
              </label>
              {error ? <div className="notice error">{error}</div> : null}
              {forgotSent ? (
                <div className="notice">If that account exists, a reset link has been sent to your email.</div>
              ) : null}
              <button className="gradient-button" disabled={isLoading || !password} type="submit">
                {isLoading ? "Signing in..." : "Sign in"}
              </button>
              <div className="login-footer-links">
                <button className="link-button" type="button" onClick={goBack}>
                  Back
                </button>
                <button
                  className="link-button"
                  disabled={isLoading || forgotSent}
                  type="button"
                  onClick={() => void handleForgotPassword()}
                >
                  Forgot password?
                </button>
              </div>
            </form>
          )}

          {!isCompletingSso && step === "microsoft" && (
            <div className="access-sso-panel">
              <span className="kicker">Microsoft Sign-In</span>
              <h2>Continue with Microsoft</h2>
              <p>
                Your account <strong>{email}</strong> is managed by your organization's Microsoft identity provider.
                You will be redirected to Microsoft to sign in securely.
              </p>
              <p className="panel-copy">
                Your password is handled entirely by Microsoft. CyberAw3h never sees or stores it.
              </p>
              {error ? <div className="notice error">{error}</div> : null}
              <button className="gradient-button" type="button" onClick={handleMicrosoftSignIn}>
                <ExternalLink size={16} />
                Sign in with Microsoft
              </button>
              <button className="link-button" type="button" onClick={goBack}>
                Back
              </button>
            </div>
          )}

          {step === "workspace" || step === "microsoft" ? null : (
            <div className="access-footnote">
              <CheckCircle2 size={16} />
              <span>CyberAw3h opens the right workspace based on your verified account.</span>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
