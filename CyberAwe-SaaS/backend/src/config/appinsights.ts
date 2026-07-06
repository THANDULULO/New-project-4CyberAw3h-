// Must be the first import in server.ts — initializes before any other module
import * as appInsights from "applicationinsights";

let client: appInsights.TelemetryClient | null = null;

export function initAppInsights(connectionString: string | undefined) {
  if (!connectionString) return;

  appInsights
    .setup(connectionString)
    .setAutoCollectRequests(true)
    .setAutoCollectExceptions(true)
    .setAutoCollectDependencies(true)
    .setAutoCollectPerformance(true, true)
    .setAutoCollectHeartbeat(true)
    .setSendLiveMetrics(false)
    .start();

  client = appInsights.defaultClient;
  client.context.tags[client.context.keys.cloudRole] = "cyberaw3h-api";
}

export function trackException(error: Error, properties?: Record<string, string>) {
  client?.trackException({ exception: error, properties });
}

export function trackEvent(name: string, properties?: Record<string, string>) {
  client?.trackEvent({ name, properties });
}
