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
import { formatCategory } from "../routeUtils";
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
  const navItems = getNavItems(area);

  return (
    <main className="admin-shell">
      <aside className="side-rail">
        <div className="rail-brand">
          <span className="logo-box">
            <ShieldCheck size={24} />
          </span>
          <div>
            <strong>CyberAw3h</strong>
            <small>{session.tenant.name}</small>
          </div>
        </div>

        <nav className="rail-nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                className={path === item.path ? "is-active" : ""}
                key={item.path}
                onClick={() => onNavigate(item.path)}
                type="button"
              >
                <Icon size={18} /> {item.label}
              </button>
            );
          })}
        </nav>

        <div className="rail-footer">
          <button
            className="theme-toggle"
            type="button"
            onClick={onToggleTheme}
            title="Switch light or dark theme"
          >
            {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
            {theme === "light" ? "Dark mode" : "Light mode"}
          </button>
          <small>Signed in as</small>
          <strong>{session.user.displayName}</strong>
          <small>{formatCategory(session.user.institutionCategory)}</small>
          <button type="button" onClick={onLogout}>
            <LogOut size={16} /> Sign out
          </button>
        </div>
      </aside>

      <section className="workspace">{children}</section>
    </main>
  );
}

function getNavItems(area: ProtectedRouteArea): NavItem[] {
  if (area === "platform") {
    return [
      { path: "/platform/tenants", label: "Tenants", icon: Building2 },
      { path: "/platform/content-store", label: "Content Store", icon: Store },
      { path: "/platform/audit", label: "Platform Audit", icon: FileText }
    ];
  }

  if (area === "admin") {
    return [
      { path: "/admin/analytics", label: "Analytics", icon: BarChart3 },
      { path: "/admin/users", label: "Users", icon: UsersRound },
      { path: "/admin/departments", label: "Departments", icon: Building2 },
      { path: "/admin/cybermodstore", label: "CyberModStore", icon: Store },
      { path: "/admin/campaigns", label: "Campaigns", icon: GraduationCap },
      { path: "/admin/reports", label: "Reports", icon: FileText },
      { path: "/admin/settings", label: "Settings", icon: Settings }
    ];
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
