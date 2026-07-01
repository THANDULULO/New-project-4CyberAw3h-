const apiBase = (process.env.CYBERAW3H_API_BASE ?? "http://localhost:4000/api").replace(/\/$/, "");

const accounts = {
  platformOwner: {
    label: "Operations owner",
    institutionId: "cyberaw3h",
    email: "owner@cyberaw3h.com",
    password: "CyberAw3hOwner!2026",
    expectedRoute: "/platform/analytics"
  },
  institutionAdmin: {
    label: "Institution management",
    institutionId: "ump",
    email: "admin@ump.ac.za",
    password: "CyberAw3hAdmin!2026",
    expectedRoute: "/admin/analytics"
  },
  learner: {
    label: "Learner",
    institutionId: "ump",
    email: "student@ump.ac.za",
    password: "CyberAw3hStudent!2026",
    expectedRoute: "/app/dashboard"
  }
};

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
  const body = text ? JSON.parse(text) : null;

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

  const defaultRoute = body.user?.defaultRoute;
  record(
    `${account.label} login`,
    defaultRoute === account.expectedRoute,
    `route ${defaultRoute ?? "missing"}`
  );

  return body.accessToken;
}

async function expectOk(name, path, token) {
  const { response } = await request(path, token);
  record(name, response.ok, `${response.status}`);
}

async function expectDenied(name, path, token) {
  const { response } = await request(path, token);
  record(name, response.status === 403, `${response.status}`);
}

async function main() {
  console.log(`CyberAw3h production validation smoke against ${apiBase}`);

  const health = await fetch(`${apiBase}/health`);
  record("API health", health.ok, `${health.status}`);

  const platformToken = await login(accounts.platformOwner);
  const adminToken = await login(accounts.institutionAdmin);
  const learnerToken = await login(accounts.learner);

  await expectOk("Operations organizations", "/tenants", platformToken);
  await expectOk("Operations CyberModStore", "/content/platform/modules", platformToken);
  await expectOk("Operations audit", "/audit", platformToken);

  await expectOk("Management analytics dashboard", "/analytics/dashboard", adminToken);
  await expectOk("Management campaigns", "/campaigns", adminToken);
  await expectOk("Management compliance reports", "/compliance/reports", adminToken);
  await expectOk("Management audit", "/audit", adminToken);

  await expectOk("Learner adaptive feed", "/analytics/me/adaptive-feed", learnerToken);
  await expectOk("Learner training", "/training/me", learnerToken);
  await expectOk("Learner game profile", "/game/profile", learnerToken);
  await expectOk("Learner simulations", "/phishing/simulations", learnerToken);
  await expectOk("Learner support", "/support/faqs", learnerToken);

  await expectDenied("Learner blocked from management analytics", "/analytics/dashboard", learnerToken);

  const failures = checks.filter((check) => !check.ok);

  if (failures.length > 0) {
    console.error(`Production validation smoke failed: ${failures.length} check(s) failed.`);
    process.exit(1);
  }

  console.log(`Production validation smoke passed: ${checks.length} checks.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
