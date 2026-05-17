import { type ReactNode, useEffect, useState } from "react";
import {
  BarChart3,
  Bell,
  Building2,
  CheckCheck,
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
  UsersRound,
  X
} from "lucide-react";
import {
  dismissNotification,
  getMyNotifications,
  markNotificationRead,
  type LoginResponse,
  type NotificationRecord
} from "../../lib/api";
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
  const tenantLogoUrl = session.tenant.branding?.logoUrl ?? null;
  const productName = session.tenant.branding?.productName ?? "CyberAw3h";
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [notificationsMuted, setNotificationsMuted] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const unreadCount = notifications.filter((notification) => !notification.readAt).length;

  useEffect(() => {
    let cancelled = false;

    async function refreshNotifications() {
      try {
        const response = await getMyNotifications(session.accessToken, { pageSize: 8 });
        if (cancelled) return;
        setNotifications(response.notifications);
        setNotificationsMuted(response.muted);
      } catch {
        if (cancelled) return;
        setNotifications([]);
      }
    }

    refreshNotifications();
    const intervalId = window.setInterval(refreshNotifications, 60 * 1000);
    window.addEventListener("focus", refreshNotifications);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", refreshNotifications);
    };
  }, [session.accessToken]);

  function openNotification(notification: NotificationRecord) {
    setNotificationOpen(false);

    if (!notification.readAt) {
      setNotifications((current) =>
        current.map((item) =>
          item.id === notification.id ? { ...item, readAt: new Date().toISOString() } : item
        )
      );
      markNotificationRead(session.accessToken, notification.id).catch(() => undefined);
    }

    if (notification.targetUrl) {
      onNavigate(notification.targetUrl);
    }
  }

  function dismissNotificationItem(notificationId: string) {
    setNotifications((current) => current.filter((notification) => notification.id !== notificationId));
    dismissNotification(session.accessToken, notificationId).catch(() => undefined);
  }

  return (
    <main className={isConsoleArea ? "role-shell console-shell" : "role-shell app-shell"}>
      {isConsoleArea ? (
        <aside className="console-rail" aria-label={`${accessLabel} side navigation`}>
          <button className="console-brand" type="button" onClick={() => onNavigate(defaultPathForArea(area))}>
            <span className="logo-box">
              <img alt="" className="brand-mark" src="/cyberaw3h-mark.svg" />
            </span>
            <div>
              <strong>{productName}</strong>
              <small>{railLabel}</small>
            </div>
          </button>

          <div className="console-context">
            {tenantLogoUrl ? (
              <img className="tenant-context-logo" alt={`${session.tenant.name} logo`} src={tenantLogoUrl} />
            ) : null}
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
              <strong>{productName}</strong>
              <small>{session.tenant.name}</small>
            </div>
          </button>

          {tenantLogoUrl ? (
            <div className="topbar-tenant-logo">
              <img alt={`${session.tenant.name} logo`} src={tenantLogoUrl} />
            </div>
          ) : null}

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
            <div className="notification-center">
              <button
                className="notification-trigger"
                type="button"
                onClick={() => setNotificationOpen((current) => !current)}
                title="Notifications"
              >
                <Bell size={18} />
                {unreadCount > 0 ? (
                  <span className="notification-badge">{unreadCount > 9 ? "9+" : unreadCount}</span>
                ) : null}
              </button>
              {notificationOpen ? (
                <div className="notification-popover">
                  <div className="notification-popover-header">
                    <div>
                      <strong>Notifications</strong>
                      <span>{notificationsMuted ? "Off in settings" : `${unreadCount} unread`}</span>
                    </div>
                    <CheckCheck size={18} />
                  </div>
                  {notificationsMuted ? (
                    <button
                      className="notification-empty"
                      type="button"
                      onClick={() => {
                        setNotificationOpen(false);
                        onNavigate(settingsPathForArea(area));
                      }}
                    >
                      Notifications are off. Update your preference in settings.
                    </button>
                  ) : notifications.length === 0 ? (
                    <p className="notification-empty">No active reminders.</p>
                  ) : (
                    <div className="notification-list">
                      {notifications.slice(0, 8).map((notification) => (
                        <div className="notification-item" key={notification.id}>
                          <button
                            className={notification.readAt ? "notification-card" : "notification-card is-unread"}
                            type="button"
                            onClick={() => openNotification(notification)}
                          >
                            <span>{formatNotificationType(notification.type)}</span>
                            <strong>{notification.title}</strong>
                            <p>{notification.message}</p>
                            <small>{new Date(notification.createdAt).toLocaleString()}</small>
                          </button>
                          <button
                            className="notification-dismiss"
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              dismissNotificationItem(notification.id);
                            }}
                            title="Dismiss notification"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}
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

function settingsPathForArea(area: ProtectedRouteArea) {
  if (area === "admin") return "/admin/settings";
  if (area === "app") return "/app/settings";
  return defaultPathForArea(area);
}

function formatNotificationType(type: string) {
  return type
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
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
      { path: "/admin/sessions", label: "Sessions", icon: ShieldCheck, requiredPermission: "sessions.read" },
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
