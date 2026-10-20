import { env } from "./config/env.js";
// Application Insights must be initialized before any other module
import { initAppInsights } from "./config/appinsights.js";
initAppInsights(env.appInsightsConnectionString);

import { createApp } from "./app.js";
import { trackException } from "./config/appinsights.js";
import { logger } from "./config/logger.js";
import { ensureCoreLearnFolders } from "./modules/learning/coreFolders.service.js";
import { ensureCoreSimulationScenarios } from "./modules/phishing/coreScenarios.js";
import { ensureZoneLocalGameStageLevels } from "./modules/game/game.service.js";

const app = createApp();

app.listen(env.apiPort, () => {
  logger.info({ port: env.apiPort, env: env.nodeEnv }, "CyberAw3h API started");

  // The five core-topic Learn folders are part of the app. A failure here must
  // not stop the API, the folders are re-checked on the next start.
  ensureCoreLearnFolders()
    .then((changes) => {
      if (changes > 0) logger.info({ changes }, "Core Learn folders brought up to date");
    })
    .catch((error) => logger.warn({ err: error }, "Could not verify the core Learn folders"));

  // Same for the five core simulation scenarios (one per topic).
  ensureCoreSimulationScenarios().catch((error) =>
    logger.warn({ err: error }, "Could not verify the core simulation scenarios")
  );

  // Renumbers any game level still numbered globally instead of per zone.
  // Idempotent — does nothing once every zone is already 1..N locally. A
  // failure here must surface loudly: it used to be swallowed as a plain
  // warning, which let a real bug sit half-applied in production across
  // several deploys with nothing visible pointing at it.
  ensureZoneLocalGameStageLevels()
    .then((changed) => {
      if (changed > 0) logger.info({ changed }, "Renumbered game levels to be zone-local");
    })
    .catch((error) => {
      logger.error({ err: error }, "Game level renumbering failed — levels may still be numbered globally");
      trackException(error, { context: "ensureZoneLocalGameStageLevels" });
    });
});
