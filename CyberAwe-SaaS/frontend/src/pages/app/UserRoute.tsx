import { type LoginResponse } from "../../lib/api";
import { FaqFeedbackPage } from "./FaqFeedbackPage";
import { GameLandingPage } from "./GameLandingPage";
import { ProfilePage } from "./ProfilePage";
import { SimulationsPage } from "./SimulationsPage";
import { ThreatPulsePage } from "./ThreatPulsePage";
import { TrainingPage } from "./TrainingPage";
import { UserDashboard } from "./UserDashboard";
import { UserSettingsPage } from "./UserSettingsPage";

export function UserRoute({ path, session }: { path: string; session: LoginResponse }) {
  if (path === "/app/settings") return <UserSettingsPage session={session} />;
  if (path === "/app/faq-feedback") return <FaqFeedbackPage />;
  if (path === "/app/training") return <TrainingPage session={session} />;
  if (path === "/app/game") return <GameLandingPage session={session} />;
  if (path === "/app/simulations") return <SimulationsPage session={session} />;
  if (path === "/app/threat-pulse") return <ThreatPulsePage session={session} />;
  if (path === "/app/profile") return <ProfilePage session={session} />;

  return <UserDashboard session={session} />;
}
