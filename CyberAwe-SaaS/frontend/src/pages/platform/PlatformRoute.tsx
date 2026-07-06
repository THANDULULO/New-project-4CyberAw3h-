import { ErrorPage } from "../shared/ErrorPage";
import { ContentStorePage } from "./ContentStorePage";
import { PlatformAnalyticsPage } from "./PlatformAnalyticsPage";
import { PlatformAuditPage } from "./PlatformAuditPage";
import { PlatformBillingPage } from "./PlatformBillingPage";
import { PlatformInstitutionsPage } from "./PlatformInstitutionsPage";

const knownPlatformRoutes = new Set([
  "/platform/tenants",
  "/platform/analytics",
  "/platform/content-store",
  "/platform/audit",
  "/platform/billing"
]);

export function PlatformRoute({
  path,
  token,
  onNavigate
}: {
  path: string;
  token: string;
  onNavigate: (path: string) => void;
}) {
  if (path === "/platform/analytics") {
    return <PlatformAnalyticsPage token={token} />;
  }

  if (path === "/platform/content-store") {
    return <ContentStorePage token={token} />;
  }

  if (path === "/platform/audit") {
    return <PlatformAuditPage token={token} />;
  }

  if (path === "/platform/billing") {
    return <PlatformBillingPage token={token} />;
  }

  if (!knownPlatformRoutes.has(path)) {
    return (
      <ErrorPage
        type="404"
        defaultRoute="/platform/tenants"
        onNavigate={onNavigate}
      />
    );
  }

  return <PlatformInstitutionsPage token={token} />;
}
