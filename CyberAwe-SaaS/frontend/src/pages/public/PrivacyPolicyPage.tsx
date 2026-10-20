import { ArrowLeft, ShieldCheck } from "lucide-react";
import { PrivacyPolicyContent } from "../shared/PrivacyPolicyContent";

export function PrivacyPolicyPage({
  homePath,
  onNavigate
}: {
  homePath: string;
  onNavigate: (path: string) => void;
}) {
  return (
    <div className="login-screen privacy-policy-screen">
      <div className="login-card privacy-policy-card">
        <div className="login-brand">
          <ShieldCheck size={28} />
          <strong>CyberAw3h</strong>
        </div>

        <span className="kicker">Legal</span>
        <h2>Privacy notice</h2>

        <PrivacyPolicyContent />

        <button
          className="privacy-policy-back"
          title="Return to the home page"
          type="button"
          onClick={() => onNavigate(homePath)}
        >
          <ArrowLeft size={16} />
          Back to home
        </button>
      </div>
    </div>
  );
}
