import { createApp } from "./app.js";
import { env } from "./config/env.js";

const app = createApp();

const server = app.listen(env.apiPort, () => {
  console.log(`CyberAwe API listening on http://localhost:${env.apiPort}`);
});

server.on("error", (error: NodeJS.ErrnoException) => {
  if (error.code === "EADDRINUSE") {
    console.error(
      `Port ${env.apiPort} is already in use. Set API_PORT in backend/.env to a free port and restart the server.`
    );
    process.exit(1);
  }

  throw error;
});

