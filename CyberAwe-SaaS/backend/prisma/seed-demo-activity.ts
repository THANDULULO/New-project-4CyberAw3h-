/**
 * Demo activity generator for the UMP workspace.
 *
 * Creates ~30 fictional learners with ten weeks of believable activity (baselines, quizzes, phishing
 * simulations, game sessions, learning events, risk scores) so dashboards show a real story: click
 * rates falling and reporting rising over time.
 *
 *   npx tsx prisma/seed-demo-activity.ts            add (safe to re-run, deterministic IDs)
 *   npx tsx prisma/seed-demo-activity.ts --remove   delete every demo learner and their activity
 *
 * Demo learners use the reserved domain @ump-demo.example and have email notifications switched off,
 * so nothing is ever sent to them. Password for all of them: CyberAw3hUser!2026
 */
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  GameOutcome,
  InstitutionCategory,
  LearningEventType,
  Prisma,
  PrismaClient,
  Role,
  SimulationAction,
  SimulationAttemptStatus,
  UserStatus
} from "@prisma/client";
import { buildGameLearningSummary, type GameTelemetryEvent } from "../src/modules/game/gameLearningContract.js";

dotenv.config({ path: "../.env" });
dotenv.config();

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is required.");

const pool = new Pool({ connectionString: databaseUrl });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

const TENANT_SLUG = process.env.DEMO_TENANT_SLUG ?? "ump";
const DOMAIN = "ump-demo.example";
const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.now();

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20260925);
const between = (min: number, max: number) => min + rand() * (max - min);
const pick = <T>(items: T[]) => items[Math.floor(rand() * items.length)]!;
const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));
const daysAgo = (n: number) => new Date(NOW - n * DAY + Math.floor(between(0, 8)) * 60 * 60 * 1000);

const PEOPLE: Array<[string, string, string]> = [
  ["Sipho", "Dlamini", "Student Support"], ["Nomvula", "Khumalo", "Student Support"], ["Thabo", "Mahlangu", "Student Support"],
  ["Zanele", "Ndlovu", "Student Support"], ["Lwazi", "Sithole", "Student Support"], ["Ayanda", "Mokoena", "Student Support"],
  ["Palesa", "Maseko", "Student Support"], ["Bongani", "Nkosi", "Student Support"], ["Refilwe", "Molefe", "Student Support"],
  ["Sandile", "Zulu", "Student Support"], ["Naledi", "Mabaso", "Student Support"], ["Kagiso", "Tshabalala", "Student Support"],
  ["Precious", "Ngwenya", "Finance"], ["Themba", "Radebe", "Finance"], ["Lindiwe", "Mthembu", "Finance"],
  ["Johan", "van der Merwe", "Finance"], ["Fatima", "Patel", "Finance"],
  ["Busisiwe", "Mkhize", "Human Resources"], ["Andile", "Cele", "Human Resources"], ["Keabetswe", "Sello", "Human Resources"],
  ["Ruan", "Botha", "Human Resources"],
  ["Mpho", "Lekota", "ICT"], ["Siyabonga", "Shabalala", "ICT"], ["Charlene", "Naidoo", "ICT"],
  ["Tumelo", "Mashaba", "ICT"], ["Nhlanhla", "Buthelezi", "ICT"],
  ["Dr Ntombi", "Vilakazi", "Executive Leadership"], ["Prof Pieter", "Coetzee", "Executive Leadership"],
  ["Mandla", "Ngobeni", "Executive Leadership"], ["Yolande", "Steyn", "Executive Leadership"]
];

const CATEGORY_BY_DEPARTMENT: Record<string, InstitutionCategory> = {
  "Student Support": InstitutionCategory.STUDENT,
  Finance: InstitutionCategory.ADMIN_STAFF,
  "Human Resources": InstitutionCategory.ADMIN_STAFF,
  ICT: InstitutionCategory.IT_STAFF,
  "Executive Leadership": InstitutionCategory.EXECUTIVE
};
const CAMPAIGN_KEYWORD: Record<string, string> = {
  "Student Support": "Student", Finance: "Finance", "Human Resources": "HR", ICT: "ICT", "Executive Leadership": "Executive"
};
const TOPICS = ["Phishing Awareness", "Password Security", "Data Handling", "Incident Reporting"];
const TEMPLATES = ["invoice-lure", "unexpected-password-reset", "file-share", "executive-urgency", "unexpected-mfa-prompt", "clicked-link-report"];
const STAGES: Array<[string, string]> = [
  ["signal-basics-001", "Incident Reporting"], ["signal-basics-002", "Phishing Awareness"], ["phishing-bay-001", "Phishing Awareness"],
  ["phishing-bay-002", "Phishing Awareness"], ["gp-password-spray-001", "Password Security"]
];

