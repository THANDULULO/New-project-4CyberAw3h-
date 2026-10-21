import {
  type CSSProperties,
  type Dispatch,
  type FormEvent,
  type SetStateAction,
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useState
} from "react";
import {
  Activity,
  AlertTriangle,
  Award,
  Brain,
  Building2,
  CheckCircle2,
  Clock3,
  Cpu,
  Database,
  FileWarning,
  FileText,
  Filter,
  Gauge,
  Gamepad2,
  GraduationCap,
  KeyRound,
  Plus,
  Save,
  Search,
  ShieldCheck,
  ShieldOff,
  Siren,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UploadCloud,
  UsersRound
} from "lucide-react";
import {
  type BaselineQuestion,
  type AdminAnalyticsInsights,
  type DashboardMetrics,
  type Department,
  type RiskScore,
  type TenantSector,
  type TenantUser,
  type UserImportCredential,
  type UserImportError,
  type UserImportRecord,
  type UserImportRow,
  createDepartment,
  createUser,
  deactivateTenantUser,
  eraseTenantUser,
  generateUserRiskNarrative,
  getInstitutionSettings,
  getUserImports,
  importUsers as importInstitutionUsers,
  issueCertificates,
  previewCertificateIssuance,
  resetTenantUserPassword,
  submitBaseline,
  updateUser
} from "../../lib/api";
import { AnimatedNumber } from "../../components/AnimatedNumber";
import { formatCategory, formatRole } from "../routeUtils";
import { ErrorPage } from "../shared/ErrorPage";
import { MetricCard } from "../shared/MetricCard";
import { RouteFallback } from "../shared/RouteFallback";
import { type View } from "../types";

const NotificationsCenterPage = lazy(() =>
  import("../shared/NotificationsCenterPage").then((module) => ({ default: module.NotificationsCenterPage }))
);
const AdminAnnouncementsPage = lazy(() =>
  import("./AdminAnnouncementsPage").then((module) => ({ default: module.AdminAnnouncementsPage }))
);
const AdminFeedbackPage = lazy(() => import("./AdminFeedbackPage").then((module) => ({ default: module.AdminFeedbackPage })));
const AdminSettingsPage = lazy(() => import("./AdminSettingsPage").then((module) => ({ default: module.AdminSettingsPage })));
const AdminSessionsPage = lazy(() => import("./AdminSessionsPage").then((module) => ({ default: module.AdminSessionsPage })));
const AdminAuditPage = lazy(() => import("./AdminAuditPage").then((module) => ({ default: module.AdminAuditPage })));
const CampaignDetailPage = lazy(() => import("./CampaignDetailPage").then((module) => ({ default: module.CampaignDetailPage })));
const CampaignsPage = lazy(() => import("./CampaignsPage").then((module) => ({ default: module.CampaignsPage })));
const CyberModStorePage = lazy(() => import("./CyberModStorePage").then((module) => ({ default: module.CyberModStorePage })));
const ReportsPage = lazy(() => import("./ReportsPage").then((module) => ({ default: module.ReportsPage })));
const AdminBillingPage = lazy(() => import("./AdminBillingPage").then((module) => ({ default: module.AdminBillingPage })));

const knownAdminRoutes = new Set([
  "/admin/analytics",
  "/admin/users",
  "/admin/departments",
  "/admin/cybermodstore",
  "/admin/cybermodstore/library",
  "/admin/cybermodstore/quiz",
  "/admin/cybermodstore/ai",
  "/admin/campaigns",
  "/admin/communications",
  "/admin/notifications",
  "/admin/settings",
  "/admin/reports",
  "/admin/audit",
  "/admin/sessions",
  "/admin/feedback",
  "/admin/billing"
]);

export function AdminRoute({
  path,
  view,
  setView,
  metrics,
  departments,
  users,
  questions,
  risks,
  overallRisk,
  analyticsInsights,
  analyticsUnavailable,
  token,
  refreshWorkspace,
  isLoadingWorkspace,
  onNavigate
}: {
  path: string;
  view: View;
  setView: Dispatch<SetStateAction<View>>;
  metrics: DashboardMetrics;
  departments: Department[];
  users: TenantUser[];
  questions: BaselineQuestion[];
  risks: RiskScore[];
  overallRisk: number | null;
  analyticsInsights: AdminAnalyticsInsights;
  analyticsUnavailable: boolean;
  token: string;
  refreshWorkspace: () => void;
  isLoadingWorkspace: boolean;
  onNavigate: (path: string) => void;
}) {
  useEffect(() => {
    if (path === "/admin/users") setView("people");
    else if (path === "/admin/departments") setView("departments");
    else if (path === "/admin/analytics") setView("dashboard");
  }, [path, setView]);

  const campaignDetailMatch = path.match(/^\/admin\/campaigns\/([^/]+)$/);

  if (path.startsWith("/admin") && !knownAdminRoutes.has(path) && !campaignDetailMatch) {
    return (
      <ErrorPage
        type="404"
        defaultRoute="/admin/analytics"
        onNavigate={onNavigate}
      />
    );
  }

  if (path === "/admin/cybermodstore") {
    return (
      <Suspense fallback={<RouteFallback label="Loading CyberModStore..." />}>
        <CyberModStorePage token={token} onNavigate={onNavigate} mode="marketplace" />
      </Suspense>
    );
  }

  if (path === "/admin/cybermodstore/library") {
    return (
      <Suspense fallback={<RouteFallback label="Loading CyberModStore..." />}>
        <CyberModStorePage token={token} onNavigate={onNavigate} mode="library" />
      </Suspense>
    );
  }

  if (path === "/admin/cybermodstore/quiz") {
    return (
      <Suspense fallback={<RouteFallback label="Loading CyberModStore..." />}>
        <CyberModStorePage token={token} onNavigate={onNavigate} mode="quiz" />
      </Suspense>
    );
  }

  if (path === "/admin/cybermodstore/ai") {
    return (
      <Suspense fallback={<RouteFallback label="Loading CyberModStore..." />}>
        <CyberModStorePage token={token} onNavigate={onNavigate} mode="ai" />
      </Suspense>
    );
  }

  if (campaignDetailMatch) {
    return (
      <Suspense fallback={<RouteFallback label="Loading campaign..." />}>
        <CampaignDetailPage
          campaignId={decodeURIComponent(campaignDetailMatch[1])}
          onNavigate={onNavigate}
          token={token}
        />
      </Suspense>
    );
  }

  if (path === "/admin/campaigns") {
    return (
      <Suspense fallback={<RouteFallback label="Loading campaigns..." />}>
        <CampaignsPage token={token} onNavigate={onNavigate} />
      </Suspense>
    );
  }

  if (path === "/admin/communications") {
    return (
      <Suspense fallback={<RouteFallback label="Loading communications..." />}>
        <AdminAnnouncementsPage token={token} />
      </Suspense>
    );
  }

  if (path === "/admin/feedback") {
    return (
      <Suspense fallback={<RouteFallback label="Loading feedback..." />}>
        <AdminFeedbackPage token={token} />
      </Suspense>
    );
  }

  if (path === "/admin/settings") {
    return (
      <Suspense fallback={<RouteFallback label="Loading settings..." />}>
        <AdminSettingsPage token={token} />
      </Suspense>
    );
  }

  if (path === "/admin/notifications") {
    return (
      <Suspense fallback={<RouteFallback label="Loading notifications..." />}>
        <NotificationsCenterPage token={token} onNavigate={onNavigate} />
      </Suspense>
    );
  }

  if (path === "/admin/reports") {
    return (
      <Suspense fallback={<RouteFallback label="Loading reports..." />}>
        <ReportsPage token={token} onNavigate={onNavigate} />
      </Suspense>
    );
  }

  if (path === "/admin/audit") {
    return (
      <Suspense fallback={<RouteFallback label="Loading audit trail..." />}>
        <AdminAuditPage token={token} />
      </Suspense>
    );
  }

  if (path === "/admin/sessions") {
    return (
      <Suspense fallback={<RouteFallback label="Loading sessions..." />}>
        <AdminSessionsPage token={token} />
      </Suspense>
    );
  }

  if (path === "/admin/billing") {
    return (
      <Suspense fallback={<RouteFallback label="Loading billing..." />}>
        <AdminBillingPage token={token} />
      </Suspense>
    );
  }

  if (view === "people") {
    return (
      <UsersView
        token={token}
        departments={departments}
        users={users}
        onChanged={refreshWorkspace}
      />
    );
  }

  if (view === "departments") {
    return (
      <DepartmentsView
        token={token}
        departments={departments}
        users={users}
        onChanged={refreshWorkspace}
      />
    );
  }

  if (view === "assessment") {
    return (
      <AssessmentView
        token={token}
        questions={questions}
        risks={risks}
        overallRisk={overallRisk}
        onChanged={refreshWorkspace}
      />
    );
  }

  return (
    <DashboardView
      analyticsInsights={analyticsInsights}
      analyticsUnavailable={analyticsUnavailable}
      isLoading={isLoadingWorkspace}
      onRetry={refreshWorkspace}
      metrics={metrics}
      risks={risks}
      users={users}
      onNavigate={onNavigate}
    />
  );
}

