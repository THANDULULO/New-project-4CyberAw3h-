import { useEffect, useState } from "react";
import { Clock } from "lucide-react";

export function SessionTimeoutWarning({
  expiresAt,
  onExtend,
  onSignOut
}: {
  expiresAt: string;
  onExtend: () => void;
  onSignOut: () => void;
}) {
  const [minutesLeft, setMinutesLeft] = useState<number | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    function check() {
      const ms = new Date(expiresAt).getTime() - Date.now();
      const mins = Math.floor(ms / 60000);
      setMinutesLeft(mins);
    }

    check();
    const id = window.setInterval(check, 30_000);
    return () => window.clearInterval(id);
  }, [expiresAt]);

  if (dismissed || minutesLeft === null || minutesLeft > 5 || minutesLeft < 0) return null;

  return (
    <div className="session-timeout-banner" role="alert">
      <span>
        <Clock size={16} />
        {minutesLeft <= 1
          ? "Your session is about to expire — save anything you're doing now."
          : `Your session expires in ${minutesLeft} minute${minutesLeft === 1 ? "" : "s"}.`}
      </span>
      <div>
        <button type="button" onClick={onExtend}>Stay signed in</button>
        <button className="dismiss" type="button" onClick={() => setDismissed(true)}>Dismiss</button>
        <button type="button" onClick={onSignOut}>Sign out</button>
      </div>
    </div>
  );
}
