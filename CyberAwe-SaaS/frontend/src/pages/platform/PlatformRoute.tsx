import { PlaceholderView } from "../shared/PlaceholderView";
import { ContentStorePage } from "./ContentStorePage";

export function PlatformRoute({ path, token }: { path: string; token: string }) {
  if (path === "/platform/content-store") {
    return <ContentStorePage token={token} />;
  }

  return (
    <PlaceholderView
      eyebrow="Platform Owner Console"
      title={
        path === "/platform/audit"
            ? "Platform audit"
            : "Tenant management"
      }
      description="This route is reserved for CyberAw3h-wide administration and is separate from tenant admin workflows."
    />
  );
}
