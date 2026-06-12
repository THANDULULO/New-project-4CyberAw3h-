import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell,
  CheckCheck,
  Clock3,
  Inbox,
  RotateCw,
  ShieldAlert,
  X
} from "lucide-react";
import {
  dismissNotification,
  getMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationRecord
} from "../../lib/api";
import { useNotificationStream } from "../../lib/useNotificationStream";
import { MetricCard } from "./MetricCard";
import { PageHeader } from "./PageHeader";

type NotificationFilter = "all" | "unread" | "priority";

export function NotificationsCenterPage({
  token,
  onNavigate
}: {
  token: string;
  onNavigate: (path: string) => void;
}) {
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [muted, setMuted] = useState(false);
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const [isLoading, setIsLoading] = useState(true);

  const unreadCount = notifications.filter((notification) => !notification.readAt).length;
  const priorityCount = notifications.filter(isPriorityNotification).length;
  const latestNotification = notifications[0];
  const visibleNotifications = useMemo(
    () =>
      notifications.filter((notification) => {
        if (filter === "unread") return !notification.readAt;
        if (filter === "priority") return isPriorityNotification(notification);
        return true;
      }),
    [filter, notifications]
  );

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setNotice("");

    try {
      const response = await getMyNotifications(token, { pageSize: 50 });
      setNotifications(response.notifications);
      setMuted(response.muted);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to load notifications right now.");
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    refresh().catch((error: Error) => setNotice(error.message));
  }, [refresh]);

  useNotificationStream(token, refresh);

  async function markAllRead() {
    setNotifications((current) =>
      current.map((notification) => ({
        ...notification,
        readAt: notification.readAt ?? new Date().toISOString()
      }))
    );

    try {
      const result = await markAllNotificationsRead(token);
      setNotice(`${result.updatedCount} notification(s) marked as read.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to update notifications.");
      await refresh();
    }
  }

  async function openNotification(notification: NotificationRecord) {
    if (!notification.readAt) {
      setNotifications((current) =>
        current.map((item) =>
          item.id === notification.id ? { ...item, readAt: new Date().toISOString() } : item
        )
      );
      markNotificationRead(token, notification.id).catch(() => undefined);
    }

    if (notification.targetUrl) {
      onNavigate(notification.targetUrl);
    }
  }

  async function dismissNotificationItem(notificationId: string) {
    setNotifications((current) => current.filter((notification) => notification.id !== notificationId));

    try {
      await dismissNotification(token, notificationId);
      setNotice("Notification dismissed.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Unable to dismiss notification.");
      await refresh();
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Notification Center"
        title="Workspace reminders and action signals"
        description="Review assigned training, simulations, content updates, and account-level reminders in one controlled place."
      />

      {notice ? <div className="notice">{notice}</div> : null}

      <section className="metric-grid">
        <MetricCard label="Active Signals" value={notifications.length.toString()} icon={Inbox} tone="cyan" />
        <MetricCard label="Unread" value={unreadCount.toString()} icon={Bell} tone="blue" />
        <MetricCard label="Priority" value={priorityCount.toString()} icon={ShieldAlert} tone="violet" />
        <MetricCard
          label="Latest"
          value={latestNotification ? formatNotificationDate(latestNotification.createdAt, "short") : "None"}
          icon={Clock3}
          tone="green"
        />
      </section>

      <section className="content-grid">
        <article className="glass-panel wide-panel">
          <div className="panel-heading">
            <div>
              <span className="kicker">Signal Triage</span>
              <h2>{muted ? "Notifications are muted" : "Inbox control center"}</h2>
            </div>
            <Bell size={22} />
          </div>

          <div className="notification-center-controls">
            <div className="notification-filter-tabs" role="tablist" aria-label="Notification filters">
              {(["all", "unread", "priority"] as const).map((item) => (
                <button
                  className={filter === item ? "is-active" : ""}
                  key={item}
                  type="button"
                  onClick={() => setFilter(item)}
                >
                  {item === "all" ? "All" : item === "unread" ? "Unread" : "Priority"}
                </button>
              ))}
            </div>
            <div className="notification-center-actions">
              <button className="secondary-action" type="button" onClick={() => void refresh()}>
                <RotateCw size={16} />
                Refresh
              </button>
              <button
                className="secondary-action"
                disabled={unreadCount === 0}
                type="button"
                onClick={() => void markAllRead()}
              >
                <CheckCheck size={16} />
                Mark all read
              </button>
            </div>
          </div>

          {muted ? (
            <div className="empty-state compact">
              <Bell size={24} />
              <strong>Notifications are currently off</strong>
              <span>Turn them on in settings when you want reminders inside CyberAw3h again.</span>
            </div>
          ) : isLoading ? (
            <div className="notification-skeleton-list" aria-label="Loading notifications">
              <span />
              <span />
              <span />
            </div>
          ) : visibleNotifications.length === 0 ? (
            <div className="empty-state compact">
              <Inbox size={24} />
              <strong>No notifications in this view</strong>
              <span>New training, quiz, simulation, and content reminders will appear here.</span>
            </div>
          ) : (
            <div className="notification-timeline">
              {visibleNotifications.map((notification) => (
                <div
                  className={[
                    "notification-center-row",
                    notification.readAt ? "" : "is-unread",
                    isPriorityNotification(notification) ? "is-priority" : ""
                  ].filter(Boolean).join(" ")}
                  key={notification.id}
                >
                  <button type="button" onClick={() => void openNotification(notification)}>
                    <span className="notification-type-pill">{formatNotificationType(notification.type)}</span>
                    <strong>{notification.title}</strong>
                    <p>{notification.message}</p>
                    <small>{formatNotificationDate(notification.createdAt, "long")}</small>
                  </button>
                  <div className="notification-row-actions">
                    {isPriorityNotification(notification) ? (
                      <span className="notification-priority-pill">Priority</span>
                    ) : null}
                    <button
                      className="notification-dismiss"
                      type="button"
                      onClick={() => void dismissNotificationItem(notification.id)}
                      title="Dismiss notification"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </article>
      </section>
    </>
  );
}

function isPriorityNotification(notification: NotificationRecord) {
  return ["QUIZ_DUE", "SIMULATION_DUE", "SYSTEM"].includes(notification.type);
}

function formatNotificationType(type: string) {
  return type
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function formatNotificationDate(value: string, style: "short" | "long") {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recently";

  if (style === "short") {
    return new Intl.DateTimeFormat("en-ZA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(date);
  }

  return new Intl.DateTimeFormat("en-ZA", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
}
