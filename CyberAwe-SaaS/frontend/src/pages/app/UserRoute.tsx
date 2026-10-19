import { lazy, Suspense } from "react";
import { type LoginResponse } from "../../lib/api";
import { ErrorPage } from "../shared/ErrorPage";
import { RouteFallback } from "../shared/RouteFallback";
import { type Theme } from "../types";

const NotificationsCenterPage = lazy(() =>
  import("../shared/NotificationsCenterPage").then((module) => ({ default: module.NotificationsCenterPage }))
);
const BaselineAssessmentPage = lazy(() =>
  import("./BaselineAssessmentPage").then((module) => ({ default: module.BaselineAssessmentPage }))
);
const FaqFeedbackPage = lazy(() => import("./FaqFeedbackPage").then((module) => ({ default: module.FaqFeedbackPage })));
const GameLandingPage = lazy(() => import("./GameLandingPage").then((module) => ({ default: module.GameLandingPage })));
const LearnPage = lazy(() => import("./LearnPage").then((module) => ({ default: module.LearnPage })));
const ThreatPulsePage = lazy(() => import("./ThreatPulsePage").then((module) => ({ default: module.ThreatPulsePage })));
const ProfilePage = lazy(() => import("./ProfilePage").then((module) => ({ default: module.ProfilePage })));
const QuizPage = lazy(() => import("./QuizPage").then((module) => ({ default: module.QuizPage })));
const SimulationsPage = lazy(() => import("./SimulationsPage").then((module) => ({ default: module.SimulationsPage })));
const TrainingPage = lazy(() => import("./TrainingPage").then((module) => ({ default: module.TrainingPage })));
const UserDashboard = lazy(() => import("./UserDashboard").then((module) => ({ default: module.UserDashboard })));
const UserSettingsPage = lazy(() => import("./UserSettingsPage").then((module) => ({ default: module.UserSettingsPage })));

export function UserRoute({
  path,
  session,
  onNavigate,
  onBaselineComplete,
  theme,
  onToggleTheme
}: {
  path: string;
  session: LoginResponse;
  onNavigate: (path: string) => void;
  onBaselineComplete?: () => void;
  theme: Theme;
  onToggleTheme: () => void;
}) {
  if (
    path !== "/app/baseline" &&
    session.user.defaultRoute === "/app/baseline" &&
    session.user.roles.includes("LEARNER")
  ) {
    return (
      <Suspense fallback={<RouteFallback label="Loading baseline check..." />}>
        <BaselineAssessmentPage onCompleted={onBaselineComplete} onNavigate={onNavigate} token={session.accessToken} />
      </Suspense>
    );
  }

  if (path === "/app/settings") {
    return (
      <Suspense fallback={<RouteFallback label="Loading settings..." />}>
        <UserSettingsPage session={session} theme={theme} onToggleTheme={onToggleTheme} />
      </Suspense>
    );
  }
  if (path === "/app/baseline") {
    return (
      <Suspense fallback={<RouteFallback label="Loading baseline check..." />}>
        <BaselineAssessmentPage onCompleted={onBaselineComplete} onNavigate={onNavigate} token={session.accessToken} />
      </Suspense>
    );
  }
  if (path === "/app/faq-feedback") {
    return (
      <Suspense fallback={<RouteFallback label="Loading help & feedback..." />}>
        <FaqFeedbackPage token={session.accessToken} />
      </Suspense>
    );
  }
  if (path === "/app/notifications") {
    return (
      <Suspense fallback={<RouteFallback label="Loading notifications..." />}>
        <NotificationsCenterPage token={session.accessToken} onNavigate={onNavigate} />
      </Suspense>
    );
  }
  if (path.startsWith("/app/training/") && path.endsWith("/quiz")) {
    const assignmentId = path.split("/")[3];
    return (
      <Suspense fallback={<RouteFallback label="Loading quiz..." />}>
        <QuizPage assignmentId={assignmentId} onNavigate={onNavigate} token={session.accessToken} />
      </Suspense>
    );
  }
  if (path === "/app/training") {
    return (
      <Suspense fallback={<RouteFallback label="Loading training..." />}>
        <TrainingPage session={session} token={session.accessToken} onNavigate={onNavigate} />
      </Suspense>
    );
  }
  if (path === "/app/learn" || path.startsWith("/app/learn/")) {
    // /app/learn/phishing opens the Learn library focused on that core topic.
    const topicKey = path === "/app/learn" ? undefined : path.split("/")[3];
    return (
      <Suspense fallback={<RouteFallback label="Loading videos..." />}>
        <LearnPage onNavigate={onNavigate} token={session.accessToken} topicKey={topicKey} />
      </Suspense>
    );
  }
  if (path === "/app/game") {
    return (
      <Suspense fallback={<RouteFallback label="Loading mission..." />}>
        <GameLandingPage onNavigate={onNavigate} token={session.accessToken} userId={session.user.id} />
      </Suspense>
    );
  }
  if (path === "/app/simulations") {
    return (
      <Suspense fallback={<RouteFallback label="Loading simulations..." />}>
        <SimulationsPage
          token={session.accessToken}
          learnerName={session.user.displayName}
          learnerEmail={session.user.email}
          onNavigate={onNavigate}
        />
      </Suspense>
    );
  }
  if (path === "/app/threat-pulse") {
    return (
      <Suspense fallback={<RouteFallback label="Loading threat pulse..." />}>
        <ThreatPulsePage session={session} />
      </Suspense>
    );
  }
  if (path === "/app/profile") {
    return (
      <Suspense fallback={<RouteFallback label="Loading profile..." />}>
        <ProfilePage session={session} />
      </Suspense>
    );
  }
  if (path !== "/app/dashboard") {
    return (
      <ErrorPage
        type="404"
        defaultRoute="/app/dashboard"
        onNavigate={onNavigate}
      />
    );
  }

  return (
    <Suspense fallback={<RouteFallback label="Loading dashboard..." />}>
      <UserDashboard session={session} token={session.accessToken} onNavigate={onNavigate} />
    </Suspense>
  );
}