const emailFor = (first: string, last: string) =>
  `${first}.${last}`.toLowerCase().replace(/^(dr|prof)\s+/, "").replace(/[^a-z.]/g, "") + `@${DOMAIN}`;

async function removeDemo(tenantId: string) {
  const users = await prisma.user.findMany({ where: { tenantId, email: { endsWith: `@${DOMAIN}` } }, select: { id: true } });
  const ids = users.map((user) => user.id);
  if (ids.length === 0) return console.log("No demo learners found.");
  const by = { userId: { in: ids } };
  await prisma.simulationEvent.deleteMany({ where: by });
  await prisma.simulationAttempt.deleteMany({ where: by });
  await prisma.quizAttempt.deleteMany({ where: by });
  await prisma.gameTelemetryEvent.deleteMany({ where: by });
  await prisma.gameSession.deleteMany({ where: by });
  await prisma.learningEvent.deleteMany({ where: by });
  await prisma.riskScore.deleteMany({ where: by });
  await prisma.campaignAssignment.deleteMany({ where: by });
  await prisma.assessmentResult.deleteMany({ where: by });
  await prisma.userPreference.deleteMany({ where: by });
  await prisma.roleAssignment.deleteMany({ where: by });
  await prisma.notification.deleteMany({ where: by });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  console.log(`Removed ${ids.length} demo learners and their activity.`);
}

function telemetryFor(topic: string, outcome: GameOutcome, mistakes: number): GameTelemetryEvent[] {
  const event = (type: GameTelemetryEvent["type"], severity: "LOW" | "MEDIUM" | "HIGH", at: number, details: Record<string, unknown>): GameTelemetryEvent =>
    ({ type, topic, severity, timestampOffsetMs: at, details });
  if (outcome === GameOutcome.PASSED) {
    return [event("SECURE_CHOICE_SELECTED", "LOW", 4200, { selected: "report", expected: "report" }), event("OBJECTIVE_COMPLETED", "LOW", 36000, { mistakes })];
  }
  if (outcome === GameOutcome.ABANDONED) {
    return [event("HINT_USED", "LOW", 9000, { hint: "retry" }), event("MISSION_ABANDONED", "LOW", 21000, { mistakes })];
  }
  return [event("RISKY_CHOICE_SELECTED", "MEDIUM", 5200, { selected: "allow", expected: "report" }), event("OBJECTIVE_FAILED", "MEDIUM", 30000, { mistakes })];
}

