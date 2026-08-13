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
  { label: "One number (0-9)", test: (pw) => /[0-9]/.test(pw) }
];

export function passwordMeetsRequirements(password: string) {
  return PASSWORD_REQUIREMENTS.every((requirement) => requirement.test(password));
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
