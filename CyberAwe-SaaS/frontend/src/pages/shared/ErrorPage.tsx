import { AlertTriangle, Home, LockKeyhole, RefreshCw, ShieldOff } from "lucide-react";

type ErrorType = "404" | "403" | "500" | "offline";

const errorContent: Record<ErrorType, {
  icon: typeof ShieldOff;
  code: string;
  title: string;
  description: string;
  primaryLabel: string;
  primaryAction: "home" | "back" | "reload";
}> = {
  "404": {
    icon: ShieldOff,
    code: "404",
    title: "Page not found",
    description: "This URL doesn't exist in CyberAw3h. It may have moved, or you may have followed an outdated link.",
    primaryLabel: "Go to your workspace",
    primaryAction: "home"
  },
  "403": {
    icon: LockKeyhole,
    code: "403",
    title: "Access restricted",
    description: "Your account doesn't have permission to view this area. If you believe this is wrong, contact your workspace administrator.",
    primaryLabel: "Return to your workspace",
    primaryAction: "home"
  },
  "500": {
    icon: AlertTriangle,
    code: "500",
    title: "Something went wrong",
    description: "CyberAw3h encountered an unexpected error. Our team has been notified. Please try reloading or returning to your workspace.",
    primaryLabel: "Reload page",
    primaryAction: "reload"
  },
  "offline": {
    icon: ShieldOff,
    code: "Offline",
    title: "You're offline",
    description: "CyberAw3h needs an internet connection. Your progress is saved — reconnect and reload to continue where you left off.",
    primaryLabel: "Try again",
    primaryAction: "reload"
  }
};

export function ErrorPage({
  type = "404",
  defaultRoute,
  onNavigate
}: {
  type?: ErrorType;
  defaultRoute?: string;
  onNavigate?: (path: string) => void;
}) {
  const content = errorContent[type];
  const Icon = content.icon;

  function handlePrimary() {
    if (content.primaryAction === "reload") {
      window.location.reload();
      return;
    }
    if (content.primaryAction === "back") {
      window.history.back();
      return;
    }
    if (onNavigate) {
      onNavigate(defaultRoute ?? "/");
    } else {
      window.location.href = defaultRoute ?? "/";
    }
  }

  function handleHome() {
    if (onNavigate) {
      onNavigate(defaultRoute ?? "/");
    } else {
      window.location.href = defaultRoute ?? "/";
    }
  }

  return (
    <main className="error-page">
      <div className="error-page-inner">
        <div className="error-icon-ring">
          <Icon size={36} />
        </div>
        <span className="error-code">{content.code}</span>
        <h1>{content.title}</h1>
        <p>{content.description}</p>
        <div className="error-actions">
          <button className="gradient-button" type="button" onClick={handlePrimary}>
            {content.primaryAction === "reload" ? (
              <><RefreshCw size={16} /> {content.primaryLabel}</>
            ) : (
              <><Home size={16} /> {content.primaryLabel}</>
            )}
          </button>
          {content.primaryAction === "reload" && onNavigate ? (
            <button className="secondary-action" type="button" onClick={handleHome}>
              <Home size={16} /> Return to workspace
            </button>
          ) : null}
        </div>
        <div className="error-brand">
          <img alt="" src="/cyberaw3h-mark.svg" />
          <span>CyberAw3h</span>
        </div>
      </div>
    </main>
  );
}