async function main() {
  const tenant = await prisma.tenant.findUnique({ where: { slug: TENANT_SLUG } });
  if (!tenant) throw new Error(`Tenant "${TENANT_SLUG}" not found. Run the main seed first.`);

  if (process.argv.includes("--remove")) {
    await removeDemo(tenant.id);
    return;
  }

  // 30 demo learners on top of the real accounts would otherwise show as e.g. "37 / 25 seats".
  if (tenant.seatsTotal < 100) {
    await prisma.tenant.update({ where: { id: tenant.id }, data: { seatsTotal: 100 } });
  }

  const assessment = await prisma.assessment.findFirst({ where: { title: "CyberAw3h Baseline Cybersecurity Assessment" } });
  if (!assessment) throw new Error("Baseline assessment missing. Run the main seed first.");
  const departments = new Map((await prisma.department.findMany({ where: { tenantId: tenant.id } })).map((d) => [d.name, d.id]));
  const campaigns = await prisma.campaign.findMany({ where: { tenantId: tenant.id } });
  const passwordHash = await bcrypt.hash("CyberAw3h" + "User!2026", 12);

  const rows = {
    assessments: [] as Prisma.AssessmentResultCreateManyInput[],
    quizzes: [] as Prisma.QuizAttemptCreateManyInput[],
    attempts: [] as Prisma.SimulationAttemptCreateManyInput[],
    events: [] as Prisma.SimulationEventCreateManyInput[],
    games: [] as Prisma.GameSessionCreateManyInput[],
    learning: [] as Prisma.LearningEventCreateManyInput[],
    risks: [] as Prisma.RiskScoreCreateManyInput[]
  };
  let users = 0;

  for (const [index, [first, last, departmentName]] of PEOPLE.entries()) {
    const key = `demo-${String(index + 1).padStart(2, "0")}`;
    const skill = between(0.35, 0.9);
    const improvement = between(0.1, 0.3);
    const joinDays = Math.floor(between(52, 72));
    const email = emailFor(first, last);

    const user = await prisma.user.upsert({
      where: { tenantId_email: { tenantId: tenant.id, email } },
      update: {},
      create: {
        tenantId: tenant.id,
        departmentId: departments.get(departmentName),
        email,
        displayName: `${first} ${last}`,
        passwordHash,
        status: UserStatus.ACTIVE,
        institutionCategory: CATEGORY_BY_DEPARTMENT[departmentName] ?? InstitutionCategory.STUDENT,
        createdAt: daysAgo(joinDays)
      }
    });
    users += 1;

    await prisma.userPreference.upsert({ where: { userId: user.id }, update: { notificationsEmail: false }, create: { userId: user.id, notificationsEmail: false } });
    await prisma.roleAssignment.upsert({
      where: { userId_role_tenantId: { userId: user.id, role: Role.LEARNER, tenantId: tenant.id } },
      update: {},
      create: { tenantId: tenant.id, userId: user.id, role: Role.LEARNER }
    });

    const base = { tenantId: tenant.id, userId: user.id };
    const topicSkill = (topic: string) => clamp(skill * 100 + between(-14, 14) + (topic === "Incident Reporting" ? -6 : 0));

    // Baseline at joining
    const breakdown = { phishing: Math.round(topicSkill("Phishing Awareness")), passwords: Math.round(topicSkill("Password Security")), data: Math.round(topicSkill("Data Handling")), reporting: Math.round(topicSkill("Incident Reporting")) };
    rows.assessments.push({ id: `${key}-assessment`, ...base, assessmentId: assessment.id, score: Math.round((breakdown.phishing + breakdown.passwords + breakdown.data + breakdown.reporting) / 4), topicBreakdown: breakdown, createdAt: daysAgo(joinDays - 1) });

    // Campaign assignment + quizzes
    const campaign = campaigns.find((c) => c.name.includes(CAMPAIGN_KEYWORD[departmentName] ?? "~"));
    let completedAt: Date | null = null;
    if (campaign) {
      const quizCount = 1 + Math.floor(rand() * 3);
      const assignment = await prisma.campaignAssignment.upsert({
        where: { campaignId_userId: { campaignId: campaign.id, userId: user.id } },
        update: {},
        create: { tenantId: tenant.id, campaignId: campaign.id, userId: user.id, assignedAt: daysAgo(joinDays - 2) }
      });
      for (let q = 0; q < quizCount; q += 1) {
        const at = daysAgo(Math.max(2, joinDays - 6 - q * 16));
        const score = Math.round(clamp((skill + improvement * ((q + 1) / quizCount)) * 100 + between(-8, 8), 25, 100));
        const passed = score >= 70;
        if (passed && !completedAt) completedAt = at;
        const weak = [...TOPICS].sort(() => rand() - 0.5).slice(0, 2);
        rows.quizzes.push({ id: `${key}-quiz-${q}`, ...base, assignmentId: assignment.id, score, passed, answers: { seeded: true }, topicBreakdown: { topic: campaign.name }, weakTopics: passed ? [] : weak, createdAt: at });
        const durationSeconds = rand() < 0.08 ? Math.round(between(8, 20)) : Math.round(between(90, 420));
        rows.learning.push(
          { id: `${key}-le-cs-${q}`, ...base, eventType: LearningEventType.CONTENT_STARTED, targetType: "CampaignAssignment", targetId: assignment.id, topic: campaign.name, riskSignal: "content_review_started", createdAt: new Date(at.getTime() - 15 * 60 * 1000) },
          { id: `${key}-le-cc-${q}`, ...base, eventType: LearningEventType.CONTENT_COMPLETED, targetType: "CampaignAssignment", targetId: assignment.id, topic: campaign.name, durationSeconds: Math.round(between(120, 540)), createdAt: new Date(at.getTime() - 5 * 60 * 1000) },
          { id: `${key}-le-qo-${q}`, ...base, eventType: LearningEventType.QUIZ_OPENED, targetType: "CampaignAssignment", targetId: assignment.id, topic: campaign.name, riskSignal: "quiz_opened", createdAt: new Date(at.getTime() - 4 * 60 * 1000) },
          { id: `${key}-le-qs-${q}`, ...base, eventType: LearningEventType.QUIZ_SUBMITTED, targetType: "CampaignAssignment", targetId: assignment.id, topic: campaign.name, durationSeconds, riskSignal: durationSeconds < 25 ? "rushed_attempt" : passed ? "quiz_passed" : "quiz_failed", createdAt: at }
        );
      }
      if (completedAt) await prisma.campaignAssignment.update({ where: { id: assignment.id }, data: { completedAt } });
    }

    // Phishing simulations: click rate falls and reporting rises as weeks pass
    const simCount = 3 + Math.floor(rand() * 3);
    let phishingRisk = 100 - breakdown.phishing;
    for (let s = 0; s < simCount; s += 1) {
      const progress = simCount === 1 ? 1 : s / (simCount - 1);
      const at = daysAgo(Math.max(1, Math.round(joinDays - 8 - s * ((joinDays - 8) / simCount))));
      const clickProb = clamp(0.5 - 0.36 * (progress * (0.5 + improvement)) - skill * 0.15, 0.04, 0.6);
      const reportProb = clamp(0.06 + 0.5 * progress * (0.4 + skill), 0.05, 0.75);
      const roll = rand();
      const action = roll < reportProb ? SimulationAction.REPORTED : roll < reportProb + clickProb ? (rand() < 0.22 ? SimulationAction.SUBMITTED_CREDENTIALS : SimulationAction.CLICKED_LINK) : SimulationAction.IGNORED;
      const riskDelta = action === SimulationAction.REPORTED ? -8 : action === SimulationAction.IGNORED ? 2 : action === SimulationAction.CLICKED_LINK ? 10 : 22;
      phishingRisk = clamp(phishingRisk + riskDelta);
      const templateId = TEMPLATES[(index + s) % TEMPLATES.length]!;
      const clicked = action === SimulationAction.CLICKED_LINK || action === SimulationAction.SUBMITTED_CREDENTIALS;
      rows.attempts.push({
        id: `${key}-sim-${s}`, ...base, templateId, status: SimulationAttemptStatus.COMPLETED, assignedAt: at,
        startedAt: at, completedAt: new Date(at.getTime() + 4 * 60 * 1000), outcome: action, riskDelta,
        clickedAt: clicked ? new Date(at.getTime() + 2 * 60 * 1000) : null,
        reportedAt: action === SimulationAction.REPORTED ? new Date(at.getTime() + 3 * 60 * 1000) : null,
        feedback: action === SimulationAction.REPORTED ? "Good response. Keep reporting suspicious messages even when uncertain." : "Review sender verification and link inspection before interacting with similar messages.",
        createdAt: at
      });
      rows.events.push({
        id: `${key}-sim-${s}-event`, ...base, attemptId: `${key}-sim-${s}`, templateId, action, topic: "Phishing Awareness", riskDelta, riskScore: phishingRisk,
        recommendation: action === SimulationAction.REPORTED ? "Good response. Keep reporting suspicious messages even when uncertain." : "Review verification, link inspection and reporting steps.",
        metadata: { seeded: true }, createdAt: new Date(at.getTime() + 4 * 60 * 1000)
      });
      rows.learning.push(
        { id: `${key}-le-so-${s}`, ...base, eventType: LearningEventType.SIMULATION_OPENED, targetType: "SimulationAttempt", targetId: `${key}-sim-${s}`, topic: "Phishing Awareness", riskSignal: "simulation_opened", createdAt: at },
        { id: `${key}-le-sa-${s}`, ...base, eventType: LearningEventType.SIMULATION_ACTION, targetType: "SimulationAttempt", targetId: `${key}-sim-${s}`, topic: "Phishing Awareness", riskSignal: action.toLowerCase(), createdAt: new Date(at.getTime() + 4 * 60 * 1000) }
      );
    }

    // Game sessions
    let xp = 0;
    const gameCount = 1 + Math.floor(rand() * 4);
    for (let g = 0; g < gameCount; g += 1) {
      const [stageId, topic] = STAGES[(index + g) % STAGES.length]!;
      const at = daysAgo(Math.max(1, Math.round(between(2, joinDays - 10))));
      const passProb = clamp(0.4 + skill * 0.4 + improvement * 0.3, 0.2, 0.95);
      const outcome = rand() < passProb ? GameOutcome.PASSED : rand() < 0.3 ? GameOutcome.ABANDONED : GameOutcome.FAILED;
      const mistakes = outcome === GameOutcome.PASSED ? Math.floor(rand() * 2) : 1 + Math.floor(rand() * 3);
      const stars = outcome === GameOutcome.PASSED ? 3 - Math.min(2, mistakes) : 0;
      const xpEarned = outcome === GameOutcome.PASSED ? 60 + stars * 30 : 0;
      xp += xpEarned;
      const summary = buildGameLearningSummary({ stageTopic: topic, outcome, stars, mistakes, telemetryEvents: telemetryFor(topic, outcome, mistakes) });
      rows.games.push({
        id: `${key}-game-${g}`, ...base, stageId, topic, outcome, score: 200 + Math.round(between(0, 700)), stars, xpEarned,
        chipsConsumed: outcome === GameOutcome.PASSED ? 0 : 1, mistakes: { items: Array.from({ length: mistakes }, (_, m) => ({ code: `mistake-${m + 1}` })) },
        telemetryEvents: summary as unknown as Prisma.InputJsonValue, riskSignals: { items: summary.riskSignals } as unknown as Prisma.InputJsonValue,
        startedAt: at, completedAt: new Date(at.getTime() + 3 * 60 * 1000), createdAt: at
      });
      rows.learning.push(
        { id: `${key}-le-gs-${g}`, ...base, eventType: LearningEventType.GAME_STARTED, targetType: "GameStage", targetId: stageId, topic, createdAt: at },
        { id: `${key}-le-gc-${g}`, ...base, eventType: LearningEventType.GAME_COMPLETED, targetType: "GameStage", targetId: stageId, topic, durationSeconds: Math.round(between(60, 240)), riskSignal: outcome === GameOutcome.PASSED ? "mission_cleared" : "mission_failed", createdAt: new Date(at.getTime() + 3 * 60 * 1000) }
      );
    }
    if (rand() < 0.5) rows.learning.push({ id: `${key}-le-ab`, ...base, eventType: LearningEventType.AUDIO_BRIEFING_PLAYED, targetType: "Briefing", topic: "Phishing Awareness", createdAt: daysAgo(Math.round(between(3, 30))) });
    await prisma.user.update({ where: { id: user.id }, data: { xp } });

    // Current risk per topic (higher = riskier), reflecting improvement over time
    for (const topic of TOPICS) {
      const start = 100 - topicSkill(topic);
      const current = topic === "Phishing Awareness" ? phishingRisk : clamp(start - improvement * 55 + between(-6, 6));
      rows.risks.push({ tenantId: tenant.id, userId: user.id, topic, score: Math.round(current), reason: "Demo activity derived from baseline, quizzes, simulations and game evidence." });
    }
  }

  const ids = (await prisma.user.findMany({ where: { tenantId: tenant.id, email: { endsWith: `@${DOMAIN}` } }, select: { id: true } })).map((u) => u.id);
  await prisma.riskScore.deleteMany({ where: { userId: { in: ids } } });

  const opts = { skipDuplicates: true } as const;
  await prisma.assessmentResult.createMany({ data: rows.assessments, ...opts });
  await prisma.quizAttempt.createMany({ data: rows.quizzes, ...opts });
  await prisma.simulationAttempt.createMany({ data: rows.attempts, ...opts });
  await prisma.simulationEvent.createMany({ data: rows.events, ...opts });
  await prisma.gameSession.createMany({ data: rows.games, ...opts });
  await prisma.learningEvent.createMany({ data: rows.learning, ...opts });
  await prisma.riskScore.createMany({ data: rows.risks });

  console.log(`Demo activity ready for "${TENANT_SLUG}": ${users} learners, ${rows.quizzes.length} quizzes, ${rows.attempts.length} simulations, ${rows.games.length} game sessions, ${rows.learning.length} learning events.`);
  console.log(`Demo learner logins: <first>.<last>@${DOMAIN} / CyberAw3hUser!2026 (workspace ${TENANT_SLUG}), e.g. ${emailFor("Sipho", "Dlamini")}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