function DashboardView({
  metrics,
  risks,
  users,
  analyticsInsights,
  analyticsUnavailable,
  isLoading,
  onRetry,
  onNavigate
}: {
  metrics: DashboardMetrics;
  risks: RiskScore[];
  users: TenantUser[];
  analyticsInsights: AdminAnalyticsInsights;
  analyticsUnavailable: boolean;
  isLoading: boolean;
  onRetry: () => void;
  onNavigate: (path: string) => void;
}) {
  const topRisks = risks.slice(0, 4);
  const topInstitutionRisks = analyticsInsights.topRiskTopics?.length
    ? analyticsInsights.topRiskTopics
    : topRisks;
  const behavioralForecast = analyticsInsights.behavioralRiskForecast;
  const forecastDrivers = behavioralForecast?.drivers.length
    ? behavioralForecast.drivers
    : ["No predictive drivers yet. Run baseline assessments and simulations to start modelling."];
  const maxDistribution = Math.max(1, ...analyticsInsights.riskDistribution.map((bucket) => bucket.count));
  const maxTrend = Math.max(
    1,
    ...analyticsInsights.trainingTrend.map((month) => Math.max(month.assigned, month.completed))
  );
  const strongestDepartmentSignal =
    analyticsInsights.departmentRisk.find((department) => department.averageRisk !== null) ??
    analyticsInsights.departmentRisk[0];

  if (isLoading) {
    return (
      <>
        <section className="metric-grid">
          {[1, 2, 3, 4].map((i) => (
            <div className="glass-panel" key={i} style={{ minHeight: 80, padding: "18px 16px" }}>
              <span className="skeleton skeleton-line short" />
              <span className="skeleton skeleton-line medium" style={{ marginTop: 10 }} />
            </div>
          ))}
        </section>
        <section className="content-grid">
          <div className="glass-panel wide-panel" style={{ minHeight: 200, padding: "28px 24px" }}>
            <span className="skeleton skeleton-line medium" />
            <span className="skeleton skeleton-line full" style={{ marginTop: 12 }} />
            <span className="skeleton skeleton-line full" style={{ marginTop: 8 }} />
            <span className="skeleton skeleton-line short" style={{ marginTop: 8 }} />
          </div>
        </section>
      </>
    );
  }

  if (analyticsUnavailable) {
    return (
      <section className="content-grid">
        <div className="glass-panel wide-panel" style={{ padding: "28px 24px" }}>
          <span className="kicker">Analytics unavailable</span>
          <h2>We could not load your analytics</h2>
          <p className="panel-copy">
            No figures are shown rather than showing numbers that might be wrong. Check your connection and try again.
          </p>
          <button className="gradient-button" type="button" onClick={onRetry}>
            Try again
          </button>
        </div>
      </section>
    );
  }

  const readinessKnown = analyticsInsights.readinessScore !== null;
  const riskKnown = (analyticsInsights.riskSignalCount ?? 1) > 0;
  const lastUpdated = new Date().toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

  return (
    <>
      <div className="dashboard-last-updated">
        <Clock3 size={13} />
        <span>Updated {lastUpdated}</span>
      </div>

      <section className="metric-grid">
        <MetricCard
          label="Readiness"
          value={readinessKnown ? `${analyticsInsights.readinessScore}%` : "—"}
          icon={Brain}
          tone="cyan"
          onClick={() => onNavigate("/admin/reports")}
        />
        <MetricCard
          label="Completion"
          value={`${metrics.completionRate}%`}
          icon={GraduationCap}
          tone="green"
          onClick={() => onNavigate("/admin/campaigns")}
        />
        <MetricCard
          label="High Risk Users"
          value={metrics.highRiskUsers.toString()}
          icon={Siren}
          tone="violet"
          onClick={() => onNavigate("/admin/users")}
        />
        <MetricCard
          label="Org Risk"
          value={riskKnown ? `${metrics.averageRisk}/100` : "—"}
          icon={Gauge}
          tone="blue"
          onClick={() => onNavigate("/admin/reports")}
        />
      </section>

      <section className="content-grid">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Executive Command Center</span>
              <h2>Human-risk readiness forecast</h2>
            </div>
            <Brain size={22} />
          </div>
          <div className="executive-summary">
            <div
              className="readiness-ring"
              style={{ "--score": analyticsInsights.readinessScore ?? 0 } as CSSProperties}
            >
              <strong>
                {readinessKnown ? <AnimatedNumber value={`${analyticsInsights.readinessScore}%`} /> : "—"}
              </strong>
              <span>{readinessKnown ? "Ready" : "No activity yet"}</span>
            </div>
            <div className="forecast-grid">
              <div>
                <span>Projected 30-day risk</span>
                <strong>
                  {analyticsInsights.projectedRiskIn30Days === null
                    ? "No baseline"
                    : <AnimatedNumber value={`${analyticsInsights.projectedRiskIn30Days}/100`} />}
                </strong>
              </div>
              <div>
                <span>Report response</span>
                <strong><AnimatedNumber value={`${analyticsInsights.reportResponseRate}%`} /></strong>
              </div>
              <div>
                <span>Engagement signal</span>
                <strong><AnimatedNumber value={`${analyticsInsights.engagementScore}%`} /></strong>
              </div>
              <div>
                <span>Evidence items</span>
                <strong><AnimatedNumber value={metrics.openComplianceItems} /></strong>
              </div>
            </div>
          </div>
        </article>

        <AdaptiveEnginePanel analyticsInsights={analyticsInsights} />

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Adaptive Signals</span>
              <h2>{strongestDepartmentSignal?.department ?? "Training priorities"}</h2>
            </div>
            <Siren size={22} />
          </div>
          <div className="risk-list">
            {(topInstitutionRisks.length ? topInstitutionRisks : seedRiskList()).map((risk) => (
              <div className="risk-item" key={risk.topic}>
                <span>
                  {risk.topic}
                  {risk.sources?.length ? <small>{risk.sources.join(" / ")}</small> : null}
                </span>
                <strong>{risk.score}</strong>
              </div>
            ))}
          </div>
          <p className="panel-copy">
            {users.length} active user(s) are currently contributing data to this institution view.
          </p>
        </article>
      </section>

      <section className="stack-section">
        <BehaviorEvidencePanel analyticsInsights={analyticsInsights} />
      </section>

      <section className="stack-section">
        <GameBehaviorPanel analyticsInsights={analyticsInsights} />
      </section>

      <section className="stack-section">
        <article className="glass-panel predictive-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Predictive Behavioural Analytics</span>
              <h2>{formatForecastTrend(behavioralForecast?.trend)}</h2>
            </div>
            <span className={`status-pill ${forecastTrendTone(behavioralForecast?.trend)}`}>
              {behavioralForecast?.trend ?? "Collecting"}
            </span>
            <Activity size={22} />
          </div>
          <div className="forecast-grid">
            <div>
              <span>Confidence</span>
              <strong>{formatForecastConfidence(behavioralForecast?.confidence)}</strong>
            </div>
            <div>
              <span>Risk delta</span>
              <strong className={forecastDeltaTone(behavioralForecast?.riskDelta)}>
                {formatForecastDelta(behavioralForecast?.riskDelta)}
              </strong>
            </div>
            <div className="predictive-intervention-card">
              <span>Intervention</span>
              <p>{behavioralForecast?.intervention ?? "Collect baseline signals before forecasting learner risk."}</p>
            </div>
          </div>
          <div className="admin-action-list">
            {forecastDrivers.map((driver) => (
              <div className="admin-action-row" key={driver}>
                <strong>DRIVER</strong>
                <div>
                  <span>{driver}</span>
                </div>
              </div>
            ))}
          </div>
        </article>
      </section>

      <section className="stack-section">
        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Risk Spread</span>
              <h2>User distribution</h2>
            </div>
            <AlertTriangle size={22} />
          </div>
          <div className="distribution-list">
            {analyticsInsights.riskDistribution.map((bucket) => (
              <div className="distribution-row" key={bucket.label}>
                <span>{bucket.label}</span>
                <div>
                  <i style={{ width: `${Math.max(5, (bucket.count / maxDistribution) * 100)}%` }} />
                </div>
                <strong>{bucket.count}</strong>
              </div>
            ))}
          </div>
        </article>
      </section>

      <section className="content-grid stack-section">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Departmental Vulnerability Heatmap</span>
              <h2>Risk posture by operating unit</h2>
            </div>
            <Activity size={22} />
          </div>
          <div className="heatmap">
            {analyticsInsights.departmentRisk.length === 0 ? (
              <p className="panel-copy">
                Department heatmaps activate once users are imported and baseline or behavior signals exist.
              </p>
            ) : (
              analyticsInsights.departmentRisk.map((department) => (
                  <div className="heat-row" key={department.departmentId}>
                    <span>
                      {department.department}
                      <small>{department.users} users / {department.completionRate}% complete</small>
                    </span>
                    <div>
                      <i style={{ width: `${department.averageRisk ?? 4}%` }} />
                    </div>
                    <strong>{department.averageRisk ?? 0}</strong>
                  </div>
                ))
            )}
          </div>
        </article>

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Action Queue</span>
              <h2>Management priorities</h2>
            </div>
            <SlidersHorizontal size={22} />
          </div>
          <div className="admin-action-list">
            {(analyticsInsights.recommendedActions.length
              ? analyticsInsights.recommendedActions
              : [
                  {
                    title: "Import users and run the first baseline assessment",
                    priority: "HIGH" as const,
                    rationale: "The dashboard needs real user signals before it can forecast human risk."
                  }
                ]
            ).map((action) => (
              <div className="admin-action-row" key={action.title}>
                <strong>{action.priority}</strong>
                <div>
                  <span>{action.title}</span>
                  <p>{action.rationale}</p>
                </div>
              </div>
            ))}
          </div>
        </article>

        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Role Intelligence</span>
              <h2>Risk by category</h2>
            </div>
            <UsersRound size={22} />
          </div>
          <div className="risk-list">
            {(analyticsInsights.categoryRisk.length ? analyticsInsights.categoryRisk : []).map((category) => (
              <div className="risk-item" key={category.category}>
                <span>{formatCategory(category.category)}</span>
                <strong>{category.averageRisk ?? 0}</strong>
              </div>
            ))}
            {analyticsInsights.categoryRisk.length === 0 ? (
              <p className="panel-copy">Category analysis appears after users have risk scores.</p>
            ) : null}
          </div>
        </article>
      </section>

      <section className="content-grid stack-section">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Program Movement</span>
              <h2>Training assigned vs completed</h2>
            </div>
            <FileText size={22} />
          </div>
          <div className="trend-chart">
            {analyticsInsights.trainingTrend.map((month) => (
              <div className="trend-column" key={month.key}>
                <div>
                  <i style={{ height: `${Math.max(4, (month.assigned / maxTrend) * 100)}%` }} />
                  <b style={{ height: `${Math.max(4, (month.completed / maxTrend) * 100)}%` }} />
                </div>
                <span>{month.label}</span>
              </div>
            ))}
          </div>
        </article>
      </section>

      <section className="content-grid stack-section">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Content Effectiveness</span>
              <h2>Campaign evidence</h2>
            </div>
            <GraduationCap size={22} />
          </div>
          <div className="module-list">
            {analyticsInsights.contentEffectiveness.length === 0 ? (
              <p className="panel-copy">
                Campaign effectiveness appears after content is assigned to users.
              </p>
            ) : (
              analyticsInsights.contentEffectiveness.map((campaign) => (
                <div className="content-module-row" key={campaign.campaignId}>
                  <div>
                    <strong>{campaign.campaign}</strong>
                    <span>
                      {campaign.topic} / {campaign.status}
                    </span>
                    <p>{campaign.module}</p>
                  </div>
                  <div className="content-module-meta">
                    <span>{campaign.assigned} assigned</span>
                    <span>{campaign.completed} completed</span>
                    <strong>{campaign.completionRate}%</strong>
                  </div>
                </div>
              ))
            )}
          </div>
        </article>

      </section>
    </>
  );
}

