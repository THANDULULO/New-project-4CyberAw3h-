import { useEffect, useMemo, useState } from "react";

// A classic first-run coachmark tour: point at a few real elements already
// on the page, one at a time, with a short explanation. Shown once ever per
// ACCOUNT (localStorage flag keyed by user id, not a flat key) — a flat key
// meant "seen on this device," so a second new account tested in the same
// browser silently never saw the tour at all, even though it was genuinely
// their first time. Skippable at any point — either the explicit Skip
// button or tapping anywhere outside the tooltip card, since a tour that
// only lets you click one tiny "Skip" label doesn't feel skippable.
function tourSeenKey(userId: string) {
  return `cyberaw3h-game-tour-seen:${userId}`;
}

type TourStep = {
  targetId: string;
  title: string;
  text: string;
};

const TOUR_STEPS: TourStep[] = [
  {
    targetId: "game-hub-menu-button",
    title: "Your Menu",
    text: "Zones, Mystery Challenges, and the Leaderboard all live here — any time, not just mid-level."
  },
  {
    targetId: "game-zone-map",
    title: "Zones",
    text: "Each zone only shows its own levels — tap an unlocked one to go inside, clear levels there, then come back for the next zone."
  },
  {
    targetId: "recommended-path",
    title: "Your Recommended Path",
    text: "We picked where to start based on your baseline result. Clear enough of a zone and the next ones open up."
  },
  {
    targetId: "sidebar-nav-mystery",
    title: "Mystery Challenges",
    text: "Clear a combination of zones to unlock a bonus mashup challenge — and every zone hides its own bonus level too, once you hit Gold."
  },
  {
    targetId: "sidebar-nav-leaderboard",
    title: "Leaderboard",
    text: "See how you rank, any time — it stays out of your way until you want it."
  },
  {
    targetId: "game-stats-pills",
    title: "Your Stats",
    text: "Keep an eye on your Lives — losing a level costs one, so use them wisely."
  }
];

type Rect = { top: number; left: number; width: number; height: number };

export function FirstTimeTour({ ready, userId }: { ready: boolean; userId: string }) {
  const [active, setActive] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);

  useEffect(() => {
    if (!ready || active) return;
    try {
      if (window.localStorage.getItem(tourSeenKey(userId)) === "true") return;
    } catch {
      return;
    }
    setActive(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, userId]);

  // Computed once when the tour starts, not re-filtered per step — the set
  // of real elements on the page doesn't change mid-tour, and re-filtering
  // per step risked the step index pointing at a different step than the
  // one just shown.
  const availableSteps = useMemo(
    () => (active ? TOUR_STEPS.filter((step) => document.getElementById(step.targetId)) : []),
    [active]
  );

  const step = availableSteps[stepIndex];

  useEffect(() => {
    if (!step) return;
    const target = document.getElementById(step.targetId);
    if (!target) return;

    target.scrollIntoView({ behavior: "smooth", block: "center" });

    const measure = () => {
      const bounds = target.getBoundingClientRect();
      setRect({ top: bounds.top, left: bounds.left, width: bounds.width, height: bounds.height });
    };
    const timeout = window.setTimeout(measure, 420);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [step]);

  function finish() {
    setActive(false);
    try {
      window.localStorage.setItem(tourSeenKey(userId), "true");
    } catch {
      // Best effort only — worst case the tour shows again next visit.
    }
  }

  function next() {
    if (stepIndex + 1 >= availableSteps.length) {
      finish();
      return;
    }
    setStepIndex((index) => index + 1);
    setRect(null);
  }

  if (!active || !step || !rect) return null;

  const cardWidth = 300;
  const spaceBelow = window.innerHeight - (rect.top + rect.height);
  const fitsBelow = spaceBelow > 190;
  const cardTop = fitsBelow ? rect.top + rect.height + 16 : Math.max(14, rect.top - 190);
  const cardLeft = Math.min(Math.max(14, rect.left), window.innerWidth - cardWidth - 14);

  return (
    <div aria-label="Game tour" aria-modal="true" className="tour-overlay" onClick={finish} role="dialog">
      <div
        className="tour-highlight"
        style={{ top: rect.top - 6, left: rect.left - 6, width: rect.width + 12, height: rect.height + 12 }}
      />
      <div className="tour-card" onClick={(event) => event.stopPropagation()} style={{ top: cardTop, left: cardLeft, width: cardWidth }}>
        <span className="tour-step-count">
          {stepIndex + 1} / {availableSteps.length}
        </span>
        <h3>{step.title}</h3>
        <p>{step.text}</p>
        <div className="tour-card-actions">
          <button className="tour-skip" onClick={finish} type="button">
            Skip tour
          </button>
          <button className="tour-next" onClick={next} type="button">
            {stepIndex + 1 >= availableSteps.length ? "Got it" : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}
