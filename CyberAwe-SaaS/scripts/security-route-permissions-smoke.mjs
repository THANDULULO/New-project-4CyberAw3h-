const apiBase = (process.env.CYBERAW3H_API_BASE ?? "http://localhost:4000/api").replace(/\/$/, "");

const accounts = {
  platformOwner: {
    label: "Operations owner",
    institutionId: "cyberaw3h",
    email: "owner@cyberaw3h.com",
    password: "CyberAw3hOwner!2026"
  },
  tenantAdmin: {
    label: "Institution management",
    institutionId: "ump",
    email: "admin@ump.ac.za",
    password: "CyberAw3hAdmin!2026"
  },
  learner: {
    label: "Learner",
    institutionId: "ump",
    email: "student@ump.ac.za",
    password: "CyberAw3hStudent!2026"
  },
  // A second, separate tenant - used only for cross-tenant isolation checks
  // below (FR-TEN-002 / NFR-PRI-001). Every other check in this file proves
  // role-based permission enforcement within one tenant; these prove the
  // tenant boundary itself, using a real user id from a different tenant
  // rather than a random/nonexistent one, so a 404 here actually demonstrates
  // the tenant-scoped WHERE clause is doing real work.
  otherTenantAdmin: {
    label: "Aureon workspace manager",
    institutionId: "aureon",
    email: "security.admin@aureon.co.za",
    password: "CyberAw3hAdmin!2026"
  }
};

const routeChecks = [
  {
    actor: "anonymous",
    description: "anonymous users cannot access workspace analytics",
    method: "GET",
    path: "/analytics/dashboard",
    expectedStatus: 401
  },
  {
    actor: "anonymous",
    description: "anonymous users cannot access operations organizations",
    method: "GET",
    path: "/tenants",
    expectedStatus: 401
  },
  {
    actor: "anonymous",
    description: "anonymous users cannot access learner threat feed",
    method: "GET",
    path: "/threats/feed",
    expectedStatus: 401
  },
  {
    actor: "platformOwner",
    description: "operations owners can read organizations",
    method: "GET",
    path: "/tenants",
    expectedStatus: 200
  },
  {
    actor: "platformOwner",
    description: "operations owners can read operations audit log",
    method: "GET",
    path: "/tenants/platform/audit-log",
    expectedStatus: 200
  },
  {
    actor: "platformOwner",
    description: "operations owners can read content governance",
    method: "GET",
    path: "/content/platform/modules",
    expectedStatus: 200
  },
  {
    actor: "platformOwner",
    description: "operations owners can read workspace analytics",
    method: "GET",
    path: "/analytics/dashboard",
    expectedStatus: 200
  },
  {
    actor: "tenantAdmin",
    description: "workspace managers can read workspace analytics",
    method: "GET",
    path: "/analytics/dashboard",
    expectedStatus: 200
  },
  {
    actor: "tenantAdmin",
    description: "workspace managers can read users",
    method: "GET",
    path: "/users?page=1&pageSize=5",
    expectedStatus: 200
  },
  {
    actor: "tenantAdmin",
    description: "workspace managers can read sessions",
    method: "GET",
    path: "/sessions?page=1&pageSize=5",
    expectedStatus: 200
  },
  {
    actor: "tenantAdmin",
    description: "workspace managers can read workspace audit log",
    method: "GET",
    path: "/audit?page=1&pageSize=5",
    expectedStatus: 200
  },
  {
    actor: "tenantAdmin",
    description: "workspace managers can read workspace modules",
    method: "GET",
    path: "/content/modules",
    expectedStatus: 200
  },
  {
    actor: "tenantAdmin",
    description: "workspace managers can read CyberModStore modules",
    method: "GET",
    path: "/content/cybermodstore/modules",
    expectedStatus: 200
  },
  {
    actor: "tenantAdmin",
    description: "workspace managers can read workspace settings",
    method: "GET",
    path: "/tenants/current/settings",
    expectedStatus: 200
  },
  {
    actor: "tenantAdmin",
    description: "workspace managers cannot read operations organizations",
    method: "GET",
    path: "/tenants",
    expectedStatus: 403,
    expectedPermission: "platform.tenants.read"
  },
  {
    actor: "tenantAdmin",
    description: "workspace managers cannot read operations audit log",
    method: "GET",
    path: "/tenants/platform/audit-log",
    expectedStatus: 403,
    expectedPermission: "platform.audit.read"
  },
  {
    actor: "tenantAdmin",
    description: "workspace managers cannot read operations content library",
    method: "GET",
    path: "/content/platform/modules",
    expectedStatus: 403,
    expectedPermission: "platform.content.read"
  },
  {
    actor: "learner",
    description: "learners can read their adaptive feed",
    method: "GET",
    path: "/analytics/me/adaptive-feed",
    expectedStatus: 200
  },
  {
    actor: "learner",
    description: "learners can read their training",
    method: "GET",
    path: "/training/me",
    expectedStatus: 200
  },
  {
    actor: "learner",
    description: "learners can read simulations",
    method: "GET",
    path: "/phishing/simulations",
    expectedStatus: 200
  },
  {
    actor: "learner",
    description: "learners can read their preferences",
    method: "GET",
    path: "/settings/me/preferences",
    expectedStatus: 200
  },
  {
    actor: "learner",
    description: "learners can read threat feed",
    method: "GET",
    path: "/threats/feed",
    expectedStatus: 200
  },
  {
    actor: "learner",
    description: "learners cannot read workspace analytics",
    method: "GET",
    path: "/analytics/dashboard",
    expectedStatus: 403,
    expectedPermission: "analytics.read"
  },
  {
    actor: "learner",
    description: "learners cannot read workspace users",
    method: "GET",
    path: "/users",
    expectedStatus: 403,
    expectedPermission: "users.read"
  },
  {
    actor: "learner",
    description: "learners cannot read workspace sessions",
    method: "GET",
    path: "/sessions",
    expectedStatus: 403,
    expectedPermission: "sessions.read"
  },
  {
    actor: "learner",
    description: "learners cannot read workspace audit log",
    method: "GET",
    path: "/audit",
    expectedStatus: 403,
    expectedPermission: "audit.read"
  },
  {
    actor: "learner",
    description: "learners cannot read compliance reports",
    method: "GET",
    path: "/compliance/reports",
    expectedStatus: 403,
    expectedPermission: "compliance.reports.read"
  },
  {
    actor: "learner",
    description: "learners cannot read workspace modules",
    method: "GET",
    path: "/content/modules",
    expectedStatus: 403,
    expectedPermission: "content.tenant.read"
  },
  {
    actor: "learner",
    description: "learners cannot read campaign management list",
    method: "GET",
    path: "/campaigns",
    expectedStatus: 403,
    expectedPermission: "campaigns.read"
  },
  {
    actor: "learner",
    description: "learners cannot read workspace settings",
    method: "GET",
    path: "/tenants/current/settings",
    expectedStatus: 403,
    expectedPermission: "tenant.settings.read"
  },
  {
    actor: "learner",
    description: "learners cannot read operations organizations",
    method: "GET",
    path: "/tenants",
    expectedStatus: 403,
    expectedPermission: "platform.tenants.read"
  },
  {
    actor: "learner",
    description: "learners cannot read operations content",
    method: "GET",
    path: "/content/platform/modules",
    expectedStatus: 403,
    expectedPermission: "platform.content.read"
  }
];

