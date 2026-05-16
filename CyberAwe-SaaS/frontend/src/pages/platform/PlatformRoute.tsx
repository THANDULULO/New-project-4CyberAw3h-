import { ContentStorePage } from "./ContentStorePage";
import { PlatformAuditPage } from "./PlatformAuditPage";
import { PlatformInstitutionsPage } from "./PlatformInstitutionsPage";

export function PlatformRoute({ path, token }: { path: string; token: string }) {
  if (path === "/platform/content-store") {
    return <ContentStorePage token={token} />;
  }

  if (path === "/platform/audit") {
    return <PlatformAuditPage token={token} />;
  }

  return <PlatformInstitutionsPage token={token} />;
}
