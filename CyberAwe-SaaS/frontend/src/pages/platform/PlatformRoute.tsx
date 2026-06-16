import { PlaceholderView } from "../shared/PlaceholderView";
import { ContentStorePage } from "./ContentStorePage";
import { PlatformAnalyticsPage } from "./PlatformAnalyticsPage";
import { PlatformAuditPage } from "./PlatformAuditPage";
import { PlatformInstitutionsPage } from "./PlatformInstitutionsPage";

export function PlatformRoute({ path, token }: { path: string; token: string }) {
  if (path === "/platform/analytics") {
    return <PlatformAnalyticsPage token={token} />;
  }

  if (path === "/platform/content-store") {
    return <ContentStorePage token={token} />;
  }

  if (path === "/platform/audit") {
    return <PlatformAuditPage token={token} />;
  }

  if (path !== "/platform/tenants") {
    return (
      <PlaceholderView
        eyebrow="Operations Route"
        title="This operations area is not available"
        description="Use the navigation to open organizations, content library, or audit trail."
      />
    );
  }

  return <PlatformInstitutionsPage token={token} />;
}
