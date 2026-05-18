import { type LoginResponse } from "../../lib/api";
import { NotificationsCenterPage } from "../shared/NotificationsCenterPage";
import { PlaceholderView } from "../shared/PlaceholderView";
import { type Theme } from "../types";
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
      <PlaceholderView
        eyebrow="Workspace Route"
        title="This workspace area is not available"
        description="Use the navigation to return to an active learning, simulation, profile, or settings area."
      />
    );
  }

  return <UserDashboard session={session} token={session.accessToken} onNavigate={onNavigate} />;
}
