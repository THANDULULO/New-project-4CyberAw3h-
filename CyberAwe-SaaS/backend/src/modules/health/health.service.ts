import { prisma } from "../../config/prisma.js";
import { getThrottleStoreHealth } from "../security/throttleStore.js";

type HealthCheck = {
  status: "ok" | "degraded" | "error";
  latencyMs?: number;
  mode?: string;
  message?: string;
};

export async function getReadinessHealth() {
  const checks = {
    database: await checkDatabase(),
    throttleStore: await checkThrottleStore()
  };
  const ready = Object.values(checks).every((check) => check.status === "ok");

  return {
    status: ready ? "ready" : "degraded",
    service: "cyberawe-api",
    checkedAt: new Date().toISOString(),
    checks
  };
}

async function checkDatabase(): Promise<HealthCheck> {
  const startedAt = Date.now();

  try {
    await prisma.$queryRaw`SELECT 1`;
    return {
      status: "ok",
      latencyMs: Date.now() - startedAt
    };
  } catch (error) {
    return {
      status: "error",
      latencyMs: Date.now() - startedAt,
      message: error instanceof Error ? error.message : "Database readiness check failed."
    };
  }
}

async function checkThrottleStore(): Promise<HealthCheck> {
  try {
    return await getThrottleStoreHealth();
  } catch (error) {
    return {
      status: "error",
      message: error instanceof Error ? error.message : "Throttle store readiness check failed."
    };
  }
}
