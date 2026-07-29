import { type FormEvent, useState } from "react";
import { CheckCircle2, Eye, EyeOff, LockKeyhole } from "lucide-react";
import { changePassword } from "../../lib/api";

function getPasswordStrength(pw: string): { score: number; label: string; color: string } {
  if (!pw) return { score: 0, label: "", color: "#334155" };
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  if (score <= 1) return { score: (score / 5) * 100, label: "Weak", color: "#f87171" };
  if (score <= 2) return { score: (score / 5) * 100, label: "Fair", color: "#fbbf24" };
  if (score <= 3) return { score: (score / 5) * 100, label: "Good", color: "#60a5fa" };
  return { score: (score / 5) * 100, label: "Strong", color: "#4ade80" };
}

export function ChangePasswordRequiredPage({
  token,
  onPasswordChanged
}: {
  token: string;
  onPasswordChanged: () => void;
}) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const strength = getPasswordStrength(newPassword);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    if (strength.score < 40) {
      setError("Password is too weak. Use at least 10 characters with mixed case and a number.");
      return;
    }

    setIsLoading(true);

    try {
      await changePassword(token, { currentPassword, newPassword });
      setSuccess(true);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to update your password.");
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
            <p>Your password has been changed. Continuing you into CyberAw3h...</p>
            <button className="gradient-button" type="button" onClick={onPasswordChanged}>
              Continue
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <span className="kicker">Account Security</span>
            <h2>Set your password</h2>
            <p>
              Your account was just created with a temporary password. Enter it below, then choose a new
              password only you know.
            </p>

            <label>
              Temporary password
              <input
                autoFocus
                placeholder="The temporary password from your welcome email"
                required
                type={showPassword ? "text" : "password"}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </label>

            <label>
              New password
              <span className="password-input-shell">
                <input
                  minLength={10}
                  placeholder="At least 10 characters"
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

            {newPassword ? (
              <div className="password-strength-meter">
                <div className="password-strength-bar">
                  <div
                    className="password-strength-bar-fill"
                    style={{ width: `${strength.score}%`, background: strength.color }}
                  />
                </div>
                <span className="password-strength-label" style={{ color: strength.color }}>
                  {strength.label}
                </span>
              </div>
            ) : null}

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
              disabled={isLoading || !currentPassword || !newPassword || !confirmPassword}
              type="submit"
            >
              {isLoading ? "Updating..." : "Set new password"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
