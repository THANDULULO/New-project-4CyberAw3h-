import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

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
  plugins: [react(), bundleBudgetPlugin()],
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
