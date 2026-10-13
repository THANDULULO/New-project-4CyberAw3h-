import { createLogger, defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

const apiProxyTarget = process.env.VITE_API_PROXY_TARGET ?? "http://localhost:4000";
// While the API container restarts (a rebuild, a crash, a slow start) every proxied
// request used to print a "socket hang up" stack trace. Now the proxy answers 503
// with a JSON message, logs one short line, and the app retries (see lib/api.ts).
let lastProxyWarning = 0;
const apiProxy = {
  "/api": {
    target: apiProxyTarget,
    configure: (proxy: {
      on: (event: string, listener: (error: Error, req: unknown, res: unknown) => void) => void;
    }) => {
      proxy.on("error", (error, _req, res) => {
        if (Date.now() - lastProxyWarning > 10_000) {
          lastProxyWarning = Date.now();
          console.warn(`[proxy] API at ${apiProxyTarget} is not answering (${(error as { code?: string }).code ?? error.message ?? "no response"}). Waiting for it...`);
        }
        const response = res as {
          headersSent?: boolean;
          writeHead?: (status: number, headers: Record<string, string>) => void;
          end?: (body?: string) => void;
          destroy?: () => void;
        };
        if (response.writeHead && response.end && !response.headersSent) {
          response.writeHead(503, { "Content-Type": "application/json", "Retry-After": "2" });
          response.end(JSON.stringify({ message: "The server is restarting. Please try again in a moment." }));
        } else {
          response.destroy?.();
        }
      });
    }
  }
};

// Vite prints a full stack trace for every proxied request that fails. The proxy above
// already answers 503 and logs one short line, so drop Vite's duplicate noise only.
const viteLogger = createLogger();
const defaultLoggerError = viteLogger.error.bind(viteLogger);
viteLogger.error = (message, options) => {
  if (message.includes("http proxy error")) return;
  defaultLoggerError(message, options);
};

const gameRuntimeChunkBudgetKiB = 1300;
const mainAppChunkBudgetKiB = 500;
const asyncFeatureChunkBudgetKiB = 800;

function bundleBudgetPlugin(): Plugin {
  return {
    name: "cyberaw3h-bundle-budgets",
    apply: "build",
    generateBundle(_, bundle) {
      for (const output of Object.values(bundle)) {
        if (output.type !== "chunk") continue;

        const sizeKiB = output.code.length / 1024;
        const moduleIds = Object.keys(output.modules).map((id) => id.replace(/\\/g, "/"));
        const isGameRuntime = output.name === "game-phaser";
        const isGameFeature = moduleIds.some((id) => id.includes("/src/game/"));
        const limitKiB = isGameRuntime
          ? gameRuntimeChunkBudgetKiB
          : output.isEntry || isGameFeature
            ? mainAppChunkBudgetKiB
            : asyncFeatureChunkBudgetKiB;

        if (sizeKiB > limitKiB) {
          this.error(
            `${output.fileName} is ${sizeKiB.toFixed(1)} KiB, above the ${limitKiB} KiB CyberAw3h bundle budget.`
          );
        }
      }
    }
  };
}

export default defineConfig({
  customLogger: viteLogger,
  plugins: [
    react(),
    bundleBudgetPlugin(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["cyberaw3h-mark.svg", "favicon.svg", "microsoft-logo.svg"],
      manifest: {
        name: "CyberAw3h — Cybersecurity Awareness",
        short_name: "CyberAw3h",
        description: "Adaptive cybersecurity awareness training for organizations",
        theme_color: "#0d1117",
        background_color: "#0d1117",
        display: "standalone",
        start_url: "/",
        scope: "/",
        orientation: "portrait-primary",
        icons: [
          { src: "/cyberaw3h-mark.svg", sizes: "any", type: "image/svg+xml", purpose: "any maskable" }
        ],
        categories: ["education", "productivity", "security"]
      },
      workbox: {
        cleanupOutdatedCaches: true,
        globPatterns: ["**/*.{js,css,html,svg,png,ico,woff2}"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//]
      },
      devOptions: { enabled: false }
    })
  ],
  build: {
    chunkSizeWarningLimit: gameRuntimeChunkBudgetKiB,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalizedId = id.replace(/\\/g, "/");

          if (normalizedId.includes("/node_modules/phaser/")) {
            return "game-phaser";
          }

          return undefined;
        }
      }
    }
  },
  server: {
    proxy: apiProxy
  },
  preview: {
    proxy: apiProxy
  }
});
