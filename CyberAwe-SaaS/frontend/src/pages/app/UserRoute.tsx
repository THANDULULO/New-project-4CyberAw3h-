import { type LoginResponse } from "../../lib/api";
import { FaqFeedbackPage } from "./FaqFeedbackPage";
import { GameLandingPage } from "./GameLandingPage";
import { ProfilePage } from "./ProfilePage";
import { SimulationsPage } from "./SimulationsPage";
import { ThreatPulsePage } from "./ThreatPulsePage";
import { TrainingPage } from "./TrainingPage";
import { UserDashboard } from "./UserDashboard";
import { UserSettingsPage } from "./UserSettingsPage";
import { type Theme } from "../types";

export function UserRoute({
  path,
  session,
  theme,
  onToggleTheme
}: {
  path: string;
  session: LoginResponse;
  theme: Theme;
  onToggleTheme: () => void;
}) {
  if (path === "/app/settings") return <UserSettingsPage session={session} theme={theme} onToggleTheme={onToggleTheme} />;
  if (path === "/app/faq-feedback") return <FaqFeedbackPage />;
  if (path === "/app/training") return <TrainingPage session={session} />;
  if (path === "/app/game") return <GameLandingPage session={session} />;
  if (path === "/app/simulations") return <SimulationsPage session={session} />;
  if (path === "/app/threat-pulse") return <ThreatPulsePage session={session} />;
  if (path === "/app/profile") return <ProfilePage session={session} />;

  return <UserDashboard session={session} />;
}
