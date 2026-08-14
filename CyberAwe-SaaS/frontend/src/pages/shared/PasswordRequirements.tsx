import { Check, X } from "lucide-react";

type PasswordRequirement = {
  label: string;
  test: (password: string) => boolean;
};

// Mirrors backend/src/modules/auth/passwordReset.service.ts newPasswordSchema exactly —
// keep both in sync if the rule ever changes.
export const PASSWORD_REQUIREMENTS: PasswordRequirement[] = [
  { label: "At least 10 characters", test: (pw) => pw.length >= 10 },
  { label: "One uppercase letter (A-Z)", test: (pw) => /[A-Z]/.test(pw) },
  { label: "One number (0-9)", test: (pw) => /[0-9]/.test(pw) },
  { label: "One special character (e.g. ! @ # $)", test: (pw) => /[^A-Za-z0-9]/.test(pw) }
];

// Red -> orange -> yellow -> green as requirements are met, indexed by (metCount - 1).
const STRENGTH_COLORS = ["#f87171", "#fb923c", "#facc15", "#4ade80"];

export function passwordMeetsRequirements(password: string) {
  return PASSWORD_REQUIREMENTS.every((requirement) => requirement.test(password));
}

export function PasswordStrengthBar({ password }: { password: string }) {
  const metCount = PASSWORD_REQUIREMENTS.filter((requirement) => requirement.test(password)).length;
  const percent = (metCount / PASSWORD_REQUIREMENTS.length) * 100;
  const color = STRENGTH_COLORS[Math.max(0, metCount - 1)];

  return (
    <div className="password-strength-track">
      <div className="password-strength-fill" style={{ background: color, width: `${percent}%` }} />
    </div>
  );
}

export function PasswordRequirementsChecklist({ password }: { password: string }) {
  return (
    <ul className="password-requirements-list">
      {PASSWORD_REQUIREMENTS.map((requirement) => {
        const met = requirement.test(password);
        return (
          <li className={met ? "met" : ""} key={requirement.label}>
            {met ? <Check size={14} /> : <X size={14} />}
            <span>{requirement.label}</span>
          </li>
        );
      })}
    </ul>
  );
}
