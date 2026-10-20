import { Suspense, lazy, useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import {
  type BaselineQuestion,
  type AdminAnalyticsInsights,
  type DashboardMetrics,
  type Department,
  type LoginResponse,
  type RiskScore,
  type TenantUser,
  type UserPreferences,
  getAllPeople,
  getBaseline,
  getDashboard,
  getRiskProfile,
  logoutSession,
  refreshSession as refreshAuthSession,
  updateUserPreferences
} from "../lib/api";
import { viewSubtitle, viewTitle } from "./admin/adminViewLabels";
import { ChangePasswordRequiredPage } from "./public/ChangePasswordRequiredPage";
import { LoginPage } from "./public/LoginPage";
import { PrivacyConsentPage } from "./public/PrivacyConsentPage";
import { PrivacyPolicyPage } from "./public/PrivacyPolicyPage";
import { ResetPasswordPage } from "./public/ResetPasswordPage";
import { SignupPage } from "./public/SignupPage";
import { WorkspaceFrozenScreen } from "./public/WorkspaceFrozenScreen";
import {
  canAccessArea,
  formatRole,
  getAllowedArea,
  getRouteArea,
  normalizePath,
  toggleTheme
} from "./routeUtils";
import { CrashBoundary } from "./shared/CrashBoundary";
import { ErrorPage } from "./shared/ErrorPage";
import { RoleShell } from "./shared/RoleShell";
import { RouteFallback } from "./shared/RouteFallback";
import { SessionTimeoutWarning } from "./shared/SessionTimeoutWarning";
import { type Theme, type View } from "./types";

const AdminRoute = lazy(() => import("./admin/AdminRoute").then((module) => ({ default: module.AdminRoute })));
const PlatformRoute = lazy(() => import("./platform/PlatformRoute").then((module) => ({ default: module.PlatformRoute })));
const PublicLanding = lazy(() => import("./public/PublicLanding").then((module) => ({ default: module.PublicLanding })));
const UserRoute = lazy(() => import("./app/UserRoute").then((module) => ({ default: module.UserRoute })));

const fallbackMetrics: DashboardMetrics = {
  users: 0,
  departments: 0,
  completionRate: 0,
  highRiskUsers: 0,
  openComplianceItems: 0,
  phishingClickRate: 0,
  averageRisk: 0
};

const fallbackInsights: AdminAnalyticsInsights = {
  modelVersion: "human-risk-readiness-v1",
  readinessScore: null,
  projectedRiskIn30Days: null,
  reportResponseRate: 0,
  engagementScore: 0,
  riskDistribution: [
    { label: "Low", min: 0, max: 29, count: 0 },
    { label: "Medium", min: 30, max: 59, count: 0 },
    { label: "High", min: 60, max: 79, count: 0 },
    { label: "Critical", min: 80, max: 100, count: 0 }
  ],
  departmentRisk: [],
  categoryRisk: [],
  trainingTrend: [],
  phishingSignals: [],
  behaviorEvidence: {
    summary: {
      totalEvents: 0,
      activeLearners: 0,
      contentStarted: 0,
      contentCompleted: 0,
      quizOpened: 0,
      quizSubmitted: 0,
      simulationsOpened: 0,
      simulationActions: 0,
      gamesStarted: 0,
      gameCompleted: 0,
      rushedAttempts: 0,
      averageDurationSeconds: null
    },
    byEventType: [],
    riskSignals: [],
    departmentActivity: [],
    recentEvents: []
  },
  gameBehavior: {
    summary: {
      sessions: 0,
      passed: 0,
      failed: 0,
      abandoned: 0,
      passRate: 0,
      averageStars: 0,
      telemetryEvents: 0,
      riskSignals: 0
    },
    behaviorAreas: [],
    topicRisk: [],
    weakTopics: [],
    improvementTrend: [],
    riskScoreImpact: {
      riskIncreasedBy: 0,
      riskReducedBy: 0,
      netRiskDelta: 0,
      explanation: "No game risk impact has been recorded yet."
    },
    departmentSignals: [],
    learnerSignals: []
  },
  contentEffectiveness: [],
  recommendedActions: []
};

const defaultUserPreferences: UserPreferences = {
  theme: "system",
  notificationsEmail: true,
  notificationsInApp: true,
  soundEnabled: true,
  musicEnabled: true,
  reducedMotion: false,
  language: "en"
};

let bootRefreshPromise: Promise<LoginResponse> | null = null;

function refreshBootSession() {
  bootRefreshPromise ??= refreshAuthSession().finally(() => {
    bootRefreshPromise = null;
  });

  return bootRefreshPromise;
}

async function refreshBootSessionWithRetry(retries = 2): Promise<LoginResponse> {
  try {
    return await refreshBootSession();
  } catch (error) {
    if (retries <= 0 || !isRefreshRaceError(error)) throw error;

    await wait(350);
    return refreshBootSessionWithRetry(retries - 1);
  }
}

export function App() {
  const [theme, setTheme] = useState<Theme>(() => {
    const savedTheme = localStorage.getItem("cyberaw3h-theme");
    return savedTheme === "dark" ? "dark" : "light";
  });
  const [session, setSession] = useState<LoginResponse | null>(() => {
    const saved = localStorage.getItem("cyberaw3h-session");
    if (!saved) return null;

    try {
      const parsedSession = JSON.parse(saved) as LoginResponse;
      if (isLegacySeedSession(parsedSession)) {
        localStorage.removeItem("cyberaw3h-session");
        return null;
      }

      return parsedSession;
    } catch {
      localStorage.removeItem("cyberaw3h-session");
      return null;
    }
  });
  const [path, setPath] = useState(() => normalizePath(window.location.pathname));
  const [view, setView] = useState<View>("dashboard");
  const [metrics, setMetrics] = useState<DashboardMetrics>(fallbackMetrics);
  const [analyticsInsights, setAnalyticsInsights] = useState<AdminAnalyticsInsights>(fallbackInsights);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [users, setUsers] = useState<TenantUser[]>([]);
  const [questions, setQuestions] = useState<BaselineQuestion[]>([]);
  const [risks, setRisks] = useState<RiskScore[]>([]);
  const [overallRisk, setOverallRisk] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const [isLoadingWorkspace, setIsLoadingWorkspace] = useState(false);
  const [analyticsUnavailable, setAnalyticsUnavailable] = useState(false);
  const [workspaceFrozenMessage, setWorkspaceFrozenMessage] = useState<string | null>(null);

  const token = session?.accessToken;

  useEffect(() => {
    function handlePopState() {
      setPath(normalizePath(window.location.pathname));
    }

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useEffect(() => {
    document.body.dataset.theme = theme;
    localStorage.setItem("cyberaw3h-theme", theme);
  }, [theme]);

  useEffect(() => {
    window.addEventListener("cyberaw3h-auth-expired", recoverOrExpireSession);
    return () => window.removeEventListener("cyberaw3h-auth-expired", recoverOrExpireSession);
  }, []);

  useEffect(() => {
    function handleWorkspaceFrozen(event: Event) {
      const message = (event as CustomEvent<{ message?: string }>).detail?.message;
      setWorkspaceFrozenMessage(message ?? "This workspace's subscription needs attention.");
    }

    window.addEventListener("cyberaw3h-workspace-frozen", handleWorkspaceFrozen);
    return () => window.removeEventListener("cyberaw3h-workspace-frozen", handleWorkspaceFrozen);
  }, []);

  async function refreshWorkspace(activeToken = token, activeRoles = session?.user.roles ?? []) {
    if (!activeToken) return;
    if (!canLoadAdminWorkspace(activeRoles)) return;

    setIsLoadingWorkspace(true);
    const [dashboardData, peopleData, baselineData, riskData] = await Promise.allSettled([
      getDashboard(activeToken),
      getAllPeople(activeToken),
      getBaseline(activeToken),
      getRiskProfile(activeToken)
    ]);

    if (dashboardData.status === "fulfilled") {
      setMetrics(dashboardData.value.metrics);
      setAnalyticsInsights(dashboardData.value.insights);
      setAnalyticsUnavailable(false);
    } else {
      // Never fall back to made-up numbers: say the analytics could not be loaded.
      setAnalyticsUnavailable(
        !(dashboardData.reason instanceof Error && dashboardData.reason.message.toLowerCase().includes("permission"))
      );
    }

    if (peopleData.status === "fulfilled") {
      setDepartments(peopleData.value.departments);
      setUsers(peopleData.value.users);
    }

    if (baselineData.status === "fulfilled") {
      setQuestions(baselineData.value.questions);
    }

    if (riskData.status === "fulfilled") {
      setRisks(riskData.value.risks);
      setOverallRisk(riskData.value.overallRisk);
    }

    const unexpectedError = [dashboardData, peopleData, baselineData, riskData].find(
      (result) =>
        result.status === "rejected" &&
        result.reason instanceof Error &&
        !result.reason.message.toLowerCase().includes("permission")
    );

    if (unexpectedError?.status === "rejected" && unexpectedError.reason instanceof Error) {
      setNotice(unexpectedError.reason.message);
    }

    setIsLoadingWorkspace(false);
  }

  useEffect(() => {
    refreshWorkspace(token, session?.user.roles).catch((error: Error) => {
      setNotice(error.message);
      setIsLoadingWorkspace(false);
    });
  }, [session?.user.roles, token]);

  useEffect(() => {
    const saved = localStorage.getItem("cyberaw3h-session");
    if (!saved) return;

    refreshBootSessionWithRetry()
      .then((nextSession) => {
        setSession(nextSession);
        localStorage.setItem("cyberaw3h-session", JSON.stringify(nextSession));
        setTheme(themeFromPreference(nextSession.user.preferences?.theme));
      })
      .catch(() => {
        localStorage.removeItem("cyberaw3h-session");
        setSession(null);
        navigate("/login");
      });
  }, []);

  useEffect(() => {
    if (!session) return;

    if (
      !path.startsWith("/reset-password") &&
      (getRouteArea(path) === "public" || getRouteArea(path) === "login")
    ) {
      const defaultRoute = normalizePath(session.user.defaultRoute);
      window.history.replaceState({}, "", defaultRoute);
      setPath(defaultRoute);
      return;
    }

    let cancelled = false;
    async function rotateSession() {
      try {
        const nextSession = await refreshBootSessionWithRetry();
        if (cancelled) return;
        setSession(nextSession);
        localStorage.setItem("cyberaw3h-session", JSON.stringify(nextSession));
        setTheme(themeFromPreference(nextSession.user.preferences?.theme));
      } catch {
        // Existing API calls will surface auth expiry; this keeps background refresh quiet.
      }
    }

    const intervalId = window.setInterval(rotateSession, 10 * 60 * 1000);
    window.addEventListener("focus", rotateSession);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", rotateSession);
    };
  }, [path, session?.session.id, session?.user.defaultRoute]);

  // Re-read the session now (it carries the learner's default route, which changes
  // once the baseline is done) instead of waiting for the next focus or 10 minute refresh.
  async function refreshSessionNow() {
    try {
      const nextSession = await refreshBootSessionWithRetry();
      setSession(nextSession);
      localStorage.setItem("cyberaw3h-session", JSON.stringify(nextSession));
    } catch {
      // The background refresh will try again; the learner can keep going meanwhile.
    }
  }

  function handleSession(nextSession: LoginResponse) {
    const preferredTheme = themeFromPreference(nextSession.user.preferences?.theme);

    setSession(nextSession);
    localStorage.setItem("cyberaw3h-session", JSON.stringify(nextSession));
    setTheme(preferredTheme);
    setNotice("");
    setWorkspaceFrozenMessage(null);
    navigate(nextSession.user.defaultRoute);
    refreshWorkspace(nextSession.accessToken, nextSession.user.roles).catch((error: Error) => setNotice(error.message));
  }

  function navigate(nextPath: string) {
    const cleanPath = normalizePath(nextPath);
    window.history.pushState({}, "", cleanPath);
    setPath(cleanPath);
  }

  function logout() {
    if (token) {
      logoutSession(token).catch(() => undefined);
    }

    expireSession();
  }

  function recoverOrExpireSession() {
    refreshBootSessionWithRetry()
      .then((nextSession) => {
        setSession(nextSession);
        localStorage.setItem("cyberaw3h-session", JSON.stringify(nextSession));
        setTheme(themeFromPreference(nextSession.user.preferences?.theme));
      })
      .catch(() => expireSession());
  }

  function onRequiredStepCompleted() {
    refreshBootSessionWithRetry()
      .then((nextSession) => handleSession(nextSession))
      .catch(() => expireSession());
  }

  function expireSession() {
    localStorage.removeItem("cyberaw3h-session");
    setSession(null);
    setView("dashboard");
    setNotice("");
    setWorkspaceFrozenMessage(null);
    navigate("/login");
  }

  function toggleAndSaveTheme() {
    const nextTheme = toggleTheme(theme);
    setTheme(nextTheme);
    persistSessionPreferences({ theme: nextTheme });

    if (token) {
      updateUserPreferences(token, { theme: nextTheme })
        .then((response) => persistSessionPreferences(response.preferences))
        .catch((error: Error) => setNotice(error.message));
    }
  }

  function persistSessionPreferences(preferences: Partial<UserPreferences>) {
    setSession((currentSession) => {
      if (!currentSession) return currentSession;

      const nextSession = {
        ...currentSession,
        user: {
          ...currentSession.user,
          preferences: {
            ...defaultUserPreferences,
            ...(currentSession.user.preferences ?? {}),
            ...preferences
          }
        }
      };

      localStorage.setItem("cyberaw3h-session", JSON.stringify(nextSession));
      return nextSession;
    });
  }

  const routeArea = getRouteArea(path);
  // Mirrors UserRoute's own baseline gate exactly: while a learner's
  // baseline isn't done, clicking any sidebar link still updates `path`
  // (and would highlight that item as active) even though the rendered
  // content stays forced to the baseline flow — a mismatch where the
  // sidebar claims you're on, say, E-Learn while the page on screen is
  // still the baseline. Folding the same gate into activePath keeps the
  // sidebar and the actual content in agreement, since both are driven
  // from this one value.
  const baselineGateActive = Boolean(
    session &&
      session.user.defaultRoute === "/app/baseline" &&
      session.user.roles.includes("LEARNER") &&
      path !== "/app/baseline"
  );
  const activePath = session && (routeArea === "public" || routeArea === "login")
    ? normalizePath(session.user.defaultRoute)
    : baselineGateActive
      ? "/app/baseline"
      : path;

  if (path.startsWith("/reset-password")) {
    return <ResetPasswordPage onNavigate={navigate} />;
  }

  if (!session && path.startsWith("/signup")) {
    return <SignupPage onNavigate={navigate} />;
  }

  // Readable by anyone, signed in or not (linked from the landing page footer).
  if (path.startsWith("/privacy")) {
    return (
      <PrivacyPolicyPage
        homePath={session ? normalizePath(session.user.defaultRoute) : "/"}
        onNavigate={navigate}
      />
    );
  }

  // First sign-in (or a new notice version): privacy consent comes before anything
  // else, including the forced password change for newly created accounts.
  if (session && session.user.mustAcceptPrivacy) {
    return (
      <PrivacyConsentPage
        displayName={session.user.displayName}
        token={session.accessToken}
        onAccepted={onRequiredStepCompleted}
        onDecline={logout}
      />
    );
  }

  if (session && session.user.mustChangePassword) {
    return (
      <ChangePasswordRequiredPage token={session.accessToken} onPasswordChanged={onRequiredStepCompleted} />
    );
  }

  if (session && workspaceFrozenMessage) {
    return <WorkspaceFrozenScreen message={workspaceFrozenMessage} onLogout={logout} />;
  }

  if (!session && routeArea === "public") {
    return (
      <CrashBoundary defaultRoute="/">
        <Suspense fallback={<RouteFallback label="Loading CyberAw3h..." />}>
          <PublicLanding onNavigate={navigate} />
        </Suspense>
      </CrashBoundary>
    );
  }

  if (!session) {
    return (
      <LoginPage
        onLogin={handleSession}
        onNavigate={navigate}
      />
    );
  }

  const allowedArea = getAllowedArea(session.user.roles);
  const activeArea = getRouteArea(activePath);

  if (!canAccessArea(activeArea, allowedArea)) {
    return (
      <RoleShell
        area={allowedArea}
        path={session.user.defaultRoute}
        session={session}
        onNavigate={navigate}
        onLogout={logout}
      >
        <ErrorPage
          type="403"
          defaultRoute={session.user.defaultRoute}
          onNavigate={navigate}
        />
      </RoleShell>
    );
  }

  const sessionTimeoutBanner = session ? (
    <SessionTimeoutWarning
      expiresAt={session.refreshTokenExpiresAt}
      onExtend={() => recoverOrExpireSession()}
      onSignOut={logout}
    />
  ) : null;

  if (activeArea === "app") {
    if (activePath === "/app/game") {
      return (
        <>
          {sessionTimeoutBanner}
          <CrashBoundary defaultRoute={session.user.defaultRoute}>
            <Suspense fallback={<RouteFallback label="Loading mission..." />}>
              <UserRoute
                path={activePath}
                session={session}
                onNavigate={navigate}
                onBaselineComplete={refreshSessionNow}
                theme={theme}
                onToggleTheme={toggleAndSaveTheme}
              />
            </Suspense>
          </CrashBoundary>
        </>
      );
    }

    return (
      <>
        {sessionTimeoutBanner}
        <RoleShell
          area="app"
          path={activePath.startsWith("/app") ? activePath : "/app/dashboard"}
          session={session}
          onNavigate={navigate}
          onLogout={logout}
        >
          <CrashBoundary defaultRoute={session.user.defaultRoute}>
            <Suspense fallback={<RouteFallback label="Loading workspace..." />}>
              <UserRoute
                path={activePath}
                session={session}
                onNavigate={navigate}
                onBaselineComplete={refreshSessionNow}
                theme={theme}
                onToggleTheme={toggleAndSaveTheme}
              />
            </Suspense>
          </CrashBoundary>
        </RoleShell>
      </>
    );
  }

  if (activeArea === "platform") {
    return (
      <>
        {sessionTimeoutBanner}
        <RoleShell
          area="platform"
          path={path.startsWith("/platform") ? path : "/platform/tenants"}
          session={session}
          onNavigate={navigate}
          onLogout={logout}
        >
          <CrashBoundary defaultRoute="/platform/tenants">
            <Suspense fallback={<RouteFallback label="Loading operations..." />}>
              <PlatformRoute path={path} token={session.accessToken} onNavigate={navigate} />
            </Suspense>
          </CrashBoundary>
        </RoleShell>
      </>
    );
  }

  const showAdminWorkspaceHeader = shouldShowAdminWorkspaceHeader(activePath);
  const headerView = getAdminHeaderView(activePath, view);

  return (
    <>
      {sessionTimeoutBanner}
      <RoleShell
        area="admin"
        path={activePath.startsWith("/admin") ? activePath : "/admin/analytics"}
        session={session}
        onNavigate={navigate}
        onLogout={logout}
      >
        {showAdminWorkspaceHeader ? (
          <header className="workspace-header">
            <div>
              <span className="kicker">{session.tenant.name} Management</span>
              <h1>{viewTitle(headerView)}</h1>
              <p>{viewSubtitle(headerView)}</p>
            </div>
            <div className="user-chip">
              <ShieldCheck size={18} />
              <span>{session.user.roles.map(formatRole).join(", ")}</span>
            </div>
          </header>
        ) : null}

        {notice ? <div className="notice">{notice}</div> : null}

        <CrashBoundary defaultRoute="/admin/analytics">
        <Suspense fallback={<RouteFallback label="Loading management..." />}>
          <AdminRoute
            path={activePath}
            view={view}
            setView={setView}
            metrics={metrics}
            departments={departments}
            users={users}
            questions={questions}
            risks={risks}
            overallRisk={overallRisk}
            analyticsInsights={analyticsInsights}
            analyticsUnavailable={analyticsUnavailable}
            token={session.accessToken}
            refreshWorkspace={() => refreshWorkspace(session.accessToken, session.user.roles)}
            isLoadingWorkspace={isLoadingWorkspace}
            onNavigate={navigate}
          />
        </Suspense>
        </CrashBoundary>
      </RoleShell>
    </>
  );
}

function canLoadAdminWorkspace(roles: string[]) {
  return roles.some((role) =>
    ["PLATFORM_OWNER", "TENANT_ADMIN", "DEPARTMENT_MANAGER", "CONTENT_AUTHOR", "AUDITOR"].includes(role)
  );
}

function shouldShowAdminWorkspaceHeader(path: string) {
  return path === "/admin/analytics" || path === "/admin/users" || path === "/admin/departments" || path === "/admin/imports";
}

function getAdminHeaderView(path: string, fallback: View): View {
  if (path === "/admin/users" || path === "/admin/departments" || path === "/admin/imports") return "people";
  if (path === "/admin/analytics") return "dashboard";
  return fallback;
}

function themeFromPreference(preference?: string | null): Theme {
  if (preference === "dark") return "dark";
  if (preference === "light") return "light";

  return "light";
}

function isLegacySeedSession(session: LoginResponse) {
  return (
    session.user.displayName.toLowerCase().includes("demo") ||
    session.user.displayName.toLowerCase().includes("pilot") ||
    session.user.email.endsWith(".example.edu") ||
    session.user.email.endsWith("@cyberaw3h.example") ||
    ["/app", "/admin", "/platform"].includes(session.user.defaultRoute)
  );
}

function isRefreshRaceError(error: unknown) {
  return error instanceof Error && error.message.includes("Session refresh is already in progress");
}

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}
