import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { acceptPrivacyPolicy } from "../../lib/api";
import { PRIVACY_POLICY_VERSION, PrivacyPolicyContent } from "../shared/PrivacyPolicyContent";

export function PrivacyConsentPage({
  token,
  displayName,
  onAccepted,
  onDecline
}: {
  token: string;
  displayName: string;
  onAccepted: () => void;
  onDecline: () => void;
}) {
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  async function handleAccept() {
    setError("");
    setIsLoading(true);

    try {
      await acceptPrivacyPolicy(token, PRIVACY_POLICY_VERSION);
      onAccepted();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "We could not save your acceptance. Check your connection and try again."
      );
      setIsLoading(false);
    }
  }

  return (
    <div className="login-screen">
      <div className="login-card privacy-consent-card">
        <div className="login-brand">
          <ShieldCheck size={28} />
          <strong>CyberAw3h</strong>
        </div>

        <span className="kicker">Before you start</span>
        <h2>Privacy notice</h2>
        <p>
          Welcome, {displayName}. Please read how CyberAw3h handles your personal information. You need to accept
          this notice before you can use your account.
        </p>

        <div className="privacy-consent-scroll" tabIndex={0} aria-label="Privacy notice text">
          <PrivacyPolicyContent />
        </div>

        <label className="privacy-consent-check">
          <input
            autoFocus
            checked={agreed}
            type="checkbox"
            onChange={(event) => setAgreed(event.target.checked)}
          />
          <span>I have read and understand the CyberAw3h privacy notice.</span>
        </label>

        {error ? <div className="notice error">{error}</div> : null}

        <button
          className="gradient-button"
          disabled={!agreed || isLoading}
          title={agreed ? "Accept the privacy notice and continue" : "Tick the box above to continue"}
          type="button"
          onClick={handleAccept}
        >
          {isLoading ? "Saving..." : "Accept and continue"}
        </button>
        <button
          className="privacy-consent-decline"
          disabled={isLoading}
          title="Sign out without accepting"
          type="button"
          onClick={onDecline}
        >
          Decline and sign out
        </button>
      </div>
    </div>
  );
}
