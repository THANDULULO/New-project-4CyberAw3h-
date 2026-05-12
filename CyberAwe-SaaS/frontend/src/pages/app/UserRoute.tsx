import { type LoginResponse } from "../../lib/api";
import { FaqFeedbackPage } from "./FaqFeedbackPage";
import { GameLandingPage } from "./GameLandingPage";
import { ProfilePage } from "./ProfilePage";
import { SimulationsPage } from "./SimulationsPage";
import { TrainingPage } from "./TrainingPage";
import { UserDashboard } from "./UserDashboard";
import { UserSettingsPage } from "./UserSettingsPage";

export function UserRoute({ path, session }: { path: string; session: LoginResponse }) {
  if (path === "/app/settings") return <UserSettingsPage session={session} />;
  if (path === "/app/faq-feedback") return <FaqFeedbackPage />;
  if (path === "/app/training") return <TrainingPage session={session} token={session.accessToken} />;
  if (path === "/app/game") return <GameLandingPage />;
  if (path === "/app/simulations") return <SimulationsPage />;
  if (path === "/app/profile") return <ProfilePage session={session} />;

  return <UserDashboard session={session} />;
}
