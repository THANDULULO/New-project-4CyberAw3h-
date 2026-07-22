import { lazy, Suspense } from "react";
import { ErrorPage } from "../shared/ErrorPage";
import { RouteFallback } from "../shared/RouteFallback";

const ContentStorePage = lazy(() => import("./ContentStorePage").then((module) => ({ default: module.ContentStorePage })));
const PlatformAnalyticsPage = lazy(() =>
  import("./PlatformAnalyticsPage").then((module) => ({ default: module.PlatformAnalyticsPage }))
);
const PlatformAuditPage = lazy(() => import("./PlatformAuditPage").then((module) => ({ default: module.PlatformAuditPage })));
const PlatformBillingPage = lazy(() =>
  import("./PlatformBillingPage").then((module) => ({ default: module.PlatformBillingPage }))
);
const PlatformInstitutionsPage = lazy(() =>
  import("./PlatformInstitutionsPage").then((module) => ({ default: module.PlatformInstitutionsPage }))
);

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
    return (
      <Suspense fallback={<RouteFallback label="Loading analytics..." />}>
        <PlatformAnalyticsPage token={token} />
      </Suspense>
    );
  }

  if (path === "/platform/content-store") {
    return (
      <Suspense fallback={<RouteFallback label="Loading content store..." />}>
        <ContentStorePage token={token} />
      </Suspense>
    );
  }

  if (path === "/platform/audit") {
    return (
      <Suspense fallback={<RouteFallback label="Loading audit trail..." />}>
        <PlatformAuditPage token={token} />
      </Suspense>
    );
  }

  if (path === "/platform/billing") {
    return (
      <Suspense fallback={<RouteFallback label="Loading billing..." />}>
        <PlatformBillingPage token={token} />
      </Suspense>
    );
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

  return (
    <Suspense fallback={<RouteFallback label="Loading institutions..." />}>
      <PlatformInstitutionsPage token={token} />
    </Suspense>
  );
}
