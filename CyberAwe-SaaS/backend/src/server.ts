import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";

const app = createApp();

app.listen(env.apiPort, () => {
  logger.info({ port: env.apiPort, env: env.nodeEnv }, "CyberAw3h API started");
});

