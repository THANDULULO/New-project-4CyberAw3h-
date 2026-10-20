import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  Bell,
  Building2,
  CheckCheck,
  CreditCard,
  FileText,
  Gamepad2,
  GraduationCap,
  HelpCircle,
  Home,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
  Siren,
  Store,
  UserRound,
  UsersRound,
  Video,
  X
} from "lucide-react";
import {
  dismissNotification,
  getMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type LoginResponse,
  type NotificationRecord
} from "../../lib/api";
import { formatRole } from "../routeUtils";
import { type NavItem, type ProtectedRouteArea } from "../types";

type NavSection = {
  title: string;
  placement?: "main" | "utility" | "account";
  items: NavItem[];
};

export function RoleShell({
  area,
  path,
  session,
  children,
  onNavigate,
  onLogout
}: {
  area: ProtectedRouteArea;
  path: string;
  session: LoginResponse;
  children: ReactNode;
  onNavigate: (path: string) => void;
  onLogout: () => void;
}) {
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const workspaceRef = useRef<HTMLElement | null>(null);
  const navSections = getNavSections(area, session.user.permissions ?? []);
  const mainSections = navSections.filter((section) => (section.placement ?? "main") === "main");
  const utilitySections = navSections.filter((section) => section.placement === "utility");
  const accountSections = navSections.filter((section) => section.placement === "account");
  const navItems = navSections.flatMap((section) => section.items);
  const activeItem = navItems.find((item) => isActivePath(path, item.path));
  const workspaceLabels = getWorkspaceLabels(area, session.tenant.name);
  const tenantLogoUrl = session.tenant.branding?.logoUrl ?? null;
  const showTopbarTenantLogo = area !== "app" && tenantLogoUrl;
  const productName = session.tenant.branding?.productName ?? "CyberAw3h";
  const roleLabel = session.user.roles.map(formatRole).join(", ");
  const userLabel = cleanUserDisplayName(session.user.displayName) || session.user.displayName;
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [notificationsMuted, setNotificationsMuted] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [notificationFilter, setNotificationFilter] = useState<"all" | "unread" | "urgent">("all");
  const unreadCount = notifications.filter((notification) => !notification.readAt).length;
  const urgentCount = notifications.filter((notification) => isUrgentNotification(notification)).length;
  const visibleNotifications = useMemo(
    () =>
      notifications.filter((notification) => {
        if (notificationFilter === "unread") return !notification.readAt;
        if (notificationFilter === "urgent") return isUrgentNotification(notification);
        return true;
      }),
    [notificationFilter, notifications]
  );
  const shellClass = `role-shell enterprise-shell ${area}-shell${railCollapsed ? " is-rail-collapsed" : ""}${mobileSidebarOpen ? " mobile-nav-open" : ""}`;

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    workspaceRef.current?.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [path]);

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

  function markAllRead() {
    setNotifications((current) =>
      current.map((notification) => ({
        ...notification,
        readAt: notification.readAt ?? new Date().toISOString()
      }))
    );
    markAllNotificationsRead(session.accessToken).catch(() => undefined);
  }

  return (
    <main className={shellClass}>
      <aside className="enterprise-rail" aria-label={`${workspaceLabels.accessLabel} navigation`}>
        <div className="rail-brand-row">
          <button className="console-brand" type="button" onClick={() => { setMobileSidebarOpen(false); onNavigate(defaultPathForArea(area)); }}>
            <span className="logo-box">
              <img alt="" className="brand-mark" src="/cyberaw3h-mark.svg" />
            </span>
            <div>
              <strong>{productName}</strong>
              <small>{workspaceLabels.railLabel}</small>
            </div>
          </button>
          <button
            className="rail-collapse-button"
            type="button"
            onClick={() => setRailCollapsed((current) => !current)}
            title={railCollapsed ? "Expand navigation" : "Collapse navigation"}
          >
            {railCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
        </div>

        <div className="console-context">
          {tenantLogoUrl ? (
            <img className="tenant-context-logo" alt={`${session.tenant.name} logo`} src={tenantLogoUrl} />
          ) : null}
          <span>{session.tenant.name}</span>
          <strong>{workspaceLabels.accessLabel}</strong>
        </div>

        <nav className="enterprise-nav primary-nav" aria-label={`${workspaceLabels.accessLabel} primary navigation`}>
          {mainSections.map((section) => (
            <NavSectionBlock key={section.title} path={path} section={section} onNavigate={(p) => { setMobileSidebarOpen(false); onNavigate(p); }} />
          ))}
        </nav>

        <div className="rail-spacer" />

        {utilitySections.length ? (
          <nav className="enterprise-nav utility-nav" aria-label="Workspace utilities">
            {utilitySections.map((section) => (
              <NavSectionBlock key={section.title} path={path} section={section} onNavigate={(p) => { setMobileSidebarOpen(false); onNavigate(p); }} />
            ))}
          </nav>
        ) : null}

        <div className="rail-footer">
          <nav className="enterprise-nav account-nav" aria-label="Account navigation">
            {accountSections.map((section) => (
              <NavSectionBlock key={section.title} path={path} section={section} onNavigate={(p) => { setMobileSidebarOpen(false); onNavigate(p); }} />
            ))}
          </nav>
          <button className="rail-signout-button" type="button" onClick={onLogout}>
            <LogOut size={18} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {mobileSidebarOpen ? (
        <div
          className="mobile-sidebar-overlay"
          role="presentation"
          onClick={() => setMobileSidebarOpen(false)}
        />
      ) : null}

      <header className="app-topbar">
        <div className="app-topbar-inner">
          <button
            className="mobile-menu-trigger"
            type="button"
            aria-label="Open navigation menu"
            onClick={() => setMobileSidebarOpen((current) => !current)}
          >
            {mobileSidebarOpen ? <X size={20} /> : <Menu size={20} />}
          </button>

          <div className="topbar-workspace-title">
            <span>{workspaceLabels.accessLabel}</span>
            <strong>{activeItem?.label ?? workspaceLabels.railLabel}</strong>
          </div>

          {showTopbarTenantLogo ? (
            <div className="topbar-tenant-logo">
              <img alt={`${session.tenant.name} logo`} src={tenantLogoUrl} />
            </div>
          ) : null}

          <div className="app-actions">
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
                      <span>
                        {notificationsMuted
                          ? "Off in settings"
                          : `${unreadCount} unread / ${urgentCount} priority`}
                      </span>
                    </div>
                    <button
                      className="notification-mark-all"
                      disabled={unreadCount === 0}
                      type="button"
                      onClick={markAllRead}
                      title="Mark all notifications as read"
                    >
                      <CheckCheck size={18} />
                    </button>
                  </div>
                  {!notificationsMuted && notifications.length > 0 ? (
                    <div className="notification-filter-tabs" role="tablist" aria-label="Notification filters">
                      {(["all", "unread", "urgent"] as const).map((filter) => (
                        <button
                          className={notificationFilter === filter ? "is-active" : ""}
                          key={filter}
                          type="button"
                          onClick={() => setNotificationFilter(filter)}
                        >
                          {filter === "all" ? "All" : filter === "unread" ? "Unread" : "Priority"}
                        </button>
                      ))}
                    </div>
                  ) : null}
                  {area !== "platform" ? (
                    <button
                      className="notification-center-link"
                      type="button"
                      onClick={() => {
                        setNotificationOpen(false);
                        onNavigate(notificationsPathForArea(area));
                      }}
                    >
                      Open Notification Center
                    </button>
                  ) : null}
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
                  ) : visibleNotifications.length === 0 ? (
                    <p className="notification-empty">No notifications match this view.</p>
                  ) : (
                    <div className="notification-list">
                      {visibleNotifications.slice(0, 8).map((notification) => (
                        <div className="notification-item" key={notification.id}>
                          <button
                            className={[
                              "notification-card",
                              notification.readAt ? "" : "is-unread",
                              isUrgentNotification(notification) ? "is-urgent" : ""
                            ].filter(Boolean).join(" ")}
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
            <div className="topbar-user">
              <ShieldCheck size={16} />
              <span>{userLabel}</span>
            </div>
            <span className="screen-reader-only">{roleLabel}</span>
            <button className="signout-button topbar-signout" type="button" onClick={onLogout}>
              <LogOut size={16} /> Sign out
            </button>
          </div>
        </div>
      </header>

      <section className="workspace" ref={workspaceRef}>{children}</section>

      <nav className="mobile-bottom-nav" aria-label={`${workspaceLabels.accessLabel} mobile navigation`}>
        {navItems.map((item) => {
          const Icon = item.icon;
          const mobileLabel = getMobileLabel(item.label);
          return (
            <button
              className={isActivePath(path, item.path) ? "is-active" : ""}
              key={item.path}
              onClick={() => onNavigate(item.path)}
              title={item.label}
              type="button"
            >
              <Icon size={20} />
              <span>{mobileLabel}</span>
            </button>
          );
        })}
      </nav>
    </main>
  );
}

function isUrgentNotification(notification: NotificationRecord) {
  return ["QUIZ_DUE", "SIMULATION_DUE", "SYSTEM"].includes(notification.type);
}

function NavSectionBlock({
  section,
  path,
  onNavigate
}: {
  section: NavSection;
  path: string;
  onNavigate: (path: string) => void;
}) {
  return (
    <div className="nav-section">
      <span className="nav-section-title">{section.title}</span>
      <div className="nav-section-items">
        {section.items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              className={isActivePath(path, item.path) ? "console-nav-link is-active" : "console-nav-link"}
              id={`sidebar-nav-${item.path.replace(/^\//, "").replace(/\//g, "-")}`}
              key={item.path}
              onClick={() => onNavigate(item.path)}
              type="button"
            >
              <Icon size={18} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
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
  if (area === "platform") return defaultPathForArea(area);
  if (area === "admin") return "/admin/settings";
  return "/app/settings";
}

function notificationsPathForArea(area: ProtectedRouteArea) {
  if (area === "admin") return "/admin/notifications";
  return "/app/notifications";
}

function cleanUserDisplayName(displayName: string) {
  return displayName
    .replace(/\bUMP\b/gi, "")
    .replace(/\bDemo\b/gi, "")
    .replace(/\bStudent\b/gi, "Member")
    .replace(/\s+/g, " ")
    .trim();
}

function getWorkspaceLabels(area: ProtectedRouteArea, tenantName: string) {
  if (area === "platform") {
    return {
      accessLabel: "CyberAw3h Operations",
      railLabel: "Global Operations"
    };
  }

  if (area === "admin") {
    return {
      accessLabel: `${tenantName} Management`,
      railLabel: "Management Workspace"
    };
  }

  return {
    accessLabel: "Member Workspace",
    railLabel: "Security Workspace"
  };
}

function formatNotificationType(type: string) {
  return type
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function getMobileLabel(label: string) {
  const labels: Record<string, string> = {
    "Audit Trail": "Audit",
    "Content Library": "Content",
    "Cyber Game": "Game",
    "Departments": "Depts",
    "Help & Feedback": "Help",
    "Organizations": "Orgs",
    "Simulations": "Sim Lab",
    "Threat Pulse": "Threat"
  };

  return labels[label] ?? label;
}

function getNavSections(area: ProtectedRouteArea, permissions: string[]): NavSection[] {
  const canSee = (item: NavItem) => !item.requiredPermission || permissions.includes(item.requiredPermission);
  const filterSection = (section: NavSection): NavSection => ({
    ...section,
    items: section.items.filter(canSee)
  });

  if (area === "platform") {
    return [
      {
        title: "Overview",
        items: [
          { path: "/platform/analytics", label: "Analytics", icon: BarChart3, requiredPermission: "platform.tenants.read" }
        ]
      },
      {
        title: "Operations",
        items: [
          { path: "/platform/tenants", label: "Organizations", icon: Building2, requiredPermission: "platform.tenants.read" },
          { path: "/platform/content-store", label: "Content Library", icon: Store, requiredPermission: "platform.content.read" }
        ]
      },
      {
        title: "Revenue",
        items: [
          { path: "/platform/billing", label: "Billing & Revenue", icon: CreditCard, requiredPermission: "platform.tenants.read" }
        ]
      },
      {
        title: "Governance",
        items: [
          { path: "/platform/audit", label: "Audit Trail", icon: FileText, requiredPermission: "platform.audit.read" }
        ]
      }
    ].map(filterSection).filter((section) => section.items.length > 0);
  }

  if (area === "admin") {
    return [
      {
        title: "Overview",
        items: [{ path: "/admin/analytics", label: "Overview", icon: BarChart3, requiredPermission: "analytics.read" }]
      },
      {
        title: "People",
        items: [
          { path: "/admin/users", label: "People", icon: UsersRound, requiredPermission: "users.read" },
          { path: "/admin/departments", label: "Departments", icon: Building2, requiredPermission: "users.read" }
        ]
      },
      {
        title: "Program",
        items: [
          { path: "/admin/cybermodstore", label: "Content Library", icon: Store, requiredPermission: "content.cybermodstore.read" },
          { path: "/admin/campaigns", label: "Campaigns", icon: GraduationCap, requiredPermission: "campaigns.read" },
          { path: "/admin/communications", label: "Communications", icon: Mail, requiredPermission: "communications.send" },
          { path: "/admin/feedback", label: "Feedback", icon: MessageSquare, requiredPermission: "users.read" },
          { path: "/admin/reports", label: "Reports", icon: FileText, requiredPermission: "compliance.reports.read" }
        ]
      },
      {
        title: "Governance",
        placement: "utility" as const,
        items: [
          { path: "/admin/billing", label: "Billing", icon: CreditCard, requiredPermission: "settings.read" },
          { path: "/admin/audit", label: "Audit Trail", icon: ShieldCheck, requiredPermission: "audit.read" },
          { path: "/admin/sessions", label: "Sessions", icon: ShieldCheck, requiredPermission: "sessions.read" }
        ]
      },
      {
        title: "Account",
        placement: "account" as const,
        items: [{ path: "/admin/settings", label: "Settings", icon: Settings, requiredPermission: "tenant.settings.read" }]
      }
    ].map(filterSection).filter((section) => section.items.length > 0);
  }

  return [
    {
      title: "Home",
      items: [{ path: "/app/dashboard", label: "Overview", icon: Home }]
    },
    {
      title: "Learning",
      items: [
        { path: "/app/learn", label: "E-Learn", icon: Video },
        { path: "/app/training", label: "Training", icon: GraduationCap },
        { path: "/app/game", label: "Cyber Game", icon: Gamepad2 },
        { path: "/app/simulations", label: "Simulations", icon: Siren }
      ]
    },
    {
      title: "Support",
      placement: "utility" as const,
      items: [{ path: "/app/faq-feedback", label: "Help & Feedback", icon: HelpCircle }]
    },
    {
      title: "Account",
      placement: "account" as const,
      items: [
        { path: "/app/profile", label: "Profile", icon: UserRound },
        { path: "/app/settings", label: "Settings", icon: Settings }
      ]
    }
  ];
}
