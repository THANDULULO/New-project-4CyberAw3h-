import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

const apiProxyTarget = process.env.VITE_API_PROXY_TARGET ?? "http://localhost:4000";
const apiProxy = {
  "/api": apiProxyTarget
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
        globPatterns: ["**/*.{js,css,html,svg,png,ico,woff2}"],
        runtimeCaching: [
          {
            urlPattern: /^\/api\//,
            handler: "NetworkFirst",
            options: {
              cacheName: "cyberaw3h-api",
              networkTimeoutSeconds: 10,
              expiration: { maxEntries: 50, maxAgeSeconds: 300 },
              cacheableResponse: { statuses: [0, 200] }
            }
          }
        ],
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
