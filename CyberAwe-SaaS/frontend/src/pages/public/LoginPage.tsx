import { type FormEvent, useEffect, useRef, useState } from "react";
import { Building2, ExternalLink, Eye, EyeOff, LockKeyhole, ShieldCheck } from "lucide-react";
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
type LoginStep = "workspace" | "credentials";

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
  const [ssoLoading, setSsoLoading] = useState(false);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);
  const [isCompletingSso, setIsCompletingSso] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);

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
        .then((session) => { onLogin(session); })
        .catch(() => {
          setError("Microsoft sign-in could not be completed. Please try again.");
          setIsCompletingSso(false);
        });
    }
  }, []);

  async function handleWorkspaceSubmit(event: FormEvent) {
    event.preventDefault();
    const cleanId = institutionId.trim();
    if (!cleanId) return;
    setIsLoading(true);
    setError("");
    try {
      const result = await resolveInstitution(cleanId);
      setInstitutionName(result.institution.name);
      setInstitutionBranding(result.institution.branding);
      setStep("credentials");
      setTimeout(() => emailRef.current?.focus(), 60);
    } catch (requestError) {
      const msg = requestError instanceof Error ? requestError.message : "";
      setError(
        msg.toLowerCase().includes("workspace id not found")
          ? "Workspace ID not found. Check the ID issued by your organization."
          : "Could not reach the workspace service. Please try again shortly."
      );
    } finally {
      setIsLoading(false);
    }
  }

  async function handleSignIn(event: FormEvent) {
    event.preventDefault();
    if (!email.trim()) {
      emailRef.current?.focus();
      return;
    }
    setIsLoading(true);
    setError("");
    setSsoResult(null);

    try {
      onLogin(await login({ institutionId, email, password }));
    } catch (requestError) {
      const msg = requestError instanceof Error ? requestError.message : "Sign-in failed.";

      if (msg.toLowerCase().includes("sso") || msg.toLowerCase().includes("microsoft") || msg.toLowerCase().includes("provider")) {
        await triggerMicrosoftFlow();
      } else {
        setError(msg);
      }
    } finally {
      setIsLoading(false);
    }
  }

  async function triggerMicrosoftFlow() {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError("Enter your email address first.");
      emailRef.current?.focus();
      return;
    }
    setSsoLoading(true);
    setError("");
    try {
      const result = await checkSsoProvider(institutionId.trim(), cleanEmail);
      setSsoResult(result);

      if (result.type === "microsoft") {
        window.location.href = result.authUrl;
        return;
      }

      if (result.type === "not_found") {
        setError("No account found for this email in this workspace.");
        return;
      }

      setError("This account uses email and password sign-in, not Microsoft.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not verify your account. Please try again.");
    } finally {
      setSsoLoading(false);
    }
  }

  async function handleForgotPassword() {
    if (!email.trim()) {
      emailRef.current?.focus();
      setError("Enter your email address first.");
      return;
    }
    setIsLoading(true);
    setError("");
    try {
      await forgotPassword({ institutionId, email });
      setForgotSent(true);
    } catch {
      setForgotSent(true);
    } finally {
      setIsLoading(false);
    }
  }

  const displayBranding = ssoResult?.type === "microsoft" || ssoResult?.type === "password"
    ? ssoResult.branding
    : institutionBranding;
  const displayName = ssoResult?.type === "microsoft" || ssoResult?.type === "password"
    ? ssoResult.tenantName
    : institutionName;
  const institutionLabel = displayName || (institutionId.trim() ? institutionId.trim().toUpperCase() : "Workspace");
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
            Enter the workspace ID issued by your organization, then sign in with your credentials or your
            organization's Microsoft account.
          </p>

          {institutionLogoUrl ? (
            <div className="institution-brand-card">
              <img alt={`${institutionLabel} logo`} src={institutionLogoUrl} />
              <div>
                <strong>{institutionLabel}</strong>
                <span>{institutionId.trim().toUpperCase()} · verified workspace</span>
              </div>
            </div>
          ) : null}

          <div className="access-assurance-grid">
            <div><ShieldCheck size={20} /><span>Role-aware workspace routing</span></div>
            <div><LockKeyhole size={20} /><span>Secure session protection</span></div>
            <div><Building2 size={20} /><span>Organization-specific branding</span></div>
          </div>

          {step === "workspace" ? (
            <div className="access-org-note">
              <strong>For organizations and institutions only.</strong>
              <span>
                CyberAw3h is a team-based cybersecurity awareness platform. You need a workspace ID
                issued by your organization's IT or security team to sign in.
              </span>
              <span>
                Don't have one?{" "}
                <button className="link-button inline" type="button" onClick={() => onNavigate("/contact")}>
                  Contact us to set up your organization →
                </button>
              </span>
            </div>
          ) : null}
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
              <span className="kicker">Step 1 of 2</span>
              <h2>Enter your workspace ID</h2>
              <p>Your organization's unique workspace ID — for example, <strong>ump</strong> or <strong>aureon</strong>.</p>
              <label>
                Workspace ID
                <input
                  autoComplete="organization"
                  autoFocus
                  placeholder="e.g. ump"
                  value={institutionId}
                  onChange={(e) => setInstitutionId(e.target.value.toLowerCase().replace(/\s/g, ""))}
                />
              </label>
              {error ? <div className="notice error">{error}</div> : null}
              <button className="gradient-button" disabled={isLoading || !institutionId.trim()} type="submit">
                {isLoading ? "Verifying workspace..." : "Continue"}
              </button>
              <button className="link-button" type="button" onClick={() => onNavigate("/")}>
                Back to CyberAw3h overview
              </button>
            </form>
          )}

          {!isCompletingSso && step === "credentials" && (
            <form onSubmit={handleSignIn}>
              <span className="kicker">
                {institutionLabel} · {institutionId.trim().toUpperCase()}
              </span>
              <h2>Sign in</h2>

              <label>
                Email
                <input
                  ref={emailRef}
                  autoComplete="email"
                  placeholder="name@your-organization.ac.za"
                  type="email"
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setSsoResult(null); setError(""); setForgotSent(false); }}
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

              <button
                className="gradient-button"
                disabled={isLoading || ssoLoading || !email.trim() || !password}
                type="submit"
              >
                {isLoading ? "Signing in..." : "Sign in"}
              </button>

              <div className="access-divider"><span>or</span></div>

              <button
                className="microsoft-sso-button"
                disabled={isLoading || ssoLoading || !email.trim()}
                type="button"
                onClick={() => void triggerMicrosoftFlow()}
              >
                <img alt="" aria-hidden="true" className="ms-logo" src="/microsoft-logo.svg" />
                {ssoLoading ? "Redirecting to Microsoft..." : "Continue with Microsoft"}
                <ExternalLink size={14} />
              </button>

              <div className="login-footer-links">
                <button
                  className="link-button"
                  type="button"
                  onClick={() => {
                    setStep("workspace");
                    setEmail("");
                    setPassword("");
                    setSsoResult(null);
                    setError("");
                    setForgotSent(false);
                  }}
                >
                  ← Change workspace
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
        </div>
      </section>
    </main>
  );
}
