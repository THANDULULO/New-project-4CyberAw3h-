import { type FormEvent, useEffect, useState } from "react";
import { Building2, CheckCircle2, Mail, ShieldCheck, Users } from "lucide-react";
import { resolveInstitution, signupOrganization } from "../../lib/api";

type Availability = "idle" | "checking" | "available" | "taken";

const workspaceIdPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function suggestWorkspaceId(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

export function SignupPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [organizationName, setOrganizationName] = useState("");
  const [workspaceId, setWorkspaceId] = useState("");
  const [workspaceIdEdited, setWorkspaceIdEdited] = useState(false);
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [confirmedAuthority, setConfirmedAuthority] = useState(false);
  const [availability, setAvailability] = useState<Availability>("idle");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof signupOrganization>> | null>(null);

  const workspaceIdValid = workspaceId.length >= 3 && workspaceIdPattern.test(workspaceId);

  useEffect(() => {
    if (!workspaceIdValid) {
      setAvailability("idle");
      return;
    }

    let cancelled = false;
    setAvailability("checking");
    const timer = window.setTimeout(() => {
      resolveInstitution(workspaceId)
        .then(() => { if (!cancelled) setAvailability("taken"); })
        .catch((requestError: unknown) => {
          if (cancelled) return;
          const message = requestError instanceof Error ? requestError.message.toLowerCase() : "";
          setAvailability(message.includes("not found") ? "available" : "idle");
        });
    }, 450);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [workspaceId, workspaceIdValid]);

  function handleOrganizationName(value: string) {
    setOrganizationName(value);
    if (!workspaceIdEdited) setWorkspaceId(suggestWorkspaceId(value));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setIsLoading(true);

    try {
      setResult(
        await signupOrganization({
          organizationName,
          workspaceId,
          adminName,
          adminEmail,
          confirmedAuthority
        })
      );
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Sign-up failed. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  const canSubmit =
    !isLoading &&
    organizationName.trim().length >= 2 &&
    workspaceIdValid &&
    availability !== "taken" &&
    adminName.trim().length >= 2 &&
    adminEmail.includes("@") &&
    confirmedAuthority;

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
          <span className="kicker">Free 14-day trial</span>
          <h1>Set up your organization's security awareness workspace.</h1>
          <p>
            Create a private workspace for your university or company in a minute. You get a workspace ID for your
            people to sign in with, and a temporary password by email so only you can open it.
          </p>

          <div className="access-assurance-grid">
            <div><Building2 size={20} /><span>Your own private, branded workspace</span></div>
            <div><Users size={20} /><span>Up to 25 people during the trial</span></div>
            <div><ShieldCheck size={20} /><span>Phishing simulations, training and reports</span></div>
          </div>
        </div>

        <div className="access-card">
          {result ? (
            <div className="access-sso-completing">
              <CheckCircle2 size={28} />
              <h2>Your workspace is ready</h2>
              <p>
                <strong>{result.organizationName}</strong> has been created. Your workspace ID is{" "}
                <strong>{result.workspaceId}</strong>.
              </p>
              {result.emailSent ? (
                <p>
                  <Mail size={16} /> We sent a temporary password to <strong>{result.adminEmail}</strong>. Sign in
                  with your workspace ID, that email and the temporary password, then choose your own password.
                </p>
              ) : (
                <div className="notice">
                  Your workspace was created, but we could not send the email. On the sign-in page enter your
                  workspace ID and email, then choose <strong>Forgot password?</strong> to get a link.
                </div>
              )}
              <button className="gradient-button" type="button" onClick={() => onNavigate("/login")}>
                Go to sign in
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              <span className="kicker">Create workspace</span>
              <h2>Tell us about your organization</h2>

              <label>
                Organization name
                <input
                  autoComplete="organization"
                  autoFocus
                  id="signup-organization"
                  placeholder="e.g. University of Mpumalanga"
                  value={organizationName}
                  onChange={(event) => handleOrganizationName(event.target.value)}
                />
              </label>

              <label>
                Workspace ID
                <input
                  autoCapitalize="none"
                  id="signup-workspace-id"
                  placeholder="e.g. ump"
                  value={workspaceId}
                  onChange={(event) => {
                    setWorkspaceIdEdited(true);
                    setWorkspaceId(event.target.value.toLowerCase().replace(/\s/g, ""));
                  }}
                />
              </label>
              <p className="signup-hint" aria-live="polite">
                {workspaceId && !workspaceIdValid
                  ? "Use at least 3 lowercase letters, numbers or single hyphens."
                  : availability === "checking"
                    ? "Checking availability..."
                    : availability === "available"
                      ? `${workspaceId} is available.`
                      : availability === "taken"
                        ? `${workspaceId} is already taken. Try another.`
                        : "This is what your people type first when they sign in."}
              </p>

              <label>
                Your full name
                <input
                  autoComplete="name"
                  id="signup-admin-name"
                  placeholder="e.g. Thandi Nkosi"
                  value={adminName}
                  onChange={(event) => setAdminName(event.target.value)}
                />
              </label>

              <label>
                Work email
                <input
                  autoComplete="email"
                  id="signup-admin-email"
                  placeholder="name@your-organization.ac.za"
                  type="email"
                  value={adminEmail}
                  onChange={(event) => setAdminEmail(event.target.value)}
                />
              </label>

              <label className="signup-check">
                <input
                  checked={confirmedAuthority}
                  id="signup-authority"
                  type="checkbox"
                  onChange={(event) => setConfirmedAuthority(event.target.checked)}
                />
                <span>I am authorised to set up this workspace for my organization.</span>
              </label>

              {error ? <div className="notice error">{error}</div> : null}

              <button className="gradient-button" disabled={!canSubmit} type="submit">
                {isLoading ? "Creating workspace..." : "Create my workspace"}
              </button>
              <button className="link-button" type="button" onClick={() => onNavigate("/login")}>
                Already have a workspace? Sign in
              </button>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}
