import { type FormEvent, useEffect, useMemo, useState } from "react";
import {
  Award,
  BadgeCheck,
  CalendarClock,
  Download,
  Eye,
  EyeOff,
  Gamepad2,
  GraduationCap,
  IdCard,
  LockKeyhole,
  ShieldCheck,
  Sparkles,
  Trophy,
  UsersRound
} from "lucide-react";
import {
  type AdaptiveFeed,
  type Certificate,
  type GameProfile,
  type LoginResponse,
  type TrainingAssignment,
  changePassword,
  downloadCertificate,
  exportMyData,
  getAdaptiveFeed,
  getGameProfile,
  getMyCertificates,
  getMyTrainingAssignments
} from "../../lib/api";
import { formatCategory, formatRole } from "../routeUtils";
import { InitialsAvatar } from "../shared/InitialsAvatar";
import { MetricCard } from "../shared/MetricCard";
import { PageHeader } from "../shared/PageHeader";
import {
  PasswordRequirementsChecklist,
  PasswordStrengthBar,
  passwordMeetsRequirements
} from "../shared/PasswordRequirements";

export function ProfilePage({ session }: { session: LoginResponse }) {
  const [feed, setFeed] = useState<AdaptiveFeed | null>(null);
  const [gameProfile, setGameProfile] = useState<GameProfile | null>(null);
  const [assignments, setAssignments] = useState<TrainingAssignment[]>([]);
  const [notice, setNotice] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState("");
  const [isExportingData, setIsExportingData] = useState(false);
  const [exportNotice, setExportNotice] = useState("");
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [certificateNotice, setCertificateNotice] = useState("");
  const [downloadingCertificateId, setDownloadingCertificateId] = useState<string | null>(null);

  useEffect(() => {
    setIsLoading(true);
    Promise.all([
      getAdaptiveFeed(session.accessToken),
      getGameProfile(session.accessToken),
      getMyTrainingAssignments(session.accessToken)
    ])
      .then(([feedResponse, gameResponse, trainingResponse]) => {
        setFeed(feedResponse);
        setGameProfile(gameResponse.profile);
        setAssignments(trainingResponse.assignments);
      })
      .catch((error: Error) => setNotice(error.message))
      .finally(() => setIsLoading(false));

    getMyCertificates(session.accessToken)
      .then((response) => setCertificates(response.certificates))
      .catch(() => {
        // Non-critical for this page - the rest of the profile still works
        // without the certificates panel, so this fails silently rather than
        // surfacing a top-level page error.
      });
  }, [session.accessToken]);

  const completedAssignments = useMemo(
    () => assignments.filter((a) => a.completedAt).length,
    [assignments]
  );
  const completionRate = assignments.length
    ? Math.round((completedAssignments / assignments.length) * 100)
    : 0;
  const roleSummary = session.user.roles.map(formatRole).join(", ");
  const badges = buildBadges({
    completionRate,
    overallRisk: feed?.profile.overallRisk ?? null,
    completedSessions: gameProfile?.completedSessions ?? 0,
    reportReady: Boolean(feed?.simulationPlan)
  });
  const earnedBadgeCount = badges.filter((b) => b.earned).length;
  const passwordValid = passwordMeetsRequirements(newPassword);
  const passwordMismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;

  async function handleChangePassword(event: FormEvent) {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      setPasswordNotice("Passwords do not match.");
      return;
    }
    if (!passwordValid) {
      setPasswordNotice("Password does not meet all the requirements below yet.");
      return;
    }
    setIsChangingPassword(true);
    setPasswordNotice("");
    try {
      await changePassword(session.accessToken, { currentPassword, newPassword });
      setPasswordNotice("Password updated successfully.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setShowPasswordForm(false);
    } catch (error) {
      setPasswordNotice(error instanceof Error ? error.message : "Password change failed.");
    } finally {
      setIsChangingPassword(false);
    }
  }

  async function handleExportData() {
    setExportNotice("");
    setIsExportingData(true);
    try {
      const file = await exportMyData(session.accessToken);
      const url = URL.createObjectURL(file.content);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = file.fileName;
      anchor.click();
      URL.revokeObjectURL(url);
      setExportNotice("Your data export has downloaded.");
    } catch (error) {
      setExportNotice(error instanceof Error ? error.message : "Unable to export your data right now.");
    } finally {
      setIsExportingData(false);
    }
  }

  async function handleDownloadCertificate(certificate: Certificate) {
    setCertificateNotice("");
    setDownloadingCertificateId(certificate.id);
    try {
      const file = await downloadCertificate(session.accessToken, certificate.id);
      const url = URL.createObjectURL(file.content);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = file.fileName;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setCertificateNotice(error instanceof Error ? error.message : "Unable to download this certificate right now.");
    } finally {
      setDownloadingCertificateId(null);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Profile"
        title="Your cybersecurity identity"
        description="Badges, progress, risk posture, and account management in one place."
      />

      {notice ? <div className="notice">{notice}</div> : null}

      {/* Profile hero */}
      <div className="profile-hero-card">
        <InitialsAvatar name={session.user.displayName} size="xl" />
        <div className="profile-hero-info">
          <h2>{session.user.displayName}</h2>
          <span className="profile-hero-role">{roleSummary}</span>
          <span className="profile-hero-email">{session.user.email}</span>
          <div className="profile-hero-dept">
            <UsersRound size={14} />
            <span>{session.user.department ?? "Unassigned department"}</span>
            <span className="profile-sep">·</span>
            <span>{formatCategory(session.user.institutionCategory)}</span>
          </div>
        </div>
        <div className="profile-hero-badges-mini">
          <strong>{earnedBadgeCount}</strong>
          <span>badge{earnedBadgeCount !== 1 ? "s" : ""} earned</span>
        </div>
      </div>

      <section className="metric-grid">
        {isLoading
          ? Array.from({ length: 4 }, (_, i) => (
              <div className="metric-card skeleton-card" key={i} aria-hidden="true">
                <span className="skeleton skeleton-line short" />
                <span className="skeleton skeleton-line medium" />
              </div>
            ))
          : <>
              <MetricCard
                label="Personal Risk"
                value={feed?.profile.overallRisk === null ? "Baseline" : `${feed?.profile.overallRisk ?? 0}%`}
                icon={ShieldCheck}
                tone="cyan"
              />
              <MetricCard label="Training" value={`${completionRate}%`} icon={GraduationCap} tone="green" />
              <MetricCard label="XP" value={`${feed?.profile.xp ?? gameProfile?.xp ?? 0}`} icon={Trophy} tone="violet" />
              <MetricCard
                label="Cyber Chips"
                value={`${feed?.profile.cyberChips ?? gameProfile?.chips ?? 0}/${feed?.profile.maxCyberChips ?? gameProfile?.maxChips ?? 0}`}
                icon={Gamepad2}
                tone="blue"
              />
            </>}
      </section>

      <section className="content-grid">
        {/* Identity details */}
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Identity and Access</span>
              <h2>{formatCategory(session.user.institutionCategory)}</h2>
            </div>
            <UsersRound size={22} />
          </div>
          <div className="profile-identity-grid">
            <div><IdCard size={18} /><span>Email</span><strong>{session.user.email}</strong></div>
            <div><UsersRound size={18} /><span>Department</span><strong>{session.user.department ?? "Unassigned"}</strong></div>
            <div><BadgeCheck size={18} /><span>Role access</span><strong>{roleSummary}</strong></div>
            <div>
              <CalendarClock size={18} />
              <span>Session expires</span>
              <strong>{new Date(session.session.expiresAt).toLocaleString()}</strong>
            </div>
          </div>
        </article>

        {/* Security posture */}
        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Security Posture</span>
              <h2>{feed?.profile.highestRisk?.topic ?? "Baseline pending"}</h2>
            </div>
            <LockKeyhole size={22} />
          </div>
          <div className="risk-list">
            <div className="risk-item">
              <span>Risk confidence</span>
              <strong>{feed?.profile.riskModel?.confidence ?? "None"}</strong>
            </div>
            <div className="risk-item">
              <span>Signals observed</span>
              <strong>{feed?.profile.riskModel?.signalCount ?? 0}</strong>
            </div>
            <div className="risk-item">
              <span>Next simulation</span>
              <strong>{feed?.simulationPlan.difficulty ?? "Adaptive"}</strong>
            </div>
          </div>
        </article>

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Activity Trail</span>
              <h2>Learning movement</h2>
            </div>
            <Sparkles size={22} />
          </div>
          <div className="timeline-list">
            <div className="timeline-item">
              <strong>{completedAssignments} training item{completedAssignments !== 1 ? "s" : ""} completed</strong>
              <span>{assignments.length - completedAssignments} still open</span>
            </div>
            <div className="timeline-item">
              <strong>{gameProfile?.completedSessions ?? 0} game session{gameProfile?.completedSessions !== 1 ? "s" : ""} completed</strong>
              <span>{gameProfile?.nextRegenerationAt ? "Chip regeneration scheduled" : "Game energy available"}</span>
            </div>
            <div className="timeline-item">
              <strong>{feed?.profile.highestRisk?.topic ?? "No dominant risk yet"}</strong>
              <span>{feed?.profile.highestRisk ? "Top remediation topic" : "Complete a signal event to personalize"}</span>
            </div>
          </div>
        </article>
      </section>

      {/* Badges */}
      <section className="content-grid stack-section">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Progress Identity</span>
              <h2>Earned capability badges</h2>
            </div>
            <Award size={22} />
          </div>
          <div className="badge-gallery">
            {badges.map((badge) => (
              <div className={badge.earned ? "badge-tile is-earned" : "badge-tile"} key={badge.title}>
                <badge.icon size={20} />
                <strong>{badge.title}</strong>
                <span>{badge.detail}</span>
                {badge.earned ? <span className="badge-earned-tag">Earned</span> : null}
              </div>
            ))}
          </div>
        </article>

        {/* Activity trail */}
      </section>

      {/* Change password */}
      <section className="content-grid stack-section">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Account Security</span>
              <h2>Password management</h2>
            </div>
            <LockKeyhole size={22} />
          </div>

          {passwordNotice ? (
            <div className={`notice ${passwordNotice.includes("success") ? "" : "error"}`}>
              {passwordNotice}
            </div>
          ) : null}

          {!showPasswordForm
            ? <div className="profile-password-row">
                <div>
                  <strong>Change your password</strong>
                  <span>Use a strong, unique password for your CyberAw3h account.</span>
                </div>
                <button
                  className="secondary-action"
                  type="button"
                  onClick={() => { setShowPasswordForm(true); setPasswordNotice(""); }}
                >
                  Change password
                </button>
              </div>
            : <form className="password-change-form" onSubmit={(e) => void handleChangePassword(e)}>
                <label>
                  Current password
                  <span className="password-input-shell">
                    <input
                      autoComplete="current-password"
                      type={showCurrent ? "text" : "password"}
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Your current password"
                    />
                    <button
                      aria-label={showCurrent ? "Hide" : "Show"}
                      className="password-toggle"
                      type="button"
                      onClick={() => setShowCurrent((c) => !c)}
                    >
                      {showCurrent ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </span>
                </label>

                <label>
                  New password
                  <span className="password-input-shell">
                    <input
                      autoComplete="new-password"
                      type={showNew ? "text" : "password"}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Choose a strong new password"
                    />
                    <button
                      aria-label={showNew ? "Hide" : "Show"}
                      className="password-toggle"
                      type="button"
                      onClick={() => setShowNew((c) => !c)}
                    >
                      {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </span>
                  <PasswordStrengthBar password={newPassword} />
                  <PasswordRequirementsChecklist password={newPassword} />
                </label>

                <label>
                  Confirm new password
                  <input
                    autoComplete="new-password"
                    className={passwordMismatch ? "is-invalid" : confirmPassword && !passwordMismatch ? "is-valid" : ""}
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat new password"
                  />
                  {passwordMismatch ? <span className="field-error">Passwords do not match.</span> : null}
                </label>

                <div className="form-row-actions">
                  <button
                    className="gradient-button"
                    disabled={
                      isChangingPassword ||
                      !currentPassword ||
                      !confirmPassword ||
                      !passwordValid ||
                      passwordMismatch
                    }
                    type="submit"
                  >
                    {isChangingPassword ? "Updating…" : "Update password"}
                  </button>
                  <button
                    className="link-button"
                    type="button"
                    onClick={() => {
                      setShowPasswordForm(false);
                      setCurrentPassword("");
                      setNewPassword("");
                      setConfirmPassword("");
                      setPasswordNotice("");
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </form>}
        </article>
      </section>

      {/* Certificates — only ever shown if this learner has actually earned one; re-downloadable in case the original email was lost */}
      {certificates.length ? (
        <section className="content-grid stack-section">
          <article className="glass-panel wide-panel">
            <div className="panel-heading">
              <div>
                <span className="kicker">Recognition</span>
                <h2>Your certificates</h2>
              </div>
              <Award size={22} />
            </div>

            {certificateNotice ? <div className="notice error">{certificateNotice}</div> : null}

            <div className="draft-list">
              {certificates.map((certificate) => (
                <div className="draft-row" key={certificate.id}>
                  <div>
                    <strong>{certificate.programmeLabel}</strong>
                    <span>
                      Issued {new Date(certificate.createdAt).toLocaleDateString()} · Ranked #{certificate.departmentRankAtIssue} of
                      the top {certificate.topNPerDepartment} in department ({certificate.riskScoreAtIssue}% risk score, below the{" "}
                      {certificate.riskThresholdUsed}% threshold)
                    </span>
                  </div>
                  <button
                    className="secondary-action"
                    disabled={downloadingCertificateId === certificate.id}
                    type="button"
                    onClick={() => void handleDownloadCertificate(certificate)}
                  >
                    <Download size={16} /> {downloadingCertificateId === certificate.id ? "Preparing…" : "Download"}
                  </button>
                </div>
              ))}
            </div>
          </article>
        </section>
      ) : null}

      {/* Your data — GDPR/POPIA right of access and data portability */}
      <section className="content-grid stack-section">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Your Data</span>
              <h2>Download your data</h2>
            </div>
            <Download size={22} />
          </div>

          {exportNotice ? <div className="notice">{exportNotice}</div> : null}

          <div className="profile-password-row">
            <div>
              <strong>Export everything CyberAw3h holds about you</strong>
              <span>
                Downloads a JSON file with your profile, risk scores, training and quiz history, simulation and game
                evidence, and notifications.
              </span>
            </div>
            <button className="secondary-action" disabled={isExportingData} type="button" onClick={() => void handleExportData()}>
              <Download size={16} /> {isExportingData ? "Preparing…" : "Download my data"}
            </button>
          </div>
        </article>
      </section>
    </>
  );
}

function buildBadges({
  completionRate,
  overallRisk,
  completedSessions,
  reportReady
}: {
  completionRate: number;
  overallRisk: number | null;
  completedSessions: number;
  reportReady: boolean;
}) {
  return [
    {
      title: "Awareness Starter",
      detail: "Enrolled in the organization awareness program.",
      icon: LockKeyhole,
      earned: true
    },
    {
      title: "Training Momentum",
      detail: "Reach 50% training completion.",
      icon: GraduationCap,
      earned: completionRate >= 50
    },
    {
      title: "Risk Reducer",
      detail: "Keep personal risk at or below 30.",
      icon: ShieldCheck,
      earned: overallRisk !== null && overallRisk <= 30
    },
    {
      title: "Game Operator",
      detail: "Complete at least one practice stage.",
      icon: Gamepad2,
      earned: completedSessions > 0
    },
    {
      title: "Phishing Watch",
      detail: "Simulation plan activated for behavior signals.",
      icon: BadgeCheck,
      earned: reportReady
    },
    {
      title: "Full Completion",
      detail: "Complete all assigned training modules.",
      icon: Trophy,
      earned: completionRate >= 100
    }
  ];
}
