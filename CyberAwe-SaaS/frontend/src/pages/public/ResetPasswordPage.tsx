import { type FormEvent, useEffect, useState } from "react";
import { CheckCircle2, Eye, EyeOff, LockKeyhole } from "lucide-react";
import { resetPassword } from "../../lib/api";
import {
  PasswordRequirementsChecklist,
  PasswordStrengthBar,
  passwordMeetsRequirements
} from "../shared/PasswordRequirements";

export function ResetPasswordPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tokenParam = params.get("token");
    if (tokenParam) setToken(tokenParam);
  }, []);

  const passwordValid = passwordMeetsRequirements(newPassword);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    if (!passwordValid) {
      setError("Password does not meet all the requirements below yet.");
      return;
    }

    if (!token) {
      setError("Reset token is missing. Please use the link from your email.");
      return;
    }

    setIsLoading(true);

    try {
      await resetPassword({ token, newPassword });
      setSuccess(true);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to reset password. The link may have expired.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="login-brand">
          <LockKeyhole size={28} />
          <strong>CyberAw3h</strong>
        </div>

        {success ? (
          <div className="login-success-state">
            <CheckCircle2 size={40} className="success-icon" />
            <h2>Password updated</h2>
            <p>Your password has been changed. You can now sign in with your new password.</p>
            <button
              className="gradient-button"
              type="button"
              onClick={() => onNavigate("/login")}
            >
              Go to sign in
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <span className="kicker">Account Security</span>
            <h2>Set new password</h2>
            <p>Choose a strong password for your CyberAw3h account.</p>

            <label>
              New password
              <span className="password-input-shell">
                <input
                  autoFocus
                  minLength={10}
                  placeholder="Choose a new password"
                  required
                  type={showPassword ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
                <button
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="password-toggle"
                  type="button"
                  onClick={() => setShowPassword((c) => !c)}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </span>
            </label>

            <PasswordStrengthBar password={newPassword} />
            <PasswordRequirementsChecklist password={newPassword} />

            <label>
              Confirm new password
              <input
                placeholder="Repeat your new password"
                required
                type={showPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </label>

            {error ? <div className="notice error">{error}</div> : null}

            <button
              className="gradient-button"
              disabled={
                isLoading ||
                !newPassword ||
                !confirmPassword ||
                !passwordValid ||
                newPassword !== confirmPassword
              }
              type="submit"
            >
              {isLoading ? "Updating..." : "Set new password"}
            </button>

            <button
              className="link-button"
              type="button"
              onClick={() => onNavigate("/login")}
            >
              Back to sign in
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
