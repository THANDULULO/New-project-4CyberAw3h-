import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import {
  type BaselineQuestion,
  type DashboardMetrics,
  type Department,
  type LoginResponse,
  type RiskScore,
  type TenantUser,
  getBaseline,
  getDashboard,
  getPeople,
  getRiskProfile,
  refreshSession
} from "../lib/api";
import { AdminRoute, viewSubtitle, viewTitle } from "./admin/AdminRoute";
import { UserRoute } from "./app/UserRoute";
import { PlatformRoute } from "./platform/PlatformRoute";
import { LoginPage } from "./public/LoginPage";
import { PublicLanding } from "./public/PublicLanding";
import {
  canAccessArea,
  getAllowedArea,
  getRouteArea,
  normalizePath,
  toggleTheme
} from "./routeUtils";
import { PlaceholderView } from "./shared/PlaceholderView";
import { RoleShell } from "./shared/RoleShell";
import { type Theme, type View } from "./types";

const fallbackMetrics: DashboardMetrics = {
  users: 0,
  departments: 0,
  completionRate: 78,
  highRiskUsers: 0,
  openComplianceItems: 3,
  phishingClickRate: 9,
  averageRisk: 24
};

export function App() {
  const [theme, setTheme] = useState<Theme>(() => {
    const savedTheme = localStorage.getItem("cyberaw3h-theme");
    return savedTheme === "dark" ? "dark" : "light";
  });
  const [session, setSession] = useState<LoginResponse | null>(() => {
    const saved = localStorage.getItem("cyberaw3h-session");
    return saved ? (JSON.parse(saved) as LoginResponse) : null;
  });
  const [path, setPath] = useState(() => normalizePath(window.location.pathname));
  const [view, setView] = useState<View>("dashboard");
  const [metrics, setMetrics] = useState<DashboardMetrics>(fallbackMetrics);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [users, setUsers] = useState<TenantUser[]>([]);
  const [questions, setQuestions] = useState<BaselineQuestion[]>([]);
  const [risks, setRisks] = useState<RiskScore[]>([]);
  const [overallRisk, setOverallRisk] = useState<number | null>(null);
  const [notice, setNotice] = useState("");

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

  async function refreshWorkspace(activeToken = token) {
    if (!activeToken) return;

    const [dashboardData, peopleData, baselineData, riskData] = await Promise.all([
      getDashboard(activeToken),
      getPeople(activeToken),
      getBaseline(activeToken),
      getRiskProfile(activeToken)
    ]);

    setMetrics(dashboardData.metrics);
    setDepartments(peopleData.departments);
    setUsers(peopleData.users);
    setQuestions(baselineData.questions);
    setRisks(riskData.risks);
    setOverallRisk(riskData.overallRisk);
  }

  useEffect(() => {
    refreshWorkspace().catch(handleWorkspaceError);
  }, [token]);

  async function handleWorkspaceError(error: Error) {
    if (error.message.includes("expired") || error.message.includes("Invalid")) {
      try {
        const nextSession = await refreshSession();
        setSession(nextSession);
        localStorage.setItem("cyberaw3h-session", JSON.stringify(nextSession));
        setNotice("Session refreshed.");
        await refreshWorkspace(nextSession.accessToken);
        return;
      } catch {
        localStorage.removeItem("cyberaw3h-session");
        setSession(null);
        navigate("/login");
        setNotice("Session expired. Please sign in again.");
        return;
      }
    }

    setNotice(error.message);
  }

  function handleSession(nextSession: LoginResponse) {
    setSession(nextSession);
    localStorage.setItem("cyberaw3h-session", JSON.stringify(nextSession));
    setNotice("");
    navigate(nextSession.user.defaultRoute);
    refreshWorkspace(nextSession.accessToken).catch((error: Error) => setNotice(error.message));
  }

  function navigate(nextPath: string) {
    const cleanPath = normalizePath(nextPath);
    window.history.pushState({}, "", cleanPath);
    setPath(cleanPath);
  }

  function logout() {
    localStorage.removeItem("cyberaw3h-session");
    setSession(null);
    setView("dashboard");
    navigate("/login");
  }

  const routeArea = getRouteArea(path);

  if (!session && routeArea === "public") {
    return (
      <PublicLanding
        onNavigate={navigate}
        theme={theme}
        onToggleTheme={() => setTheme(toggleTheme)}
      />
    );
  }

  if (!session) {
    return (
      <LoginPage
        onLogin={handleSession}
        onNavigate={navigate}
        theme={theme}
        onToggleTheme={() => setTheme(toggleTheme)}
      />
    );
  }

  const allowedArea = getAllowedArea(session.user.roles);
  const activeArea =
    routeArea === "public" || routeArea === "login"
      ? getRouteArea(session.user.defaultRoute)
      : routeArea;

  if (!canAccessArea(activeArea, allowedArea)) {
    return (
      <RoleShell
        area={allowedArea}
        path={session.user.defaultRoute}
        session={session}
        theme={theme}
        onNavigate={navigate}
        onLogout={logout}
        onToggleTheme={() => setTheme(toggleTheme)}
      >
        <PlaceholderView
          eyebrow="Protected Route"
          title="Redirected to your workspace"
          description="CyberAw3h keeps admin, platform, and user areas separated so each person only sees the tools their role allows."
        />
      </RoleShell>
    );
  }

  if (activeArea === "app") {
    return (
      <RoleShell
        area="app"
        path={path.startsWith("/app") ? path : "/app/dashboard"}
        session={session}
        theme={theme}
        onNavigate={navigate}
        onLogout={logout}
        onToggleTheme={() => setTheme(toggleTheme)}
      >
        <UserRoute path={path} session={session} theme={theme} onToggleTheme={() => setTheme(toggleTheme)} />
      </RoleShell>
    );
  }

  if (activeArea === "platform") {
    return (
      <RoleShell
        area="platform"
        path={path.startsWith("/platform") ? path : "/platform/tenants"}
        session={session}
        theme={theme}
        onNavigate={navigate}
        onLogout={logout}
        onToggleTheme={() => setTheme(toggleTheme)}
      >
        <PlatformRoute path={path} token={session.accessToken} />
      </RoleShell>
    );
  }

  return (
    <RoleShell
      area="admin"
      path={path.startsWith("/admin") ? path : "/admin/analytics"}
      session={session}
      theme={theme}
      onNavigate={navigate}
      onLogout={logout}
      onToggleTheme={() => setTheme(toggleTheme)}
    >
      <header className="workspace-header">
        <div>
          <span className="kicker">Tenant Admin Console</span>
          <h1>{adminTitle(path, view)}</h1>
          <p>{adminSubtitle(path, view)}</p>
        </div>
        <div className="user-chip">
          <ShieldCheck size={18} />
          <span>{session.user.roles.join(", ")}</span>
        </div>
      </header>

      {notice ? <div className="notice">{notice}</div> : null}

      <AdminRoute
        path={path}
        view={view}
        setView={setView}
        metrics={metrics}
        departments={departments}
        users={users}
        questions={questions}
        risks={risks}
        overallRisk={overallRisk}
        token={session.accessToken}
        refreshWorkspace={() => refreshWorkspace()}
      />
    </RoleShell>
  );
}

function adminTitle(path: string, view: View) {
  if (path === "/admin/campaigns") return "Campaigns";
  if (path === "/admin/settings") return "Tenant Settings";
  if (path === "/admin/reports") return "Reports";

  return viewTitle(view);
}

function adminSubtitle(path: string, view: View) {
  if (path === "/admin/campaigns") return "Create campaigns, assign training, and monitor completion.";
  if (path === "/admin/settings") return "Manage tenant branding, Cyber Chip defaults, and workspace identity.";
  if (path === "/admin/reports") return "Review audit-ready training, risk, and assessment evidence.";

  return viewSubtitle(view);
}
