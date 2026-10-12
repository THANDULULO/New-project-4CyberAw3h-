// "Resume where you left off" after a review detour. When a learner follows a
// Review this topic link, the page they were on is remembered for this browser
// tab, so the topic's lessons can offer a way straight back to it. Only a
// per-tab convenience: if nothing is stored, callers fall back to the journey's
// next step.
const RESUME_KEY = "cyberaw3h-resume-path";

export function rememberResumePoint(path: string = window.location.pathname) {
  // Browsing between topic pages must not overwrite where the learner came from.
  if (path.startsWith("/app/learn")) return;
  try {
    window.sessionStorage.setItem(RESUME_KEY, path);
  } catch {
    // Storage can be blocked; resuming then just uses the journey's next step.
  }
}

// The remembered page, or null when there is none or it isn't a sensible place
// to return to (the finished baseline would only say "already completed").
export function getResumePoint(): string | null {
  try {
    const path = window.sessionStorage.getItem(RESUME_KEY);
    if (!path || path === "/app/baseline" || path.startsWith("/app/learn")) return null;
    return path;
  } catch {
    return null;
  }
}

export function clearResumePoint() {
  try {
    window.sessionStorage.removeItem(RESUME_KEY);
  } catch {
    // nothing to clear
  }
}
