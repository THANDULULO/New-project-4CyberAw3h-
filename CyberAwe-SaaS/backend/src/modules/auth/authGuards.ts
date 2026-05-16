import { createHash } from "node:crypto";
import {
  deleteThrottleValue,
  getThrottleValue,
  resetThrottleStoreForTests,
  setThrottleValue
} from "../security/throttleStore.js";

const loginFailureWindowMs = 15 * 60 * 1000;
const loginLockoutMs = 15 * 60 * 1000;

type FailureBucket = {
  attempts: number;
  windowStartedAt: number;
  lockedUntil: number | null;
};

type LoginGuardInput = {
  institutionId: string;
  email: string;
  sourceIp?: string | null;
};

type LoginLockout = {
  scope: "account" | "ip";
  lockedUntil: Date;
  retryAfterSeconds: number;
};

export async function getLoginLockout(input: LoginGuardInput): Promise<LoginLockout | null> {
  const now = Date.now();
  const lockouts: LoginLockout[] = [];

  for (const { scope, key } of loginFailureKeys(input)) {
    const bucket = await getThrottleValue<FailureBucket>(key, now);

    if (bucket?.lockedUntil && bucket.lockedUntil > now) {
      lockouts.push({
        scope,
        lockedUntil: new Date(bucket.lockedUntil),
        retryAfterSeconds: Math.ceil((bucket.lockedUntil - now) / 1000)
      });
    }
  }

  return lockouts.sort((left, right) => right.lockedUntil.getTime() - left.lockedUntil.getTime())[0] ?? null;
}

export async function recordLoginFailure(input: LoginGuardInput): Promise<LoginLockout | null> {
  const now = Date.now();
  let activeLockout: LoginLockout | null = null;

  for (const { scope, key, maxAttempts } of loginFailureKeys(input)) {
    const existing = await getThrottleValue<FailureBucket>(key, now);
    const bucket =
      existing && now - existing.windowStartedAt <= loginFailureWindowMs
        ? existing
        : { attempts: 0, windowStartedAt: now, lockedUntil: null };

    bucket.attempts += 1;

    if (bucket.attempts >= maxAttempts) {
      bucket.lockedUntil = now + loginLockoutMs;
      activeLockout = {
        scope,
        lockedUntil: new Date(bucket.lockedUntil),
        retryAfterSeconds: Math.ceil(loginLockoutMs / 1000)
      };
    }

    const expiresAt = Math.max(bucket.windowStartedAt + loginFailureWindowMs, bucket.lockedUntil ?? 0);
    await setThrottleValue(key, bucket, expiresAt - now);
  }

  return activeLockout;
}

export async function clearLoginFailures(input: LoginGuardInput) {
  for (const { key, scope } of loginFailureKeys(input)) {
    if (scope !== "account") continue;
    await deleteThrottleValue(key);
  }
}

export function resetAuthGuardsForTests() {
  resetThrottleStoreForTests();
}

function loginFailureKeys(input: LoginGuardInput) {
  const institutionId = input.institutionId.trim().toLowerCase();
  const email = input.email.trim().toLowerCase();
  const sourceIp = input.sourceIp?.trim() || "unknown";

  return [
    {
      scope: "account" as const,
      key: hashKey(["login-account", institutionId, email]),
      maxAttempts: 5
    },
    {
      scope: "ip" as const,
      key: hashKey(["login-ip", institutionId, sourceIp]),
      maxAttempts: 25
    }
  ];
}

function hashKey(parts: string[]) {
  return createHash("sha256").update(parts.join("|")).digest("hex");
}
