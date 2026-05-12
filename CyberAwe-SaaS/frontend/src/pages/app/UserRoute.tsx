import { type LoginResponse } from "../../lib/api";
import { FaqFeedbackPage } from "./FaqFeedbackPage";
import { GameLandingPage } from "./GameLandingPage";
import { ProfilePage } from "./ProfilePage";
import { QuizPage } from "./QuizPage";
import { SimulationsPage } from "./SimulationsPage";
import { TrainingPage } from "./TrainingPage";
import { UserDashboard } from "./UserDashboard";
import { UserSettingsPage } from "./UserSettingsPage";

export function UserRoute({
  path,
  session,
  onNavigate
}: {
  path: string;
  session: LoginResponse;
  onNavigate: (path: string) => void;
}) {
  if (path === "/app/settings") return <UserSettingsPage session={session} />;
  if (path === "/app/faq-feedback") return <FaqFeedbackPage />;
  if (path.startsWith("/app/training/") && path.endsWith("/quiz")) {
    const assignmentId = path.split("/")[3];
    return <QuizPage assignmentId={assignmentId} onNavigate={onNavigate} token={session.accessToken} />;
  }
  if (path === "/app/training") {
    return <TrainingPage session={session} token={session.accessToken} onNavigate={onNavigate} />;
  }
  if (path === "/app/game") return <GameLandingPage token={session.accessToken} />;
  if (path === "/app/simulations") return <SimulationsPage />;
  if (path === "/app/profile") return <ProfilePage session={session} />;

  return <UserDashboard session={session} />;
}
