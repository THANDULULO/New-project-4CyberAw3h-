import { createHash } from "node:crypto";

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

const failureBuckets = new Map<string, FailureBucket>();

export function getLoginLockout(input: LoginGuardInput): LoginLockout | null {
  const now = Date.now();
  pruneExpiredBuckets(now);

  const lockouts = loginFailureKeys(input)
    .map(({ scope, key }) => {
      const bucket = failureBuckets.get(key);
      if (!bucket?.lockedUntil || bucket.lockedUntil <= now) return null;

      return {
        scope,
        lockedUntil: new Date(bucket.lockedUntil),
        retryAfterSeconds: Math.ceil((bucket.lockedUntil - now) / 1000)
      };
    })
    .filter((lockout): lockout is LoginLockout => Boolean(lockout));

  return lockouts.sort((left, right) => right.lockedUntil.getTime() - left.lockedUntil.getTime())[0] ?? null;
}

export function recordLoginFailure(input: LoginGuardInput): LoginLockout | null {
  const now = Date.now();
  let activeLockout: LoginLockout | null = null;

  for (const { scope, key, maxAttempts } of loginFailureKeys(input)) {
    const existing = failureBuckets.get(key);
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

    failureBuckets.set(key, bucket);
  }

  return activeLockout;
}

export function clearLoginFailures(input: LoginGuardInput) {
  for (const { key, scope } of loginFailureKeys(input)) {
    if (scope !== "account") continue;
    failureBuckets.delete(key);
  }
}

export function resetAuthGuardsForTests() {
  failureBuckets.clear();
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

function pruneExpiredBuckets(now: number) {
  for (const [key, bucket] of failureBuckets) {
    const lockoutActive = bucket.lockedUntil && bucket.lockedUntil > now;
    const windowActive = now - bucket.windowStartedAt <= loginFailureWindowMs;

    if (!lockoutActive && !windowActive) {
      failureBuckets.delete(key);
    }
  }
}

function hashKey(parts: string[]) {
  return createHash("sha256").update(parts.join("|")).digest("hex");
}