const checks = [];

function record(name, ok, detail = "") {
  checks.push({ name, ok, detail });
  const status = ok ? "ok" : "fail";
  console.log(`${status} ${name}${detail ? ` - ${detail}` : ""}`);
}

async function request(path, token, options = {}) {
  const response = await fetch(`${apiBase}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers ?? {})
    }
  });
  const text = await response.text();
  let body = null;

  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }

  return { response, body };
}

async function login(account) {
  const { response, body } = await request("/auth/login", null, {
    method: "POST",
    body: JSON.stringify({
      institutionId: account.institutionId,
      email: account.email,
      password: account.password
    })
  });

  if (!response.ok) {
    throw new Error(`${account.label} login failed: ${response.status} ${JSON.stringify(body)}`);
  }

  record(`${account.label} login`, Boolean(body.accessToken), `status ${response.status}`);
  return { accessToken: body.accessToken, userId: body.user?.id };
}

function permissionMatches(body, expectedPermission) {
  if (!expectedPermission) {
    return true;
  }

  return body && typeof body === "object" && body.requiredPermission === expectedPermission;
}

async function main() {
  console.log(`CyberAw3h security route permission smoke against ${apiBase}`);

  const sessions = {
    platformOwner: await login(accounts.platformOwner),
    tenantAdmin: await login(accounts.tenantAdmin),
    learner: await login(accounts.learner),
    otherTenantAdmin: await login(accounts.otherTenantAdmin)
  };

  for (const check of routeChecks) {
    const token = check.actor === "anonymous" ? null : sessions[check.actor]?.accessToken;
    const { response, body } = await request(check.path, token, { method: check.method });
    const statusMatches = response.status === check.expectedStatus;
    const expectedPermissionMatches = permissionMatches(body, check.expectedPermission);

    record(
      check.description,
      statusMatches && expectedPermissionMatches,
      `expected ${check.expectedStatus}, got ${response.status}${
        check.expectedPermission ? `, permission ${body?.requiredPermission ?? "missing"}` : ""
      }`
    );
  }

  // ── Cross-tenant isolation (FR-TEN-002 / NFR-PRI-001) ──────────────────────
  // ump's tenant admin targets the Aureon admin's real user id. If tenant
  // scoping in eraseUser()'s lookup (WHERE id = ? AND tenantId = ?) were
  // broken, this would either succeed (200) or 403 on a permission check
  // rather than 404 - a 404 here specifically proves the target row is
  // invisible outside its own tenant, not just that the action is disallowed.
  {
    const { response, body } = await request(`/users/${sessions.otherTenantAdmin.userId}/erase`, sessions.tenantAdmin.accessToken, {
      method: "POST"
    });
    record(
      "workspace managers cannot erase a user from a different tenant (cross-tenant isolation)",
      response.status === 404,
      `expected 404, got ${response.status} ${JSON.stringify(body).slice(0, 120)}`
    );
  }

  // ── users.erase permission gate (separate from users.delete/deactivate) ───
  {
    const { response, body } = await request("/users/smoke-test-nonexistent-id/erase", sessions.learner.accessToken, {
      method: "POST"
    });
    record(
      "learners cannot erase user data",
      response.status === 403 && permissionMatches(body, "users.erase"),
      `expected 403/users.erase, got ${response.status} ${JSON.stringify(body).slice(0, 120)}`
    );
  }

  // ── Self-service data export is available to every authenticated role ─────
  for (const actor of ["tenantAdmin", "learner"]) {
    const { response } = await request("/users/me/export", sessions[actor].accessToken, { method: "GET" });
    record(`${accounts[actor].label} can export their own data`, response.status === 200, `expected 200, got ${response.status}`);
  }

  const failures = checks.filter((check) => !check.ok);

  if (failures.length > 0) {
    console.error(`Security route permission smoke failed: ${failures.length} check(s) failed.`);
    process.exit(1);
  }

  console.log(`Security route permission smoke passed: ${checks.length} checks.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
