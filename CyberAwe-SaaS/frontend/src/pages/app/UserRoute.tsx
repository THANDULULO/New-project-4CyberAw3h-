import { type LoginResponse } from "../../lib/api";
import { ErrorPage } from "../shared/ErrorPage";
import { NotificationsCenterPage } from "../shared/NotificationsCenterPage";
import { type Theme } from "../types";
import { BaselineAssessmentPage } from "./BaselineAssessmentPage";
import { FaqFeedbackPage } from "./FaqFeedbackPage";
import { GameLandingPage } from "./GameLandingPage";
import { ProfilePage } from "./ProfilePage";
import { QuizPage } from "./QuizPage";
import { SimulationsPage } from "./SimulationsPage";
import { ThreatPulsePage } from "./ThreatPulsePage";
import { TrainingPage } from "./TrainingPage";
import { UserDashboard } from "./UserDashboard";
import { UserSettingsPage } from "./UserSettingsPage";

export function UserRoute({
  path,
  session,
  onNavigate,
  theme,
  onToggleTheme
}: {
  path: string;
  session: LoginResponse;
  onNavigate: (path: string) => void;
  theme: Theme;
  onToggleTheme: () => void;
}) {
  if (path === "/app/settings") {
    return <UserSettingsPage session={session} theme={theme} onToggleTheme={onToggleTheme} />;
  }
  if (path === "/app/baseline") {
    return <BaselineAssessmentPage onNavigate={onNavigate} token={session.accessToken} />;
  }
  if (path === "/app/faq-feedback") return <FaqFeedbackPage token={session.accessToken} />;
  if (path === "/app/notifications") {
    return <NotificationsCenterPage token={session.accessToken} onNavigate={onNavigate} />;
  }
  if (path.startsWith("/app/training/") && path.endsWith("/quiz")) {
    const assignmentId = path.split("/")[3];
    return <QuizPage assignmentId={assignmentId} onNavigate={onNavigate} token={session.accessToken} />;
  }
  if (path === "/app/training") {
    return <TrainingPage session={session} token={session.accessToken} onNavigate={onNavigate} />;
  }
  if (path === "/app/game") return <GameLandingPage onNavigate={onNavigate} token={session.accessToken} />;
  if (path === "/app/simulations") return <SimulationsPage token={session.accessToken} />;
  if (path === "/app/threat-pulse") return <ThreatPulsePage session={session} />;
  if (path === "/app/profile") return <ProfilePage session={session} />;
  if (path !== "/app/dashboard") {
    return (
      <ErrorPage
        type="404"
        defaultRoute="/app/dashboard"
        onNavigate={onNavigate}
      />
    );
  }

  return <UserDashboard session={session} token={session.accessToken} onNavigate={onNavigate} />;
}
