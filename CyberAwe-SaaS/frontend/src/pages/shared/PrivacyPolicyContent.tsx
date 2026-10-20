// Must match PRIVACY_POLICY_VERSION in backend/src/modules/auth/auth.service.ts.
export const PRIVACY_POLICY_VERSION = "2026-10-20";
export const PRIVACY_POLICY_LAST_UPDATED = "20 October 2026";

// User-facing privacy notice. The engineering draft it was written from, with
// its open legal questions, is docs/privacy-policy-draft.md.
export function PrivacyPolicyContent() {
  return (
    <div className="privacy-policy-content">
      <p className="privacy-policy-meta">Last updated: {PRIVACY_POLICY_LAST_UPDATED}</p>

      <h3>Who this notice is for</h3>
      <p>
        CyberAw3h is a cybersecurity awareness platform that your organization (your university, employer or
        institution) has signed up for. This notice explains what personal information CyberAw3h processes when
        you use it, why, and what rights you have under the Protection of Personal Information Act (POPIA).
        Your organization decides why your training is required; CyberAw3h processes your information on its
        behalf.
      </p>

      <h3>What we collect</h3>
      <ul>
        <li><strong>Identity details</strong> such as your name, email address, department and role, so we can create your account and assign the right training.</li>
        <li><strong>Sign-in details</strong>: your password is stored only as a one-way hash and is never visible to anyone, including administrators.</li>
        <li><strong>Learning activity</strong>: baseline assessment answers, quiz attempts, scores and completed training.</li>
        <li><strong>Simulation and game activity</strong>: whether you opened, clicked or reported a simulated phishing email, and your game results.</li>
        <li><strong>Risk scores</strong>: a score per topic calculated from the activity above, used to personalize your training.</li>
        <li><strong>Security logs</strong>: IP address, browser type, sign-in times and important account actions, used to keep the platform secure.</li>
      </ul>

      <h3>How we use it</h3>
      <ul>
        <li>To give you training that matches your strengths and weak areas.</li>
        <li>To show your organization&apos;s administrators your progress and their organization-wide risk picture.</li>
        <li>To protect your account and detect misuse.</li>
      </ul>
      <p>We do not sell your information, and we do not use advertising or third-party tracking on the platform.</p>

      <h3>Who can see it</h3>
      <p>
        Only authorized administrators in <strong>your own organization</strong> can see your training records.
        Other organizations using CyberAw3h can never see your data. Each organization&apos;s data is kept
        separate at both the application and database level. Our hosting and email providers process data only
        to run the service.
      </p>

      <h3>How long we keep it</h3>
      <p>
        Your information is kept while your account is active. When your organization&apos;s administrator erases
        your account, your name and email are replaced with an anonymous placeholder. Training records are kept
        only in anonymized form for your organization&apos;s overall statistics. Security audit entries cannot be
        changed after they are written, so they keep the email address that was in use at the time.
      </p>

      <h3>Your rights</h3>
      <ul>
        <li><strong>Access your data</strong>: go to your Profile page and choose &quot;Download my data&quot;.</li>
        <li><strong>Correct your data</strong>: update your details in Settings, or ask your administrator.</li>
        <li><strong>Delete your data</strong>: ask your organization&apos;s administrator to erase your account.</li>
        <li><strong>Object or complain</strong>: contact your organization&apos;s administrator first. You may also complain to the Information Regulator of South Africa.</li>
      </ul>

      <h3>How we protect it</h3>
      <p>
        Encrypted connections (HTTPS), hashed passwords, sign-in rate limits and account lockouts, sessions that
        can be revoked, and a tamper-evident audit log of security-relevant actions.
      </p>

      <h3>Changes to this notice</h3>
      <p>
        If this notice changes in a meaningful way, you will be asked to review and accept the new version the next
        time you sign in.
      </p>
    </div>
  );
}