function BehaviorEvidencePanel({ analyticsInsights }: { analyticsInsights: AdminAnalyticsInsights }) {
  const evidence = analyticsInsights.behaviorEvidence;
  const summary = evidence.summary;
  const maxEventCount = Math.max(1, ...evidence.byEventType.map((event) => event.count));
  const hasEvidence = summary.totalEvents > 0;

  return (
    <article className="glass-panel game-intel-panel">
      <div className="panel-heading">
        <div>
          <span className="kicker">Behavior Evidence</span>
          <h2>Real learner activity trail</h2>
        </div>
        <Activity size={22} />
      </div>

      <div className="game-summary-strip">
        <div>
          <span>Total events</span>
          <strong>{summary.totalEvents}</strong>
        </div>
        <div>
          <span>Active learners</span>
          <strong>{summary.activeLearners}</strong>
        </div>
        <div>
          <span>Rushed attempts</span>
          <strong>{summary.rushedAttempts}</strong>
        </div>
        <div>
          <span>Avg duration</span>
          <strong>{summary.averageDurationSeconds === null ? "None" : formatEvidenceDuration(summary.averageDurationSeconds)}</strong>
        </div>
      </div>

      {hasEvidence ? (
        <div className="behavior-evidence-grid">
          <div className="game-intel-column">
            <div className="game-column-heading">
              <span>Evidence types</span>
              <small>Training, quiz, simulation, audio, and game activity</small>
            </div>
            {evidence.byEventType.map((event) => (
              <div className="game-behavior-row" key={event.eventType}>
                <div>
                  <strong>{event.label}</strong>
                  <span>{event.count} captured event(s)</span>
                </div>
                <div className="game-behavior-meter">
                  <i style={{ width: `${Math.max(8, (event.count / maxEventCount) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>

          <div className="game-intel-column">
            <div className="game-column-heading">
              <span>Department activity</span>
              <small>Operational evidence by group</small>
            </div>
            {evidence.departmentActivity.map((department) => (
              <div className="game-topic-row" key={department.departmentId ?? department.department}>
                <div>
                  <strong>{department.department}</strong>
                  <span>{department.users} learner(s) / {department.events} event(s)</span>
                  <p>
                    {department.quizSubmissions} quiz / {department.simulationActions} simulation /{" "}
                    {department.gameCompletions} game
                  </p>
                </div>
                <span className={department.rushedAttempts > 0 ? "status-pill warning" : "status-pill success"}>
                  {department.rushedAttempts} rushed
                </span>
              </div>
            ))}
          </div>

          <div className="game-intel-column">
            <div className="game-column-heading">
              <span>Recent learner events</span>
              <small>Latest auditable actions</small>
            </div>
            {evidence.recentEvents.slice(0, 6).map((event) => (
              <div className="game-learner-row" key={event.id}>
                <div>
                  <strong>{event.learner}</strong>
                  <span>{event.label} / {event.topic}</span>
                  <p>
                    {event.department}
                    {event.durationSeconds ? ` / ${formatEvidenceDuration(event.durationSeconds)}` : ""}
                    {event.riskLabel ? ` / ${event.riskLabel}` : ""}
                  </p>
                </div>
                <span className="status-pill">{new Date(event.createdAt).toLocaleDateString()}</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="empty-state compact">
          <Database size={24} />
          <strong>No behavior events captured yet</strong>
          <span>
            Events appear when learners open quizzes, finish attempts, play missions, use audio briefings, or run simulations.
          </span>
        </div>
      )}
    </article>
  );
}

function GameBehaviorPanel({ analyticsInsights }: { analyticsInsights: AdminAnalyticsInsights }) {
  const gameBehavior = analyticsInsights.gameBehavior;
  const summary = gameBehavior.summary;
  const maxBehaviorEvents = Math.max(1, ...gameBehavior.behaviorAreas.map((area) => area.events));
  const maxDepartmentSessions = Math.max(1, ...gameBehavior.departmentSignals.map((department) => department.sessions));
  const hasSignals = summary.sessions > 0;

  return (
    <article className="glass-panel game-intel-panel">
      <div className="panel-heading">
        <div>
          <span className="kicker">Game Behavior Intelligence</span>
          <h2>Mission telemetry feeding adaptive risk</h2>
        </div>
        <Gamepad2 size={22} />
      </div>

      <div className="game-summary-strip">
        <div>
          <span>Missions played</span>
          <strong>{summary.sessions}</strong>
        </div>
        <div>
          <span>Pass rate</span>
          <strong>{summary.passRate}%</strong>
        </div>
        <div>
          <span>Avg stars</span>
          <strong>{summary.averageStars}</strong>
        </div>
        <div>
          <span>Behavior signals</span>
          <strong>{summary.riskSignals}</strong>
        </div>
      </div>

      <div className="game-risk-impact-strip">
        <div>
          <span>Risk reduced</span>
          <strong>-{gameBehavior.riskScoreImpact.riskReducedBy}</strong>
        </div>
        <div>
          <span>Risk increased</span>
          <strong>+{gameBehavior.riskScoreImpact.riskIncreasedBy}</strong>
        </div>
        <p>{gameBehavior.riskScoreImpact.explanation}</p>
      </div>

      {hasSignals ? (
        <div className="game-intel-layout">
          <div className="game-intel-column">
            <div className="game-column-heading">
              <span>Behavior areas</span>
              <small>{summary.telemetryEvents} telemetry events</small>
            </div>
            {gameBehavior.behaviorAreas.map((area) => (
              <div className="game-behavior-row" key={area.behavior}>
                <div>
                  <strong>{area.label}</strong>
                  <span>{area.sessions} mission(s) / {area.events} event(s)</span>
                </div>
                <div className="game-behavior-meter">
                  <i style={{ width: `${Math.max(8, (area.events / maxBehaviorEvents) * 100)}%` }} />
                </div>
                <span className={`status-pill ${riskDeltaTone(area.riskDelta)}`}>
                  {formatRiskDelta(area.riskDelta)}
                </span>
              </div>
            ))}
          </div>

          <div className="game-intel-column">
            <div className="game-column-heading">
              <span>Risk topics</span>
              <small>Where game behavior changes scores</small>
            </div>
            {gameBehavior.topicRisk.map((topic) => (
              <div className="game-topic-row" key={topic.topic}>
                <div>
                  <strong>{topic.topic}</strong>
                  <span>{topic.sessions} mission(s) / {topic.passRate}% pass / {topic.averageStars} avg stars</span>
                  {topic.topReason ? <p>{topic.topReason}</p> : null}
                </div>
                <span className={`status-pill ${riskDeltaTone(topic.riskDelta)}`}>
                  {formatRiskDelta(topic.riskDelta)}
                </span>
              </div>
            ))}
          </div>

          <div className="game-intel-column">
            <div className="game-column-heading">
              <span>Weak topics from mistakes</span>
              <small>Remediation candidates</small>
            </div>
            {(gameBehavior.weakTopics.length ? gameBehavior.weakTopics : gameBehavior.topicRisk.slice(0, 3)).map((topic) => (
              <div className="game-topic-row" key={`weak-${topic.topic}`}>
                <div>
                  <strong>{topic.topic}</strong>
                  <span>{topic.sessions} mission(s) / {topic.passRate}% pass / {topic.averageStars} stars</span>
                  {topic.topReason ? <p>{topic.topReason}</p> : null}
                </div>
                <span className={`status-pill ${riskDeltaTone(topic.riskDelta)}`}>
                  {formatRiskDelta(topic.riskDelta)}
                </span>
              </div>
            ))}
          </div>

          <div className="game-intel-column">
            <div className="game-column-heading">
              <span>Improvement over time</span>
              <small>Score and risk movement</small>
            </div>
            {gameBehavior.improvementTrend.map((point) => (
              <div className="game-topic-row" key={point.key}>
                <div>
                  <strong>{point.label}</strong>
                  <span>{point.sessions} mission(s) / {point.passRate}% pass / {point.averageScore} avg score</span>
                </div>
                <span className={`status-pill ${riskDeltaTone(point.riskDelta)}`}>
                  {formatRiskDelta(point.riskDelta)}
                </span>
              </div>
            ))}
          </div>

          <div className="game-intel-column">
            <div className="game-column-heading">
              <span>Learner signals</span>
              <small>Players needing follow-up</small>
            </div>
            {gameBehavior.learnerSignals.map((learner) => (
              <div className="game-learner-row" key={learner.userId}>
                <div>
                  <strong>{learner.displayName}</strong>
                  <span>{learner.department ?? "Unassigned"} / {learner.sessions} mission(s)</span>
                  <p>
                    {learner.topTopic ?? "General Awareness"} / {learner.passRate}% pass
                    {learner.lastPlayedAt ? ` / ${formatPlayedAt(learner.lastPlayedAt)}` : ""}
                  </p>
                </div>
                <span className={`status-pill ${riskDeltaTone(learner.riskDelta)}`}>
                  {formatRiskDelta(learner.riskDelta)}
                </span>
              </div>
            ))}
          </div>

          <div className="game-intel-column game-department-column">
            <div className="game-column-heading">
              <span>Department game posture</span>
              <small>Game behavior by operating unit</small>
            </div>
            {gameBehavior.departmentSignals.map((department) => (
              <div className="game-department-row" key={department.departmentId ?? department.department}>
                <div>
                  <strong>{department.department}</strong>
                  <span>
                    {department.users} player(s) / {department.passRate}% pass / {department.averageStars} stars
                  </span>
                </div>
                <div>
                  <i style={{ width: `${Math.max(8, (department.sessions / maxDepartmentSessions) * 100)}%` }} />
                </div>
                <span className={`status-pill ${riskDeltaTone(department.riskDelta)}`}>
                  {formatRiskDelta(department.riskDelta)}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="empty-state compact">
          <Gamepad2 size={24} />
          <strong>No completed game telemetry yet</strong>
          <span>
            Once learners complete missions, this panel will show behavior risk by topic, department, and learner.
          </span>
        </div>
      )}
    </article>
  );
}

function formatForecastTrend(trend: NonNullable<AdminAnalyticsInsights["behavioralRiskForecast"]>["trend"] | undefined) {
  if (trend === "RISING") return "Risk likely to rise";
  if (trend === "IMPROVING") return "Risk trending down";
  if (trend === "STABLE") return "Risk holding steady";
  return "More signals needed";
}

function forecastTrendTone(trend: NonNullable<AdminAnalyticsInsights["behavioralRiskForecast"]>["trend"] | undefined) {
  if (trend === "RISING") return "danger";
  if (trend === "IMPROVING") return "success";
  if (trend === "STABLE") return "warning";
  return "";
}

function formatForecastConfidence(
  confidence: NonNullable<AdminAnalyticsInsights["behavioralRiskForecast"]>["confidence"] | undefined
) {
  if (!confidence) return "None";
  return confidence.charAt(0).toUpperCase() + confidence.slice(1);
}

function formatForecastDelta(delta: number | null | undefined) {
  if (delta === null || delta === undefined) return "No baseline";
  return formatRiskDelta(delta);
}

function forecastDeltaTone(delta: number | null | undefined) {
  if (delta === null || delta === undefined) return "";
  return riskDeltaTone(delta);
}

function AdaptiveEnginePanel({ analyticsInsights }: { analyticsInsights: AdminAnalyticsInsights }) {
  const riskEvidence = analyticsInsights.riskEvidence ?? {
    assessment: 0,
    quiz: 0,
    game: 0,
    simulation: 0,
    stored_score: 0
  };
  const evidenceEntries = Object.entries(riskEvidence);
  const totalSignals =
    analyticsInsights.riskSignalCount ??
    evidenceEntries.reduce((total, [, count]) => total + count, 0);

  return (
    <article className="glass-panel">
      <div className="panel-heading">
        <div>
          <span className="kicker">Adaptive Engine</span>
          <h2>{formatEvidenceSource(analyticsInsights.riskConfidence ?? "none")} confidence</h2>
        </div>
        <Cpu size={22} />
      </div>
      <div className="engine-summary">
        <div>
          <span>Model</span>
          <strong>{analyticsInsights.modelVersion}</strong>
        </div>
        <div>
          <span>Evidence signals</span>
          <strong>{totalSignals}</strong>
        </div>
      </div>
      <div className="evidence-list">
        {evidenceEntries.map(([source, count]) => (
          <div className="evidence-row" key={source}>
            <span>
              <Database size={14} />
              {formatEvidenceSource(source)}
            </span>
            <strong>{count}</strong>
          </div>
        ))}
      </div>
      <p className="panel-copy">
        Recommendations use assessment, quiz, game, and simulation evidence before content is assigned.
      </p>
    </article>
  );
}

function formatEvidenceSource(source: string) {
  return source
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function riskDeltaTone(delta: number) {
  if (delta > 4) return "danger";
  if (delta > 0) return "warning";
  if (delta < 0) return "success";
  return "";
}

function formatRiskDelta(delta: number) {
  if (delta > 0) return `+${delta}`;
  return `${delta}`;
}

function formatPlayedAt(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "recently";

  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function formatEvidenceDuration(seconds: number) {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return remainder ? `${minutes}m ${remainder}s` : `${minutes}m`;
}

const userImportTemplateCsv = [
  "email,displayName,departmentName,institutionCategory,roles,authProvider,externalId,status",
  "230155323@ump.ac.za,Sample Learner,Student Support,STUDENT,LEARNER,MICROSOFT_ENTRA,,ACTIVE",
  "staff.finance01@ump.ac.za,Finance Staff Member,Finance,ADMIN_STAFF,LEARNER,MICROSOFT_ENTRA,,ACTIVE",
  'ict.manager01@ump.ac.za,ICT Department Lead,ICT,IT_STAFF,"LEARNER;DEPARTMENT_MANAGER",MICROSOFT_ENTRA,,ACTIVE'
].join("\n");

function DepartmentsView({
  token,
  departments,
  users,
  onChanged
}: {
  token: string;
  departments: Department[];
  users: TenantUser[];
  onChanged: () => void;
}) {
  const [departmentName, setDepartmentName] = useState("");
  const [message, setMessage] = useState("");
  const [isCreating, setIsCreating] = useState(false);

  async function addDepartment(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    setIsCreating(true);
    try {
      await createDepartment(token, departmentName);
      setDepartmentName("");
      setMessage("Department created.");
      onChanged();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to create department right now.");
    } finally {
      setIsCreating(false);
    }
  }

  // Grouped once per users change instead of re-filtered per department on every
  // render (including every keystroke in the "Add department" input above,
  // which shares this component but doesn't affect these stats at all).
  const usersByDepartmentId = useMemo(() => {
    const groups = new Map<string, TenantUser[]>();
    for (const user of users) {
      const departmentId = user.department?.id;
      if (!departmentId) continue;
      const existing = groups.get(departmentId);
      if (existing) existing.push(user);
      else groups.set(departmentId, [user]);
    }
    return groups;
  }, [users]);

  const { totalUsers, unassigned } = useMemo(
    () => ({
      totalUsers: users.filter((u) => u.status === "ACTIVE").length,
      unassigned: users.filter((u) => !u.department).length
    }),
    [users]
  );

  const departmentStats = useMemo(
    () =>
      departments.map((dept) => {
        const deptUsers = usersByDepartmentId.get(dept.id) ?? [];
        const activeCount = deptUsers.filter((u) => u.status === "ACTIVE").length;
        const highRisk = deptUsers.filter((u) => (u.averageRisk ?? 0) >= 60).length;
        const avgRisk =
          deptUsers.length > 0
            ? Math.round(deptUsers.reduce((sum, u) => sum + (u.averageRisk ?? 0), 0) / deptUsers.length)
            : null;
        return { dept, deptUsers, activeCount, highRisk, avgRisk };
      }),
    [departments, usersByDepartmentId]
  );

  return (
    <>
      <section className="metric-grid">
        <MetricCard label="Departments" value={departments.length.toString()} icon={Building2} tone="cyan" />
        <MetricCard label="Active Users" value={totalUsers.toString()} icon={UsersRound} tone="green" />
        <MetricCard label="Unassigned" value={unassigned.toString()} icon={SlidersHorizontal} tone="violet" />
        <MetricCard
          label="Coverage"
          value={`${totalUsers > 0 ? Math.round(((totalUsers - unassigned) / totalUsers) * 100) : 0}%`}
          icon={Building2}
          tone="blue"
        />
      </section>

      {message ? <div className="notice">{message}</div> : null}

      <section className="content-grid">
        <article className="glass-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Provisioning</span>
              <h2>Add department</h2>
            </div>
            <Building2 size={22} />
          </div>
          <form className="form-stack" onSubmit={addDepartment}>
            <input
              placeholder="Department name, e.g. Finance"
              value={departmentName}
              onChange={(e) => setDepartmentName(e.target.value)}
            />
            <button
              aria-busy={isCreating}
              className="gradient-button"
              disabled={isCreating || !departmentName.trim()}
              type="submit"
            >
              <Plus size={16} /> {isCreating ? "Creating..." : "Create Department"}
            </button>
          </form>
          <p className="panel-copy">
            After creating a department, go to People to assign learners and staff to the correct group.
            Department grouping drives the departmental risk heatmap and coverage reports.
          </p>
        </article>

        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Organisation Structure</span>
              <h2>Departments ({departments.length})</h2>
            </div>
            <Building2 size={22} />
          </div>
          {departments.length === 0 ? (
            <div className="empty-state compact">
              <Building2 size={28} />
              <strong>No departments yet</strong>
              <span>Create your first department to start organising users into groups for targeted training and reporting.</span>
            </div>
          ) : (
            <div className="dept-directory-grid">
              {departmentStats.map(({ dept, deptUsers, activeCount, highRisk, avgRisk }) => {
                return (
                  <div className="dept-directory-card" key={dept.id}>
                    <div className="dept-directory-header">
                      <div className="dept-directory-icon">
                        <Building2 size={18} />
                      </div>
                      <div>
                        <strong>{dept.name}</strong>
                        <span>{activeCount} active member{activeCount !== 1 ? "s" : ""}</span>
                      </div>
                    </div>
                    <div className="dept-directory-stats">
                      <div>
                        <span>Avg risk</span>
                        <strong className={avgRisk !== null && avgRisk >= 60 ? "risk-score-high" : avgRisk !== null && avgRisk >= 30 ? "risk-score-medium" : "risk-score-low"}>
                          {avgRisk !== null ? `${avgRisk}/100` : "No score"}
                        </strong>
                      </div>
                      <div>
                        <span>High risk</span>
                        <strong>{highRisk}</strong>
                      </div>
                    </div>
                    {deptUsers.length > 0 ? (
                      <div className="dept-directory-members">
                        {deptUsers.slice(0, 5).map((u) => (
                          <span className="dept-member-chip" key={u.id} title={u.email}>
                            {u.displayName.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase()}
                          </span>
                        ))}
                        {deptUsers.length > 5 ? (
                          <span className="dept-member-chip dept-member-more">+{deptUsers.length - 5}</span>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </article>
      </section>
    </>
  );
}

function UsersView({
  token,
  departments,
  users,
  onChanged
}: {
  token: string;
  departments: Department[];
  users: TenantUser[];
  onChanged: () => void;
}) {
  const [userForm, setUserForm] = useState({
    displayName: "",
    email: "",
    departmentId: "",
    institutionCategory: "STUDENT",
    role: "LEARNER"
  });
  const [message, setMessage] = useState("");
  const [tempPassword, setTempPassword] = useState<string | null>(null);
  const [importText, setImportText] = useState(userImportTemplateCsv);
  const [importFileName, setImportFileName] = useState("institution-users.csv");
  const [importErrors, setImportErrors] = useState<UserImportError[]>([]);
  const [importCredentials, setImportCredentials] = useState<UserImportCredential[]>([]);
  const [importHistory, setImportHistory] = useState<UserImportRecord[]>([]);
  const [isCreatingUser, setIsCreatingUser] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isLoadingImports, setIsLoadingImports] = useState(false);
  const [certProgrammeLabel, setCertProgrammeLabel] = useState("");
  const [certTopN, setCertTopN] = useState(10);
  const [certRiskThreshold, setCertRiskThreshold] = useState(20);
  const [certPreview, setCertPreview] = useState<{
    eligibleCount: number;
    newRecipientCount: number;
    alreadyIssuedCount: number;
    departmentCount: number;
  } | null>(null);
  const [certResult, setCertResult] = useState<{
    issuedCount: number;
    alreadyIssuedCount: number;
    emailFailures: Array<{ email: string; reason: string }>;
  } | null>(null);
  const [isPreviewingCert, setIsPreviewingCert] = useState(false);
  const [isIssuingCert, setIsIssuingCert] = useState(false);
  const [peopleSearch, setPeopleSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("ALL");
  const [riskFilter, setRiskFilter] = useState("ALL");
  const [peopleTab, setPeopleTab] = useState<"users" | "imports" | "certificates">("users");
  const [selectedUserId, setSelectedUserId] = useState("");
  const [editUserForm, setEditUserForm] = useState({
    displayName: "",
    email: "",
    departmentId: "",
    institutionCategory: "STUDENT",
    role: "LEARNER",
    status: "ACTIVE"
  });
  const [resetPassword, setResetPassword] = useState("CyberAw3hReset!2026");
  const [isUpdatingUser, setIsUpdatingUser] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [isDeactivatingUser, setIsDeactivatingUser] = useState(false);
  const [pendingDeactivateUser, setPendingDeactivateUser] = useState<TenantUser | null>(null);
  const [isErasingUser, setIsErasingUser] = useState(false);
  const [pendingEraseUser, setPendingEraseUser] = useState<TenantUser | null>(null);
  const [copiedPassword, setCopiedPassword] = useState(false);
  const [userAiNarrative, setUserAiNarrative] = useState<string | null>(null);
  const [isLoadingUserNarrative, setIsLoadingUserNarrative] = useState(false);
  const [selectedUserIds, setSelectedUserIds] = useState<Set<string>>(new Set());
  const [bulkDepartmentId, setBulkDepartmentId] = useState("");
  const [isBulkActing, setIsBulkActing] = useState(false);
  const [tenantSector, setTenantSector] = useState<TenantSector | null>(null);
  const parsedImportRows = useMemo(() => parseUserImportCsv(importText), [importText]);
  const importPreview = useMemo(() => buildImportPreview(importText, parsedImportRows), [importText, parsedImportRows]);
  const selectedUser = useMemo(
    () => users.find((user) => user.id === selectedUserId) ?? null,
    [selectedUserId, users]
  );

  useEffect(() => {
    getInstitutionSettings(token)
      .then((response) => setTenantSector(response.institution.sector))
      .catch(() => {});
  }, [token]);

  // STUDENT/LECTURER only make sense for a higher-education workspace — a
  // bank or hospital admin creating a user shouldn't see them as options.
  // The other five categories are generic enough to fit any organization.
  const institutionCategoryOptions = useMemo(() => {
    const all = [
      { value: "STUDENT", label: "Student" },
      { value: "LECTURER", label: "Lecturer" },
      { value: "ADMIN_STAFF", label: "Administrative Staff" },
      { value: "IT_STAFF", label: "IT Staff" },
      { value: "MANAGEMENT", label: "Management" },
      { value: "EXECUTIVE", label: "Executive" },
      { value: "EXTERNAL_AUDITOR", label: "External Auditor" }
    ];
    if (tenantSector && tenantSector !== "HIGHER_EDUCATION") {
      return all.filter((option) => option.value !== "STUDENT" && option.value !== "LECTURER");
    }
    return all;
  }, [tenantSector]);
  // Folded into one useMemo (was 4 separate unmemoized Array.filter passes over
  // `users` re-run on every render - including every keystroke in the People
  // search box below, which doesn't affect these tenant-wide summary counts).
  const { activeUsers, unassignedUsers, highRiskUsers, managerCount } = useMemo(
    () => ({
      activeUsers: users.filter((user) => user.status === "ACTIVE").length,
      unassignedUsers: users.filter((user) => !user.department).length,
      highRiskUsers: users.filter((user) => (user.averageRisk ?? 0) >= 60).length,
      managerCount: users.filter((user) =>
        user.roles.some((role) => ["TENANT_ADMIN", "DEPARTMENT_MANAGER", "CONTENT_AUTHOR"].includes(role))
      ).length
    }),
    [users]
  );
  const filteredUsers = useMemo(() => {
    const query = peopleSearch.trim().toLowerCase();

    return users.filter((user) => {
      const matchesSearch =
        !query ||
        user.displayName.toLowerCase().includes(query) ||
        user.email.toLowerCase().includes(query) ||
        user.roles.some((role) => formatRole(role).toLowerCase().includes(query));
      const matchesDepartment =
        departmentFilter === "ALL" ||
        (departmentFilter === "UNASSIGNED" ? !user.department : user.department?.id === departmentFilter);
      const risk = user.averageRisk;
      const matchesRisk =
        riskFilter === "ALL" ||
        (riskFilter === "HIGH" && risk !== null && risk >= 60) ||
        (riskFilter === "MEDIUM" && risk !== null && risk >= 30 && risk < 60) ||
        (riskFilter === "LOW" && risk !== null && risk < 30) ||
        (riskFilter === "NONE" && risk === null);

      return matchesSearch && matchesDepartment && matchesRisk;
    });
  }, [departmentFilter, peopleSearch, riskFilter, users]);
  const departmentCoverage = departments.length
    ? Math.round(((users.length - unassignedUsers) / Math.max(users.length, 1)) * 100)
    : 0;

  useEffect(() => {
    void loadImportHistory();
  }, [token]);

  useEffect(() => {
    if (!selectedUser) return;

    setEditUserForm({
      displayName: selectedUser.displayName,
      email: selectedUser.email,
      departmentId: selectedUser.department?.id ?? "",
      institutionCategory: selectedUser.institutionCategory,
      role: selectedUser.roles[0] ?? "LEARNER",
      status: selectedUser.status
    });
  }, [selectedUser]);

  async function loadImportHistory() {
    setIsLoadingImports(true);

    try {
      const result = await getUserImports(token, { page: 1, pageSize: 8 });
      setImportHistory(result.imports);
    } catch {
      setImportHistory([]);
    } finally {
      setIsLoadingImports(false);
    }
  }

  async function addUser(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    setTempPassword(null);
    setIsCreatingUser(true);

    try {
      const result = await createUser(token, userForm);
      setUserForm({
        displayName: "",
        email: "",
        departmentId: "",
        institutionCategory: "STUDENT",
        role: "LEARNER"
      });
      setTempPassword(result.temporaryPassword ?? null);
      setMessage("User provisioned. A welcome email with their temporary password has been sent.");
      onChanged();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to provision this user right now.");
    } finally {
      setIsCreatingUser(false);
    }
  }

  async function submitImport(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    const rows = parsedImportRows;

    if (rows.length === 0) {
      setMessage("No import rows found.");
      return;
    }

    setIsImporting(true);

    try {
      const result = await importInstitutionUsers(token, importFileName, rows);
      setImportErrors(result.errors);
      setImportCredentials(result.credentials);
      setMessage(
        `Import complete: ${result.import.importedRows} accounts provisioned or updated, ${result.import.failedRows} rows failed.`
      );
      await loadImportHistory();
      onChanged();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to import users right now.");
    } finally {
      setIsImporting(false);
    }
  }

  async function previewCertificates() {
    setMessage("");
    setCertResult(null);
    if (!certProgrammeLabel.trim()) {
      setMessage("Enter a programme label before previewing.");
      return;
    }

    setIsPreviewingCert(true);
    try {
      const preview = await previewCertificateIssuance(token, {
        programmeLabel: certProgrammeLabel.trim(),
        topNPerDepartment: certTopN,
        riskThresholdPercent: certRiskThreshold
      });
      setCertPreview(preview);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to preview certificate eligibility right now.");
    } finally {
      setIsPreviewingCert(false);
    }
  }

  async function confirmIssueCertificates() {
    setMessage("");
    setIsIssuingCert(true);
    try {
      const result = await issueCertificates(token, {
        programmeLabel: certProgrammeLabel.trim(),
        topNPerDepartment: certTopN,
        riskThresholdPercent: certRiskThreshold
      });
      setCertResult(result);
      setCertPreview(null);
      setMessage(
        `Certificates issued: ${result.issuedCount} sent, ${result.alreadyIssuedCount} already had this programme's certificate.`
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to issue certificates right now.");
    } finally {
      setIsIssuingCert(false);
    }
  }

  async function saveUserChanges(event: FormEvent) {
    event.preventDefault();
    if (!selectedUser) return;

    setMessage("");
    setIsUpdatingUser(true);

    try {
      await updateUser(token, selectedUser.id, {
        displayName: editUserForm.displayName,
        email: editUserForm.email,
        departmentId: editUserForm.departmentId || null,
        institutionCategory: editUserForm.institutionCategory,
        role: editUserForm.role,
        status: editUserForm.status
      });
      setMessage("User updated.");
      onChanged();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to update this user right now.");
    } finally {
      setIsUpdatingUser(false);
    }
  }

  async function resetSelectedUserPassword() {
    if (!selectedUser) return;

    setMessage("");
    setIsResettingPassword(true);

    try {
      await resetTenantUserPassword(token, selectedUser.id, resetPassword);
      setResetPassword("CyberAw3hReset!2026");
      setMessage(`Password reset for ${selectedUser.displayName}. Active sessions were revoked.`);
      onChanged();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to reset this password right now.");
    } finally {
      setIsResettingPassword(false);
    }
  }

  async function copyResetPassword() {
    if (!resetPassword.trim()) return;

    try {
      await navigator.clipboard.writeText(resetPassword);
      setCopiedPassword(true);
      setMessage("Temporary password copied.");
      window.setTimeout(() => setCopiedPassword(false), 2500);
    } catch {
      setMessage("Unable to copy password in this browser.");
    }
  }

  async function generateNarrativeForUser() {
    if (!selectedUser) return;
    setIsLoadingUserNarrative(true);
    setUserAiNarrative(null);
    try {
      const result = await generateUserRiskNarrative(token, selectedUser.id);
      if (result.available && result.narrative) setUserAiNarrative(result.narrative);
    } catch {
      // AI is optional — silently ignore
    } finally {
      setIsLoadingUserNarrative(false);
    }
  }

  async function deactivateSelectedUser(user = pendingDeactivateUser) {
    if (!user) return;

    setMessage("");
    setIsDeactivatingUser(true);

    try {
      await deactivateTenantUser(token, user.id);
      setSelectedUserId("");
      setPendingDeactivateUser(null);
      setMessage(`${user.displayName} was deactivated and signed out.`);
      onChanged();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to deactivate this user right now.");
    } finally {
      setIsDeactivatingUser(false);
    }
  }

  async function eraseSelectedUser(user = pendingEraseUser) {
    if (!user) return;

    setMessage("");
    setIsErasingUser(true);

    try {
      await eraseTenantUser(token, user.id);
      setSelectedUserId("");
      setPendingEraseUser(null);
      setMessage(`${user.displayName}'s personal data was erased (GDPR/POPIA request).`);
      onChanged();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to erase this user's data right now.");
    } finally {
      setIsErasingUser(false);
    }
  }

  function toggleSelectUser(userId: string) {
    setSelectedUserIds((current) => {
      const next = new Set(current);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  }

  function toggleSelectAll() {
    if (selectedUserIds.size === filteredUsers.length) {
      setSelectedUserIds(new Set());
    } else {
      setSelectedUserIds(new Set(filteredUsers.map((user) => user.id)));
    }
  }

  async function bulkAssignDepartment() {
    if (!bulkDepartmentId || selectedUserIds.size === 0) return;

    setIsBulkActing(true);
    setMessage("");

    try {
      await Promise.all(
        [...selectedUserIds].map((userId) => {
          const user = users.find((u) => u.id === userId);
          if (!user) return Promise.resolve();
          return updateUser(token, userId, {
            displayName: user.displayName,
            email: user.email,
            departmentId: bulkDepartmentId,
            institutionCategory: user.institutionCategory,
            role: user.roles[0] ?? "LEARNER",
            status: user.status
          });
        })
      );
      setMessage(`Assigned ${selectedUserIds.size} user(s) to department.`);
      setSelectedUserIds(new Set());
      setBulkDepartmentId("");
      onChanged();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Bulk update failed.");
    } finally {
      setIsBulkActing(false);
    }
  }

  async function bulkDeactivateUsers() {
    if (selectedUserIds.size === 0) return;

    setIsBulkActing(true);
    setMessage("");

    try {
      await Promise.all([...selectedUserIds].map((userId) => deactivateTenantUser(token, userId)));
      setMessage(`Deactivated ${selectedUserIds.size} user(s).`);
      setSelectedUserIds(new Set());
      onChanged();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Bulk deactivation failed.");
    } finally {
      setIsBulkActing(false);
    }
  }

  async function loadImportFile(file: File) {
    setImportFileName(file.name);
    setImportText(await file.text());
  }

  return (
    <>
      <section className="metric-grid">
        <MetricCard label="Active People" value={activeUsers.toString()} icon={UsersRound} tone="cyan" />
        <MetricCard label="Managers" value={managerCount.toString()} icon={SlidersHorizontal} tone="green" />
        <MetricCard label="High Risk" value={highRiskUsers.toString()} icon={Siren} tone="violet" />
        <MetricCard label="Dept Coverage" value={`${departmentCoverage}%`} icon={Building2} tone="blue" />
      </section>

      <section>
      <article className="glass-panel">
        <div className="panel-heading">
          <div>
            <span className="kicker">Identity Control</span>
            <h2>Provision user</h2>
          </div>
          <UsersRound size={22} />
        </div>
        <form className="form-grid" onSubmit={addUser}>
          <input
            placeholder="Display name"
            value={userForm.displayName}
            onChange={(event) => setUserForm({ ...userForm, displayName: event.target.value })}
          />
          <input
            placeholder="Email"
            value={userForm.email}
            onChange={(event) => setUserForm({ ...userForm, email: event.target.value })}
          />
          <select
            value={userForm.departmentId}
            onChange={(event) => setUserForm({ ...userForm, departmentId: event.target.value })}
          >
            <option value="">No department</option>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </select>
          <select
            value={userForm.institutionCategory}
            onChange={(event) => setUserForm({ ...userForm, institutionCategory: event.target.value })}
          >
            {institutionCategoryOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <select
            value={userForm.role}
            onChange={(event) => setUserForm({ ...userForm, role: event.target.value })}
          >
            <option value="LEARNER">Member</option>
            <option value="DEPARTMENT_MANAGER">Department Manager</option>
            <option value="CONTENT_AUTHOR">Content Author</option>
            <option value="AUDITOR">Auditor</option>
            <option value="TENANT_ADMIN">Workspace Manager</option>
          </select>
          <button
            aria-busy={isCreatingUser}
            className="gradient-button"
            disabled={
              isCreatingUser ||
              !userForm.displayName.trim() ||
              !userForm.email.trim()
            }
            type="submit"
          >
            <Plus size={16} /> {isCreatingUser ? "Provisioning..." : "Provision User"}
          </button>
        </form>
        {message ? <div className="notice">{message}</div> : null}
        {tempPassword ? (
          <div className="temp-password-reveal">
            <div className="temp-password-header">
              <KeyRound size={16} />
              <strong>Temporary password — share securely with the user</strong>
            </div>
            <div className="temp-password-value">
              <code>{tempPassword}</code>
              <button
                type="button"
                className="secondary-action"
                onClick={() => { void navigator.clipboard.writeText(tempPassword); }}
              >
                Copy
              </button>
            </div>
            <p className="temp-password-note">This password will not be shown again. The user must change it on first login.</p>
          </div>
        ) : null}

        <div className="admin-tab-strip" aria-label="People management sections">
          {[
            { id: "users", label: "Users" },
            { id: "imports", label: "Bulk Import" },
            { id: "certificates", label: "Certificates" }
          ].map((item) => (
            <button
              className={peopleTab === item.id ? "is-active" : ""}
              key={item.id}
              onClick={() => setPeopleTab(item.id as typeof peopleTab)}
              type="button"
            >
              {item.label}
            </button>
          ))}
        </div>

        {peopleTab === "users" ? (
        <>
          <div className="people-command-bar">
          <label>
            <Search size={16} />
            <input
              placeholder="Search name, email, or role"
              value={peopleSearch}
              onChange={(event) => setPeopleSearch(event.target.value)}
            />
          </label>
          <select value={departmentFilter} onChange={(event) => setDepartmentFilter(event.target.value)}>
            <option value="ALL">All departments</option>
            <option value="UNASSIGNED">Unassigned</option>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </select>
          <select value={riskFilter} onChange={(event) => setRiskFilter(event.target.value)}>
            <option value="ALL">All risk levels</option>
            <option value="HIGH">High risk</option>
            <option value="MEDIUM">Medium risk</option>
            <option value="LOW">Low risk</option>
            <option value="NONE">No score</option>
          </select>
        </div>

        <div className="people-insight-strip">
          <div>
            <Filter size={16} />
            <span>{filteredUsers.length} visible</span>
          </div>
          <div>
            <Building2 size={16} />
            <span>{unassignedUsers} unassigned</span>
          </div>
          <div>
            <Siren size={16} />
            <span>{highRiskUsers} need follow-up</span>
          </div>
        </div>

        {selectedUserIds.size > 0 ? (
          <div className="bulk-action-bar">
            <span className="bulk-action-count">{selectedUserIds.size} selected</span>
            <select
              value={bulkDepartmentId}
              onChange={(e) => setBulkDepartmentId(e.target.value)}
              className="bulk-dept-select"
            >
              <option value="">Assign to department…</option>
              {departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </select>
            <button
              className="secondary-action"
              disabled={!bulkDepartmentId || isBulkActing}
              type="button"
              onClick={() => void bulkAssignDepartment()}
            >
              Assign
            </button>
            <button
              className="danger-action"
              disabled={isBulkActing}
              type="button"
              onClick={() => void bulkDeactivateUsers()}
            >
              {isBulkActing ? "Working…" : `Deactivate ${selectedUserIds.size}`}
            </button>
            <button
              className="link-button"
              type="button"
              onClick={() => setSelectedUserIds(new Set())}
            >
              Clear
            </button>
          </div>
        ) : null}

        {selectedUser ? (
          <div className="admin-user-editor">
            <div className="panel-heading compact-heading">
              <div>
                <span className="kicker">Selected Account</span>
                <h2>{selectedUser.displayName}</h2>
              </div>
              <span className="identity-provider-pill">{selectedUser.status}</span>
            </div>
            <form className="form-grid" onSubmit={saveUserChanges}>
              <input
                placeholder="Display name"
                value={editUserForm.displayName}
                onChange={(event) => setEditUserForm({ ...editUserForm, displayName: event.target.value })}
              />
              <input
                placeholder="Email"
                value={editUserForm.email}
                onChange={(event) => setEditUserForm({ ...editUserForm, email: event.target.value })}
              />
              <select
                value={editUserForm.departmentId}
                onChange={(event) => setEditUserForm({ ...editUserForm, departmentId: event.target.value })}
              >
                <option value="">No department</option>
                {departments.map((department) => (
                  <option key={department.id} value={department.id}>
                    {department.name}
                  </option>
                ))}
              </select>
              <select
                value={editUserForm.institutionCategory}
                onChange={(event) => setEditUserForm({ ...editUserForm, institutionCategory: event.target.value })}
              >
                {institutionCategoryOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <select value={editUserForm.role} onChange={(event) => setEditUserForm({ ...editUserForm, role: event.target.value })}>
                <option value="LEARNER">Member</option>
                <option value="DEPARTMENT_MANAGER">Department Manager</option>
                <option value="CONTENT_AUTHOR">Content Author</option>
                <option value="AUDITOR">Auditor</option>
                <option value="TENANT_ADMIN">Workspace Manager</option>
              </select>
              <select value={editUserForm.status} onChange={(event) => setEditUserForm({ ...editUserForm, status: event.target.value })}>
                <option value="ACTIVE">Active</option>
                <option value="INVITED">Invited</option>
                <option value="DEACTIVATED">Deactivated</option>
              </select>
              <button className="secondary-action" disabled={isUpdatingUser} type="submit">
                <Save size={16} /> {isUpdatingUser ? "Saving..." : "Save Changes"}
              </button>
            </form>
            <div className="account-action-strip">
              <label>
                <KeyRound size={16} />
                <input
                  placeholder="New temporary password"
                  value={resetPassword}
                  onChange={(event) => setResetPassword(event.target.value)}
                />
              </label>
              <button
                className="secondary-action"
                disabled={!resetPassword.trim()}
                type="button"
                onClick={() => void copyResetPassword()}
              >
                <KeyRound size={16} /> {copiedPassword ? "Copied" : "Copy Password"}
              </button>
              <button
                className="secondary-action"
                disabled={isResettingPassword || resetPassword.trim().length < 8}
                type="button"
                onClick={resetSelectedUserPassword}
              >
                <KeyRound size={16} /> {isResettingPassword ? "Resetting..." : "Reset Password"}
              </button>
              <button
                className="danger-action"
                disabled={isDeactivatingUser || selectedUser.status === "DEACTIVATED"}
                type="button"
                onClick={() => setPendingDeactivateUser(selectedUser)}
              >
                <Trash2 size={16} /> {isDeactivatingUser ? "Deactivating..." : "Deactivate"}
              </button>
              <button
                className="danger-action"
                disabled={isErasingUser || selectedUser.email.endsWith("@erased.cyberaw3h.invalid")}
                type="button"
                title="GDPR/POPIA data erasure request"
                onClick={() => setPendingEraseUser(selectedUser)}
              >
                <ShieldOff size={16} /> {isErasingUser ? "Erasing..." : "Erase Data"}
              </button>
            </div>

            {/* AI Risk Narrative — admin generates for this user */}
            <div className="user-ai-narrative-section">
              <div className="user-ai-narrative-header">
                <Sparkles size={15} />
                <span>AI Risk Narrative</span>
                <button
                  className="secondary-action compact"
                  type="button"
                  disabled={isLoadingUserNarrative}
                  onClick={() => void generateNarrativeForUser()}
                >
                  {isLoadingUserNarrative ? "Generating…" : userAiNarrative ? "Regenerate" : "Generate"}
                </button>
              </div>
              {userAiNarrative ? (
                <p className="user-ai-narrative-text">{userAiNarrative}</p>
              ) : isLoadingUserNarrative ? (
                <p className="user-ai-narrative-placeholder">Analysing risk profile…</p>
              ) : (
                <p className="user-ai-narrative-placeholder">No narrative generated yet. Click Generate to create a risk summary.</p>
              )}
            </div>
          </div>
        ) : null}

        <div className="user-table enterprise-user-table">
          <div className="user-table-header">
            <input
              type="checkbox"
              checked={filteredUsers.length > 0 && selectedUserIds.size === filteredUsers.length}
              onChange={toggleSelectAll}
              title="Select all visible users"
            />
            <span>Name</span>
            <span>Department</span>
            <span>Category</span>
            <span>Role</span>
            <span>Provider</span>
            <span>Risk</span>
            <span />
          </div>
          {filteredUsers.map((user) => (
            <div className={[
              "user-row",
              selectedUserId === user.id ? "is-selected" : "",
              selectedUserIds.has(user.id) ? "is-checked" : ""
            ].filter(Boolean).join(" ")} key={user.id}>
              <input
                type="checkbox"
                checked={selectedUserIds.has(user.id)}
                onChange={() => toggleSelectUser(user.id)}
                onClick={(e) => e.stopPropagation()}
              />
              <div>
                <strong>{user.displayName}</strong>
                <span>{user.email}</span>
              </div>
              <span>{user.department?.name ?? "Unassigned"}</span>
              <span>{user.institutionCategory.replace("_", " ")}</span>
              <span>{user.roles.map(formatRole).join(", ")}</span>
              <span className="identity-provider-pill">{formatAuthProvider(user.authProvider)}</span>
              <strong className={riskTone(user.averageRisk)}>{user.averageRisk ?? "No risk"}</strong>
              <button className="secondary-action compact-action" type="button" onClick={() => { setSelectedUserId(user.id); setUserAiNarrative(null); }}>
                Manage
              </button>
            </div>
          ))}
          {filteredUsers.length === 0 ? (
            <div className="empty-state compact">
              <UsersRound size={24} />
              <strong>No people match this view</strong>
              <span>Adjust the search or filters to broaden the identity list.</span>
            </div>
          ) : null}
        </div>
        </>
        ) : null}

      </article>

      {peopleTab === "imports" ? (
      <article className="glass-panel" style={{ marginTop: "1.5rem" }}>
        <div className="panel-heading">
          <div>
            <span className="kicker">Bulk Import</span>
            <h2>SSO-ready user import</h2>
          </div>
          <ShieldCheck size={22} />
        </div>
        <p className="panel-copy">
          Import learners and staff with their institution email addresses. Microsoft Entra is the default
          provider, so CSV uploads do not create or store Outlook passwords.
        </p>
        <div className="readiness-check-grid import-readiness-grid">
          <div className="readiness-check is-complete">
            <ShieldCheck size={18} />
            <span>Microsoft SSO rows</span>
            <strong>{importPreview.ssoRows}</strong>
          </div>
          <div className="readiness-check">
            <Building2 size={18} />
            <span>Departments</span>
            <strong>{importPreview.departments}</strong>
          </div>
          <div className="readiness-check">
            <UsersRound size={18} />
            <span>Rows ready</span>
            <strong>{importPreview.totalRows}</strong>
          </div>
          <div className={importPreview.hasPasswordColumn ? "readiness-check has-warning" : "readiness-check is-complete"}>
            {importPreview.hasPasswordColumn ? <FileWarning size={18} /> : <CheckCircle2 size={18} />}
            <span>Password columns</span>
            <strong>{importPreview.hasPasswordColumn ? "Found" : "None"}</strong>
          </div>
        </div>
        {importPreview.hasPasswordColumn ? (
          <div className="notice warning">
            Password columns are not accepted for bulk imports. Remove that column and use Microsoft Entra
            sign-in for institution accounts.
          </div>
        ) : null}
        <form className="form-stack" onSubmit={submitImport}>
          <div className="import-action-strip">
            <button
              className="secondary-action"
              type="button"
              onClick={() => {
                setImportText(userImportTemplateCsv);
                setImportFileName("ump-sso-user-import.csv");
                setImportErrors([]);
                setImportCredentials([]);
              }}
            >
              <FileText size={16} /> Load UMP template
            </button>
            <span>Accepted columns: email, displayName, departmentName, institutionCategory, roles, authProvider, externalId, status.</span>
          </div>
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void loadImportFile(file);
            }}
          />
          <textarea
            aria-label="CSV user import rows"
            value={importText}
            onChange={(event) => setImportText(event.target.value)}
          />
          <button
            aria-busy={isImporting}
            className="gradient-button"
            disabled={isImporting || parsedImportRows.length === 0}
            type="submit"
          >
            <UploadCloud size={16} /> {isImporting ? "Importing Users..." : "Import Users"}
          </button>
        </form>
        {importCredentials.length ? (
          <div className="draft-list">
            <div className="notice warning">
              New sign-in credentials - also emailed to each person just now. Shown here once, right now, as a
              backup; they cannot be retrieved again from this page. Each person must change their password on
              first sign-in.
            </div>
            {importCredentials.map((credential) => (
              <div className="draft-row" key={`${credential.row}-${credential.email}`}>
                <strong>Row {credential.row}</strong>
                <span>{credential.email}</span>
                <p>Temporary password: {credential.temporaryPassword}</p>
              </div>
            ))}
          </div>
        ) : null}
        {importErrors.length ? (
          <div className="draft-list">
            {importErrors.slice(0, 8).map((error) => (
              <div className="draft-row import-error-row" key={`${error.row}-${error.email ?? "row"}-${error.field ?? "general"}`}>
                <strong>Row {error.row}{error.field ? ` - ${error.field}` : ""}</strong>
                <span>{error.email ?? "No email"}</span>
                <p>{error.reason}</p>
              </div>
            ))}
          </div>
        ) : null}
        <div className="import-history-header">
          <div>
            <span className="kicker">Import History</span>
            <h3>Recent provisioning runs</h3>
          </div>
          <button className="secondary-action" type="button" onClick={() => void loadImportHistory()}>
            <Clock3 size={16} /> Refresh
          </button>
        </div>
        <div className="draft-list import-history-list">
          {isLoadingImports ? (
            <div className="draft-row">
              <strong>Loading import history</strong>
              <span>Checking the latest provisioning records...</span>
            </div>
          ) : null}
          {!isLoadingImports && importHistory.length === 0 ? (
            <div className="empty-state compact">
              <UploadCloud size={24} />
              <strong>No imports recorded yet</strong>
              <span>Completed CSV imports will appear here with row counts and validation outcomes.</span>
            </div>
          ) : null}
          {importHistory.map((record) => (
            <div className="draft-row import-history-row" key={record.id}>
              <div>
                <strong>{record.fileName}</strong>
                <span>{formatImportDate(record.createdAt)} by {record.createdBy?.displayName ?? "Workspace operator"}</span>
              </div>
              <div className="import-history-metrics">
                <span>{record.totalRows} rows</span>
                <span>{record.importedRows} provisioned</span>
                <span>{record.failedRows} failed</span>
              </div>
            </div>
          ))}
        </div>
      </article>
      ) : null}

      {peopleTab === "certificates" ? (
      <article className="glass-panel">
        <div className="panel-heading">
          <div>
            <span className="kicker">Recognition</span>
            <h2>Issue certificates</h2>
          </div>
          <Award size={22} />
        </div>
        <p className="panel-copy">
          The top performers in each department — ranked by lowest average risk score, and only if their risk score
          actually clears the bar below — get a Certificate of Achievement by email, automatically. Nothing to pick
          or curate, no department is ever left out just because its topics run riskier on average, and a department
          where everyone is genuinely risky won't have its "best of a bad bunch" certified. Re-running the same
          programme label later only emails learners who don't already have this certificate.
        </p>
        <div className="form-stack">
          <label>
            Programme label
            <input
              placeholder="2026 Cybersecurity Awareness Programme"
              value={certProgrammeLabel}
              onChange={(event) => {
                setCertProgrammeLabel(event.target.value);
                setCertPreview(null);
                setCertResult(null);
              }}
            />
          </label>
          <label>
            Top performers per department
            <input
              max={50}
              min={1}
              type="number"
              value={certTopN}
              onChange={(event) => {
                setCertTopN(Number(event.target.value));
                setCertPreview(null);
                setCertResult(null);
              }}
            />
            <small>The N learners with the lowest average risk score in each department qualify.</small>
          </label>
          <label>
            Risk score must also be under (%)
            <input
              max={100}
              min={1}
              type="number"
              value={certRiskThreshold}
              onChange={(event) => {
                setCertRiskThreshold(Number(event.target.value));
                setCertPreview(null);
                setCertResult(null);
              }}
            />
            <small>Being a department's top performer isn't enough on its own - their risk score must also be below this.</small>
          </label>
          <div className="import-action-strip">
            <button
              className="secondary-action"
              disabled={isPreviewingCert || !certProgrammeLabel.trim()}
              type="button"
              onClick={() => void previewCertificates()}
            >
              {isPreviewingCert ? "Checking…" : "Preview eligibility"}
            </button>
          </div>

          {certPreview ? (
            <div className="notice">
              {certPreview.newRecipientCount} learner{certPreview.newRecipientCount === 1 ? "" : "s"} will receive a
              new certificate ({certPreview.eligibleCount} total across {certPreview.departmentCount} department
              {certPreview.departmentCount === 1 ? "" : "s"}, {certPreview.alreadyIssuedCount} already certified for
              this programme).
            </div>
          ) : null}

          <button
            aria-busy={isIssuingCert}
            className="gradient-button"
            disabled={isIssuingCert || !certProgrammeLabel.trim()}
            type="button"
            onClick={() => void confirmIssueCertificates()}
          >
            <Award size={16} /> {isIssuingCert ? "Issuing Certificates…" : "Issue Certificates"}
          </button>
        </div>

        {certResult ? (
          <div className="draft-list">
            <div className="draft-row">
              <strong>{certResult.issuedCount} certificate{certResult.issuedCount === 1 ? "" : "s"} issued</strong>
              <span>{certResult.alreadyIssuedCount} learner(s) already held this programme's certificate.</span>
            </div>
            {certResult.emailFailures.map((failure) => (
              <div className="draft-row import-error-row" key={failure.email}>
                <strong>{failure.email}</strong>
                <p>Certificate saved, but the email failed to send: {failure.reason}</p>
              </div>
            ))}
          </div>
        ) : null}
      </article>
      ) : null}
      </section>

      {pendingDeactivateUser ? (
        <div className="confirmation-backdrop" role="dialog" aria-modal="true" aria-label="Confirm user deactivation">
          <div className="confirmation-modal">
            <Trash2 size={22} />
            <h2>Deactivate {pendingDeactivateUser.displayName}?</h2>
            <p>This signs the user out and prevents access, while keeping training, game, and audit evidence intact.</p>
            <div className="confirmation-actions">
              <button className="secondary-action" type="button" onClick={() => setPendingDeactivateUser(null)}>
                Cancel
              </button>
              <button className="danger-action" disabled={isDeactivatingUser} type="button" onClick={() => void deactivateSelectedUser()}>
                {isDeactivatingUser ? "Deactivating..." : "Deactivate User"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {pendingEraseUser ? (
        <div className="confirmation-backdrop" role="dialog" aria-modal="true" aria-label="Confirm data erasure">
          <div className="confirmation-modal">
            <ShieldOff size={22} />
            <h2>Erase {pendingEraseUser.displayName}'s personal data?</h2>
            <p>
              This permanently replaces their name and email with an anonymized placeholder and signs them out for
              good. This cannot be undone. Training, risk, and audit evidence rows stay in place for reporting, but
              no longer show who they belonged to. Use this only for a genuine data erasure request — for a normal
              offboarding, use Deactivate instead.
            </p>
            <div className="confirmation-actions">
              <button className="secondary-action" type="button" onClick={() => setPendingEraseUser(null)}>
                Cancel
              </button>
              <button className="danger-action" disabled={isErasingUser} type="button" onClick={() => void eraseSelectedUser()}>
                {isErasingUser ? "Erasing..." : "Erase Personal Data"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

function parseUserImportCsv(csv: string): UserImportRow[] {
  const lines = csv
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length < 2) return [];

  const headers = splitCsvLine(lines[0]).map(normalizeImportHeader);

  return lines.slice(1).map((line) => {
    const values = splitCsvLine(line);
    const row = headers.reduce<Partial<Record<keyof UserImportRow, string>>>((record, header, index) => {
      if (header) record[header] = values[index] ?? "";
      return record;
    }, {});

    return {
      email: row.email ?? "",
      displayName: row.displayName ?? "",
      departmentName: row.departmentName ?? "",
      institutionCategory: row.institutionCategory || "STUDENT",
      role: row.role || "",
      roles: row.roles || row.role || "LEARNER",
      authProvider: row.authProvider || "MICROSOFT_ENTRA",
      externalId: row.externalId || "",
      status: row.status || "ACTIVE",
      password: row.password || ""
    };
  }).filter((row) => row.email.trim() || row.displayName.trim());
}

function splitCsvLine(line: string) {
  const values: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    const nextCharacter = line[index + 1];

    if (character === '"' && inQuotes && nextCharacter === '"') {
      current += '"';
      index += 1;
      continue;
    }

    if (character === '"') {
      inQuotes = !inQuotes;
      continue;
    }

    if (character === "," && !inQuotes) {
      values.push(current.trim());
      current = "";
      continue;
    }

    current += character;
  }

  values.push(current.trim());
  return values;
}

function normalizeImportHeader(header: string): keyof UserImportRow | null {
  const normalized = header.trim().toLowerCase().replace(/[\s_-]+/g, "");
  const headers: Record<string, keyof UserImportRow> = {
    authentication: "authProvider",
    authenticationprovider: "authProvider",
    authprovider: "authProvider",
    category: "institutionCategory",
    department: "departmentName",
    departmentname: "departmentName",
    displayname: "displayName",
    email: "email",
    emailaddress: "email",
    entraid: "externalId",
    entraobjectid: "externalId",
    externalid: "externalId",
    fullname: "displayName",
    identityprovider: "authProvider",
    institutioncategory: "institutionCategory",
    microsoftobjectid: "externalId",
    name: "displayName",
    password: "password",
    role: "role",
    roles: "roles",
    status: "status"
  };

  return headers[normalized] ?? null;
}

function buildImportPreview(csv: string, rows: UserImportRow[]) {
  const headerLine = csv.split(/\r?\n/).find((line) => line.trim()) ?? "";
  const hasPasswordColumn = splitCsvLine(headerLine).some((header) => normalizeImportHeader(header) === "password");
  const departments = new Set(rows.map((row) => row.departmentName?.trim()).filter(Boolean));
  const ssoRows = rows.filter((row) => normalizeAuthProviderLabel(row.authProvider) !== "Password").length;

  return {
    totalRows: rows.length,
    ssoRows,
    departments: departments.size.toString(),
    hasPasswordColumn
  };
}

function normalizeAuthProviderLabel(provider?: string) {
  const normalized = (provider || "MICROSOFT_ENTRA").trim().toUpperCase().replace(/[\s-]+/g, "_");
  return normalized === "PASSWORD" || normalized === "LOCAL" ? "Password" : "Microsoft Entra";
}

function formatAuthProvider(provider?: string) {
  return normalizeAuthProviderLabel(provider);
}

function formatImportDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "recently";

  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function riskTone(score: number | null) {
  if (score === null) return "risk-score-muted";
  if (score >= 60) return "risk-score-high";
  if (score >= 30) return "risk-score-medium";
  return "risk-score-low";
}

function AssessmentView({
  token,
  questions,
  risks,
  overallRisk,
  onChanged
}: {
  token: string;
  questions: BaselineQuestion[];
  risks: RiskScore[];
  overallRisk: number | null;
  onChanged: () => void;
}) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setAnswers({});
  }, [questions]);

  const answeredCount = questions.filter((question) => answers[question.id]).length;

  async function submit(event: FormEvent) {
    event.preventDefault();

    if (answeredCount < questions.length) {
      setMessage("Answer every question before calculating a risk score.");
      return;
    }

    setMessage("");
    setIsSubmitting(true);

    try {
      const result = await submitBaseline(token, answers);
      setMessage(
        result.recommendedTopics.length
          ? `Risk profile updated. Focus: ${result.recommendedTopics.join(", ")}.`
          : "Risk profile updated. No urgent topic weaknesses detected."
      );
      onChanged();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to calculate this risk score right now.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="content-grid">
      <article className="glass-panel wide-panel">
        <div className="panel-heading">
          <div>
            <span className="kicker">Baseline Assessment</span>
            <h2>Preview the learner scenario check</h2>
          </div>
          <Gauge size={22} />
        </div>
        <form className="assessment-form" onSubmit={submit}>
          {questions.map((question) => (
            <label key={question.id}>
              <span>{question.topic}</span>
              <small>{question.prompt}</small>
              <select
                value={answers[question.id] ?? ""}
                onChange={(event) => setAnswers({ ...answers, [question.id]: event.target.value })}
              >
                <option disabled value="">
                  Choose a response
                </option>
                {question.options.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.text}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <button aria-busy={isSubmitting} className="gradient-button" disabled={isSubmitting} type="submit">
            {isSubmitting ? "Calculating..." : "Calculate Risk Score"}
          </button>
        </form>
        {message ? <div className="notice">{message}</div> : null}
      </article>

      <article className="glass-panel">
        <div className="panel-heading">
          <div>
            <span className="kicker">Risk Output</span>
            <h2>{overallRisk === null ? "No baseline yet" : `${overallRisk}/100`}</h2>
          </div>
          <Siren size={22} />
        </div>
        <div className="risk-list">
          {(risks.length ? risks : seedRiskList()).map((risk) => (
            <div className="risk-item" key={risk.topic}>
              <span>{risk.topic}</span>
              <strong>{risk.score}</strong>
            </div>
          ))}
        </div>
      </article>
    </section>
  );
}

function seedRiskList(): RiskScore[] {
  return [
    { id: "1", topic: "Phishing Awareness", score: 42, reason: null },
    { id: "2", topic: "Password Security", score: 24, reason: null },
    { id: "3", topic: "Data Handling", score: 31, reason: null },
    { id: "4", topic: "Incident Reporting", score: 18, reason: null }
  ];
}
