import { env } from "./config/env.js";
// Application Insights must be initialized before any other module
import { initAppInsights } from "./config/appinsights.js";
initAppInsights(env.appInsightsConnectionString);

import { createApp } from "./app.js";
import { logger } from "./config/logger.js";

const app = createApp();

app.listen(env.apiPort, () => {
  logger.info({ port: env.apiPort, env: env.nodeEnv }, "CyberAw3h API started");
});
