import { type ReactNode } from "react";
import {
  BarChart3,
  Building2,
  FileText,
  Gamepad2,
  GraduationCap,
  HelpCircle,
  Home,
  LogOut,
  Moon,
  Radar,
  Settings,
  ShieldCheck,
  Siren,
  Store,
  Sun,
  UsersRound
} from "lucide-react";
import { type LoginResponse } from "../../lib/api";
import { formatRole } from "../routeUtils";
import { type NavItem, type ProtectedRouteArea, type Theme } from "../types";

export function RoleShell({
  area,
  path,
  session,
  theme,
  children,
  onNavigate,
  onLogout,
  onToggleTheme
}: {
  area: ProtectedRouteArea;
  path: string;
  session: LoginResponse;
  theme: Theme;
  children: ReactNode;
  onNavigate: (path: string) => void;
  onLogout: () => void;
  onToggleTheme: () => void;
}) {
  const navItems = getNavItems(area, session.user.permissions ?? []);
  const tenantCode = session.tenant.slug.toUpperCase();
  const isConsoleArea = area === "admin" || area === "platform";
  const accessLabel =
    area === "platform"
      ? "CyberAw3h System"
      : `${tenantCode} ${area === "admin" ? "Administration" : "Member"} Access`;
  const railLabel = area === "platform" ? "System Console" : "Institution Console";
  const roleLabel = session.user.roles.map(formatRole).join(", ");

  return (
    <main className={isConsoleArea ? "role-shell console-shell" : "role-shell app-shell"}>
      {isConsoleArea ? (
        <aside className="console-rail" aria-label={`${accessLabel} side navigation`}>
          <button className="console-brand" type="button" onClick={() => onNavigate(defaultPathForArea(area))}>
            <span className="logo-box">
              <img alt="" className="brand-mark" src="/cyberaw3h-mark.svg" />
            </span>
            <div>
              <strong>CyberAw3h</strong>
              <small>{railLabel}</small>
            </div>
          </button>

          <div className="console-context">
            <span>{session.tenant.name}</span>
            <strong>{accessLabel}</strong>
          </div>

          <nav className="console-nav" aria-label={`${accessLabel} navigation`}>
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  className={isActivePath(path, item.path) ? "console-nav-link is-active" : "console-nav-link"}
                  key={item.path}
                  onClick={() => onNavigate(item.path)}
                  type="button"
                >
                  <Icon size={18} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>
      ) : null}

      <header className="app-topbar">
        <div className="app-topbar-inner">
          <button className="app-brand" type="button" onClick={() => onNavigate(defaultPathForArea(area))}>
            <span className="logo-box">
              <img alt="" className="brand-mark" src="/cyberaw3h-mark.svg" />
            </span>
            <div>
              <strong>CyberAw3h</strong>
              <small>{session.tenant.name}</small>
            </div>
          </button>

          {!isConsoleArea ? (
            <nav className="app-nav" aria-label={`${accessLabel} navigation`}>
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                  className={isActivePath(path, item.path) ? "app-nav-link is-active" : "app-nav-link"}
                    key={item.path}
                    onClick={() => onNavigate(item.path)}
                    type="button"
                  >
                    <Icon size={18} /> {item.label}
                  </button>
                );
              })}
            </nav>
          ) : (
            <div className="system-bar-label">
              <ShieldCheck size={16} />
              <span>{accessLabel}</span>
            </div>
          )}

          <div className="app-actions">
            <div className="user-chip">
              <ShieldCheck size={16} />
              <span>{accessLabel}</span>
            </div>
            <button
              className="theme-toggle compact-theme-toggle"
              type="button"
              onClick={onToggleTheme}
              title="Switch light or dark theme"
            >
              {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
              <span>{theme === "light" ? "Dark" : "Light"}</span>
            </button>
            <small>Signed in as</small>
            <strong>{session.user.displayName}</strong>
            <span className="screen-reader-only">{roleLabel}</span>
            <button className="signout-button" type="button" onClick={onLogout}>
              <LogOut size={16} /> Sign out
            </button>
          </div>
        </div>
      </header>

      <section className="workspace">{children}</section>

      <nav className="mobile-bottom-nav" aria-label={`${accessLabel} mobile navigation`}>
        {navItems.slice(0, 5).map((item) => {
          const Icon = item.icon;
          return (
            <button
              className={isActivePath(path, item.path) ? "is-active" : ""}
              key={item.path}
              onClick={() => onNavigate(item.path)}
              type="button"
            >
              <Icon size={20} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </main>
  );
}

function isActivePath(path: string, itemPath: string) {
  return path === itemPath || (itemPath !== "/app/dashboard" && path.startsWith(`${itemPath}/`));
}

function defaultPathForArea(area: ProtectedRouteArea) {
  if (area === "platform") return "/platform/tenants";
  if (area === "admin") return "/admin/analytics";
  return "/app/dashboard";
}

function getNavItems(area: ProtectedRouteArea, permissions: string[]): NavItem[] {
  const canSee = (item: NavItem) => !item.requiredPermission || permissions.includes(item.requiredPermission);

  if (area === "platform") {
    return [
      { path: "/platform/tenants", label: "Institutions", icon: Building2, requiredPermission: "platform.tenants.read" },
      { path: "/platform/content-store", label: "Master Store", icon: Store, requiredPermission: "platform.content.read" },
      { path: "/platform/audit", label: "System Audit", icon: FileText, requiredPermission: "platform.audit.read" }
    ].filter(canSee);
  }

  if (area === "admin") {
    return [
      { path: "/admin/analytics", label: "Analytics", icon: BarChart3, requiredPermission: "analytics.read" },
      { path: "/admin/users", label: "Users", icon: UsersRound, requiredPermission: "users.read" },
      { path: "/admin/departments", label: "Departments", icon: Building2, requiredPermission: "users.read" },
      { path: "/admin/cybermodstore", label: "Content Library", icon: Store, requiredPermission: "content.cybermodstore.read" },
      { path: "/admin/campaigns", label: "Campaigns", icon: GraduationCap, requiredPermission: "campaigns.read" },
      { path: "/admin/reports", label: "Reports", icon: FileText, requiredPermission: "compliance.reports.read" },
      { path: "/admin/audit", label: "Audit", icon: ShieldCheck, requiredPermission: "audit.read" },
      { path: "/admin/settings", label: "Settings", icon: Settings, requiredPermission: "tenant.settings.read" }
    ].filter(canSee);
  }

  return [
    { path: "/app/dashboard", label: "Dashboard", icon: Home },
    { path: "/app/training", label: "Training", icon: GraduationCap },
    { path: "/app/threat-pulse", label: "Threat Pulse", icon: Radar },
    { path: "/app/game", label: "Cyber Game", icon: Gamepad2 },
    { path: "/app/simulations", label: "Simulations", icon: Siren },
    { path: "/app/profile", label: "Profile", icon: UsersRound },
    { path: "/app/faq-feedback", label: "FAQ & Feedback", icon: HelpCircle },
    { path: "/app/settings", label: "Settings", icon: Settings }
  ];
}
