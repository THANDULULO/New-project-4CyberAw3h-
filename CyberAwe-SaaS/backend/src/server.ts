import { createApp } from "./app.js";
import { env } from "./config/env.js";

const app = createApp();

app.listen(env.apiPort, () => {
  console.log(`CyberAwe API listening on http://localhost:${env.apiPort}`);
});

