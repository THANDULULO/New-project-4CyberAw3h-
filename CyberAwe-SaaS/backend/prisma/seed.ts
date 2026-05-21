import bcrypt from "bcryptjs";
import {
  AuthProvider,
  ContentStatus,
  ContentType,
  GameOutcome,
  InstitutionCategory,
  Prisma,
  PrismaClient,
  Role,
  SimulationAction,
  SimulationAttemptStatus,
  UserStatus
} from "@prisma/client";
import {
  buildGameLearningSummary,
  getGameTelemetryEventImpact,
  type GameTelemetryEvent
} from "../src/modules/game/gameLearningContract.js";

const prisma = new PrismaClient();
const includeLegacyDemoEvidence = process.env.SEED_LEGACY_DEMO_EVIDENCE === "true";

async function main() {
  const platformTenant = await prisma.tenant.upsert({
    where: { slug: "cyberaw3h" },
    update: {
      name: "CyberAw3h",
      domain: "cyberaw3h.com",
      isPilot: false
    },
    create: {
      name: "CyberAw3h",
      slug: "cyberaw3h",
      domain: "cyberaw3h.com",
      isPilot: false,
      branding: {
        create: {
          productName: "CyberAw3h",
          logoUrl: "/cyberaw3h-mark.svg",
          primaryColor: "#105c6e",
          accentColor: "#f0b429"
        }
      }
    }
  });

  await prisma.tenantBranding.upsert({
    where: { tenantId: platformTenant.id },
    update: {
      productName: "CyberAw3h",
      logoUrl: "/cyberaw3h-mark.svg",
      primaryColor: "#105c6e",
      accentColor: "#f0b429"
    },
    create: {
      tenantId: platformTenant.id,
      productName: "CyberAw3h",
      logoUrl: "/cyberaw3h-mark.svg",
      primaryColor: "#105c6e",
      accentColor: "#f0b429"
    }
  });

  const tenant = await prisma.tenant.upsert({
    where: { slug: "ump" },
    update: {
      name: "University of Mpumalanga",
      domain: "ump.ac.za",
      isPilot: true
    },
    create: {
      name: "University of Mpumalanga",
      slug: "ump",
      domain: "ump.ac.za",
      isPilot: true,
      branding: {
        create: {
          productName: "CyberAw3h",
          logoUrl: "/institutions/ump-logo.png",
          primaryColor: "#105c6e",
          accentColor: "#f0b429"
        }
      }
    }
  });

  await prisma.tenantBranding.upsert({
    where: { tenantId: tenant.id },
    update: {
      productName: "CyberAw3h",
      logoUrl: "/institutions/ump-logo.png",
      primaryColor: "#105c6e",
      accentColor: "#f0b429"
    },
    create: {
      tenantId: tenant.id,
      productName: "CyberAw3h",
      logoUrl: "/institutions/ump-logo.png",
      primaryColor: "#105c6e",
      accentColor: "#f0b429"
    }
  });

  const adminPasswordHash = await bcrypt.hash("CyberAw3hAdmin!2026", 12);

  const admin = await prisma.user.upsert({
    where: {
      tenantId_email: {
        tenantId: tenant.id,
        email: "admin@ump.ac.za"
      }
    },
    update: {
      passwordHash: adminPasswordHash,
      status: UserStatus.ACTIVE,
      institutionCategory: InstitutionCategory.MANAGEMENT,
      displayName: "Security Programme Manager"
    },
    create: {
      tenantId: tenant.id,
      email: "admin@ump.ac.za",
      displayName: "Security Programme Manager",
      passwordHash: adminPasswordHash,
      status: UserStatus.ACTIVE,
      institutionCategory: InstitutionCategory.MANAGEMENT
    }
  });

  await prisma.roleAssignment.upsert({
    where: {
      userId_role_tenantId: {
        userId: admin.id,
        role: Role.TENANT_ADMIN,
        tenantId: tenant.id
      }
    },
    update: {},
    create: {
      tenantId: tenant.id,
      userId: admin.id,
      role: Role.TENANT_ADMIN
    }
  });

  const ownerPasswordHash = await bcrypt.hash("CyberAw3hOwner!2026", 12);

  const platformOwner = await prisma.user.upsert({
    where: {
      tenantId_email: {
        tenantId: platformTenant.id,
        email: "owner@cyberaw3h.com"
      }
    },
    update: {
      passwordHash: ownerPasswordHash,
      status: UserStatus.ACTIVE,
      institutionCategory: InstitutionCategory.EXECUTIVE,
      displayName: "CyberAw3h Operations Owner"
    },
    create: {
      tenantId: platformTenant.id,
      email: "owner@cyberaw3h.com",
      displayName: "CyberAw3h Operations Owner",
      passwordHash: ownerPasswordHash,
      status: UserStatus.ACTIVE,
      institutionCategory: InstitutionCategory.EXECUTIVE
    }
  });

  await prisma.roleAssignment.upsert({
    where: {
      userId_role_tenantId: {
        userId: platformOwner.id,
        role: Role.PLATFORM_OWNER,
        tenantId: platformTenant.id
      }
    },
    update: {},
    create: {
      tenantId: platformTenant.id,
      userId: platformOwner.id,
      role: Role.PLATFORM_OWNER
    }
  });

  const learnerPasswordHash = await bcrypt.hash("CyberAw3hStudent!2026", 12);

  const learner = await prisma.user.upsert({
    where: {
      tenantId_email: {
        tenantId: tenant.id,
        email: "student@ump.ac.za"
      }
    },
    update: {
      passwordHash: learnerPasswordHash,
      status: UserStatus.ACTIVE,
      institutionCategory: InstitutionCategory.STUDENT,
      displayName: "Thandululo Tshivhase"
    },
    create: {
      tenantId: tenant.id,
      email: "student@ump.ac.za",
      displayName: "Thandululo Tshivhase",
      passwordHash: learnerPasswordHash,
      status: UserStatus.ACTIVE,
      institutionCategory: InstitutionCategory.STUDENT
    }
  });

  await prisma.roleAssignment.upsert({
    where: {
      userId_role_tenantId: {
        userId: learner.id,
        role: Role.LEARNER,
        tenantId: tenant.id
      }
    },
    update: {},
    create: {
      tenantId: tenant.id,
      userId: learner.id,
      role: Role.LEARNER
    }
  });

  await prisma.user.updateMany({
    where: {
      tenantId: tenant.id,
      email: {
        in: ["admin@ump.example.edu", "student@ump.example.edu", "owner@cyberaw3h.example"]
      }
    },
    data: { status: UserStatus.DEACTIVATED }
  });

  await prisma.roleAssignment.deleteMany({
    where: {
      tenantId: tenant.id,
      role: Role.PLATFORM_OWNER,
      user: {
        email: "owner@cyberaw3h.example"
      }
    }
  });

  const departmentNames = ["ICT", "Finance", "Human Resources", "Student Support"];
  const departmentsByName = new Map<string, { id: string; name: string }>();

  for (const name of departmentNames) {
    const department = await prisma.department.upsert({
      where: {
        tenantId_name: {
          tenantId: tenant.id,
          name
        }
      },
      update: {},
      create: {
        tenantId: tenant.id,
        name
      }
    });
    departmentsByName.set(name, department);
  }

  const cleanPilotTenant = await seedCleanPilotTenant({
    resetActivity: process.env.RESET_AUREON_PILOT === "true"
  });

  await prisma.assessment.updateMany({
    where: { title: "CyberAw3h Baseline Cybersecurity Assessment" },
    data: { title: "CyberAw3h Baseline Cybersecurity Assessment" }
  });

  let baselineAssessment = await prisma.assessment.findFirst({
    where: { title: "CyberAw3h Baseline Cybersecurity Assessment" }
  });

  if (!baselineAssessment) {
    baselineAssessment = await prisma.assessment.create({
      data: {
        title: "CyberAw3h Baseline Cybersecurity Assessment",
        purpose: "Measure initial cybersecurity awareness and generate adaptive risk signals."
      }
    });
  }

  const platformModules = [
    {
      title: "OWASP Web Risk Awareness Brief",
      topic: "Web Application Security",
      summary:
        "Introduces common web application risk patterns and safe reporting behavior for employees who use online systems.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 12,
      targetCategories: [InstitutionCategory.IT_STAFF, InstitutionCategory.LECTURER],
      riskTags: [
        "owasp",
        "web security",
        "awareness-level:foundational",
        "visual:web-risk-map",
        "source:OWASP",
        "sourceUrl:https://owasp.org/www-project-top-ten/"
      ]
    },
    {
      title: "NIST Phishing Recognition Essentials",
      topic: "Phishing Awareness",
      summary:
        "Covers suspicious email patterns, link checking, attachment caution, and reporting behavior for high-volume workplace inboxes.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 10,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.MANAGEMENT
      ],
      riskTags: [
        "phishing",
        "reporting",
        "awareness-level:foundational",
        "visual:phishing-inbox",
        "source:NIST",
        "sourceUrl:https://www.nist.gov/itl/smallbusinesscyber/guidance-topic/phishing"
      ]
    },
    {
      title: "NIST Password and MFA Hygiene",
      topic: "Password Security",
      summary:
        "Explains passphrases, password reuse risk, multi-factor authentication, and account recovery safety in plain workplace language.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 9,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.IT_STAFF
      ],
      riskTags: [
        "passwords",
        "mfa",
        "identity",
        "awareness-level:foundational",
        "visual:mfa-shield",
        "source:NIST",
        "sourceUrl:https://www.nist.gov/itl/smallbusinesscyber/cybersecurity-basics"
      ]
    },
    {
      title: "FTC Data Handling for Everyday Work",
      topic: "Data Handling",
      summary:
        "Shows how employees can protect sensitive customer, student, staff, and business information during daily work.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 11,
      targetCategories: [
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.MANAGEMENT,
        InstitutionCategory.EXECUTIVE,
        InstitutionCategory.EXTERNAL_AUDITOR
      ],
      riskTags: [
        "data handling",
        "privacy",
        "sensitive information",
        "awareness-level:foundational",
        "visual:data-vault",
        "source:FTC",
        "sourceUrl:https://www.ftc.gov/business-guidance/small-businesses/cybersecurity"
      ]
    },
    {
      title: "Microsoft Recognize and Avoid Phishing",
      topic: "Credential Theft",
      summary:
        "Teaches practical checks for sender identity, unexpected links, account warnings, and credential prompts.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 8,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.IT_STAFF,
        InstitutionCategory.MANAGEMENT
      ],
      riskTags: [
        "phishing",
        "credentials",
        "sender verification",
        "awareness-level:foundational",
        "visual:credential-check",
        "source:Microsoft",
        "sourceUrl:https://support.microsoft.com/en-us/security/protect-yourself-from-phishing"
      ]
    }
  ];

  for (const module of platformModules) {
    const existing = await prisma.contentModule.findFirst({
      where: {
        isPlatform: true,
        title: module.title
      }
    });

    if (existing) {
      await prisma.contentModule.update({
        where: { id: existing.id },
        data: {
          ...module,
          status: ContentStatus.PUBLISHED,
          isPlatform: true
        }
      });
    } else {
      await prisma.contentModule.create({
        data: {
          ...module,
          status: ContentStatus.PUBLISHED,
          isPlatform: true,
          createdById: platformOwner.id
        }
      });
    }
  }

  const simulationTemplates = [
    {
      id: "invoice-lure",
      title: "Suspicious invoice email",
      topic: "Phishing Awareness",
      difficulty: "FOUNDATIONAL",
      scenario:
        "A user receives an invoice email that appears to come from a trusted supplier but includes urgency, an unfamiliar sender domain, and a payment link.",
      reason: "Finance-themed lures are common and easy to miss under deadline pressure.",
      riskTags: ["phishing", "invoice", "urgency", "link inspection"]
    },
    {
      id: "fake-login",
      title: "Fake login page check",
      topic: "Credential Theft",
      difficulty: "INTERMEDIATE",
      scenario:
        "A user is sent to a login page that imitates an institutional portal and asks for password and MFA details after a suspicious email link.",
      reason: "Credential harvesting is one of the highest-impact awareness scenarios.",
      riskTags: ["credentials", "mfa", "lookalike domain", "identity"]
    },
    {
      id: "file-share",
      title: "Unexpected shared document",
      topic: "Data Handling",
      difficulty: "FOUNDATIONAL",
      scenario:
        "A user receives a shared-document notification for a file they were not expecting and must decide how to verify it safely.",
      reason: "Shared-document lures test link inspection and approved storage behavior.",
      riskTags: ["data", "file sharing", "cloud storage", "reporting"]
    }
  ];

  for (const template of simulationTemplates) {
    await prisma.simulationTemplate.upsert({
      where: { id: template.id },
      update: {
        title: template.title,
        topic: template.topic,
        difficulty: template.difficulty,
        scenario: template.scenario,
        reason: template.reason,
        riskTags: template.riskTags,
        status: ContentStatus.PUBLISHED,
        isPlatform: true
      },
      create: {
        ...template,
        status: ContentStatus.PUBLISHED,
        isPlatform: true,
        createdById: platformOwner.id
      }
    });
  }

  const gameStages = [
    {
      id: "password-fortress-001",
      title: "First Line of Defense",
      world: "Cyber Nexus",
      topic: "Password Security",
      levelNumber: 1,
      difficulty: "FOUNDATIONAL",
      maxMoves: 24,
      chipCostOnFail: 1,
      xpReward: 80,
      objectives: [
        { type: "MISSION_CONFIG", mode: "MATCH3", rows: 7, cols: 7 },
        { type: "COLLECT_TILE", tile: "LOCK", count: 10 },
        { type: "COLLECT_TILE", tile: "MFA", count: 8 }
      ]
    },
    {
      id: "password-fortress-002",
      title: "Multi-Factor Mastery",
      world: "Cyber Nexus",
      topic: "MFA",
      levelNumber: 2,
      difficulty: "EASY",
      maxMoves: 20,
      chipCostOnFail: 1,
      xpReward: 110,
      objectives: [
        { type: "MISSION_CONFIG", mode: "MATCH3", rows: 7, cols: 7 },
        { type: "COLLECT_TILE", tile: "MFA", count: 14 },
        { type: "COLLECT_TILE", tile: "KEY", count: 8 }
      ]
    },
    {
      id: "phishing-bay-001",
      title: "Inbox Triage Drill",
      world: "Cyber Nexus",
      topic: "Phishing Awareness",
      levelNumber: 3,
      difficulty: "EASY",
      maxMoves: 8,
      chipCostOnFail: 1,
      xpReward: 130,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 5, timeLimitSec: 90 },
        { type: "REPORT_TILE", tile: "SUSPICIOUS_EMAIL", count: 8 },
        { type: "PROTECT", tile: "INBOX", minRemaining: 3 }
      ]
    },
    {
      id: "phishing-bay-002",
      title: "Lookalike Domain Chase",
      world: "Cyber Nexus",
      topic: "Phishing Awareness",
      levelNumber: 4,
      difficulty: "MEDIUM",
      maxMoves: 9,
      chipCostOnFail: 1,
      xpReward: 155,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 7, timeLimitSec: 78 },
        { type: "REPORT_TILE", tile: "SUSPICIOUS_EMAIL", count: 9 }
      ]
    },
    {
      id: "malware-mines-001",
      title: "Containment Protocol",
      world: "Cyber Nexus",
      topic: "Malware Awareness",
      levelNumber: 5,
      difficulty: "MEDIUM",
      maxMoves: 19,
      chipCostOnFail: 1,
      xpReward: 200,
      objectives: [
        { type: "MISSION_CONFIG", mode: "MATCH3", rows: 7, cols: 7 },
        { type: "CLEAR_THREAT", tile: "MALWARE", count: 14 },
        { type: "COLLECT_TILE", tile: "SHIELD", count: 6 }
      ]
    },
    {
      id: "data-breach-zone-001",
      title: "Encrypt or Lose It",
      world: "Cyber Nexus",
      topic: "Data Protection",
      levelNumber: 6,
      difficulty: "HARD",
      maxMoves: 16,
      chipCostOnFail: 1,
      xpReward: 280,
      objectives: [
        { type: "MISSION_CONFIG", mode: "MATCH3", rows: 8, cols: 8 },
        { type: "ENCRYPT", tile: "DATA_FILE", count: 10 },
        { type: "CONTAIN", tile: "BREACH", withinSec: 90 }
      ]
    },
    {
      id: "firewall-forge-001",
      title: "Firewall Rule Stack",
      world: "Cyber Nexus",
      topic: "Network Security",
      levelNumber: 7,
      difficulty: "HARD",
      maxMoves: 4,
      chipCostOnFail: 1,
      xpReward: 310,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 4, timeLimitSec: 75 },
        { type: "ORDER_PROTOCOL", tile: "SHIELD", count: 4 }
      ]
    },
    {
      id: "social-engineering-001",
      title: "Authority Pressure Test",
      world: "Cyber Nexus",
      topic: "Social Engineering",
      levelNumber: 8,
      difficulty: "HARD",
      maxMoves: 10,
      chipCostOnFail: 1,
      xpReward: 340,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 8, timeLimitSec: 70 },
        { type: "REPORT_TILE", tile: "SUSPICIOUS_EMAIL", count: 10 }
      ]
    },
    {
      id: "cloud-vault-001",
      title: "Cloud Vault Lockdown",
      world: "Cyber Nexus",
      topic: "Data Protection",
      levelNumber: 9,
      difficulty: "ADVANCED",
      maxMoves: 15,
      chipCostOnFail: 1,
      xpReward: 380,
      objectives: [
        { type: "MISSION_CONFIG", mode: "MATCH3", rows: 8, cols: 8 },
        { type: "COLLECT_TILE", tile: "DATA_FILE", count: 18 },
        { type: "COLLECT_TILE", tile: "KEY", count: 12 }
      ]
    },
    {
      id: "zero-trust-gate-001",
      title: "Zero Trust Gate",
      world: "Cyber Nexus",
      topic: "Zero Trust",
      levelNumber: 10,
      difficulty: "ADVANCED",
      maxMoves: 4,
      chipCostOnFail: 1,
      xpReward: 440,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 4, timeLimitSec: 65 },
        { type: "ORDER_PROTOCOL", tile: "MFA", count: 4 },
        { type: "MILESTONE_REWARD", reward: "POWER_MOVES_UNLOCKED" }
      ]
    },
    {
      id: "incident-command-001",
      title: "Incident Command Chain",
      world: "Cyber Nexus",
      topic: "Incident Response",
      levelNumber: 11,
      difficulty: "CRITICAL",
      maxMoves: 4,
      chipCostOnFail: 1,
      xpReward: 500,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 4, timeLimitSec: 55 },
        { type: "ORDER_PROTOCOL", tile: "WARN", count: 4 }
      ]
    },
    {
      id: "breach-storm-001",
      title: "Breach Storm",
      world: "Cyber Nexus",
      topic: "Incident Response",
      levelNumber: 12,
      difficulty: "CRITICAL",
      maxMoves: 13,
      chipCostOnFail: 1,
      xpReward: 620,
      objectives: [
        { type: "MISSION_CONFIG", mode: "MATCH3", rows: 8, cols: 8 },
        { type: "CLEAR_THREAT", tile: "MALWARE", count: 18 },
        { type: "COLLECT_TILE", tile: "SHIELD", count: 14 },
        { type: "COLLECT_TILE", tile: "KEY", count: 10 }
      ]
    }
  ];

  for (const stage of gameStages) {
    await prisma.gameStage.upsert({
      where: { id: stage.id },
      update: {
        title: stage.title,
        world: stage.world,
        topic: stage.topic,
        levelNumber: stage.levelNumber,
        difficulty: stage.difficulty,
        objectives: stage.objectives,
        maxMoves: stage.maxMoves,
        chipCostOnFail: stage.chipCostOnFail,
        xpReward: stage.xpReward,
        isPlatform: true
      },
      create: {
        ...stage,
        isPlatform: true
      }
    });
  }

  if (includeLegacyDemoEvidence) {
  const existingAdaptiveModule = await prisma.contentModule.findFirst({
    where: {
      tenantId: tenant.id,
      title: "Adaptive Phishing Response Lab"
    }
  });
  const adaptiveModule = existingAdaptiveModule
    ? await prisma.contentModule.update({
        where: { id: existingAdaptiveModule.id },
        data: {
          topic: "Phishing Awareness",
          summary:
            "Workspace-owned module used to validate adaptive training, quiz, simulation, and risk-engine behavior.",
          contentType: ContentType.MODULE,
          difficulty: "FOUNDATIONAL",
          estimatedMinutes: 12,
          targetCategories: [InstitutionCategory.STUDENT, InstitutionCategory.ADMIN_STAFF],
          riskTags: ["phishing", "reporting", "credentials", "adaptive-test"],
          status: ContentStatus.PUBLISHED,
          isPlatform: false
        }
      })
    : await prisma.contentModule.create({
        data: {
          tenantId: tenant.id,
          title: "Adaptive Phishing Response Lab",
          topic: "Phishing Awareness",
          summary:
            "Workspace-owned module used to validate adaptive training, quiz, simulation, and risk-engine behavior.",
          contentType: ContentType.MODULE,
          difficulty: "FOUNDATIONAL",
          estimatedMinutes: 12,
          targetCategories: [InstitutionCategory.STUDENT, InstitutionCategory.ADMIN_STAFF],
          riskTags: ["phishing", "reporting", "credentials", "adaptive-test"],
          status: ContentStatus.PUBLISHED,
          isPlatform: false,
          createdById: admin.id
        }
      });

  const existingAdaptiveCampaign = await prisma.campaign.findFirst({
    where: {
      tenantId: tenant.id,
      name: "Adaptive Readiness Validation"
    }
  });
  const adaptiveCampaign = existingAdaptiveCampaign
    ? await prisma.campaign.update({
        where: { id: existingAdaptiveCampaign.id },
        data: {
          contentModuleId: adaptiveModule.id,
          description:
            "Controlled validation campaign for adaptive-risk personas and enterprise readiness testing.",
          status: "ACTIVE",
          startDate: new Date("2026-05-18T08:00:00.000Z"),
          dueDate: new Date("2026-05-25T16:00:00.000Z")
        }
      })
    : await prisma.campaign.create({
        data: {
          tenantId: tenant.id,
          contentModuleId: adaptiveModule.id,
          name: "Adaptive Readiness Validation",
          description:
            "Controlled validation campaign for adaptive-risk personas and enterprise readiness testing.",
          status: "ACTIVE",
          startDate: new Date("2026-05-18T08:00:00.000Z"),
          dueDate: new Date("2026-05-25T16:00:00.000Z")
        }
      });

  const personaPasswordHash = await bcrypt.hash("CyberAw3hUser!2026", 12);
  const adaptivePersonas = [
    {
      key: "high-phishing",
      email: "amina.nkosi@ump.ac.za",
      displayName: "Amina Nkosi",
      department: "Finance",
      category: InstitutionCategory.ADMIN_STAFF,
      xp: 40,
      cyberChips: 3,
      assessment: {
        score: 48,
        topicBreakdown: { phishing: 24, passwords: 64, data: 58, reporting: 35 }
      },
      quiz: {
        score: 42,
        passed: false,
        weakTopics: ["Phishing Awareness", "Credential Theft"],
        topicBreakdown: { topic: "Phishing Awareness" }
      },
      risk: {
        topic: "Phishing Awareness",
        score: 84,
        reason: "Adaptive persona: high phishing risk"
      },
      simulation: {
        templateId: "fake-login",
        action: SimulationAction.SUBMITTED_CREDENTIALS,
        riskDelta: 24,
        riskScore: 84,
        recommendation:
          "Credential submission is a critical signal. Review verification, MFA prompts, and reporting steps immediately."
      },
      game: {
        stageId: "phishing-bay-001",
        topic: "Phishing Awareness",
        outcome: GameOutcome.FAILED,
        score: 280,
        stars: 0,
        xpEarned: 0,
        chipsConsumed: 1,
        mistakes: { items: [{ code: "clicked-lookalike-link" }, { code: "trusted-urgency" }] }
      }
    },
    {
      key: "credential-risk",
      email: "kabelo.mokoena@ump.ac.za",
      displayName: "Kabelo Mokoena",
      department: "ICT",
      category: InstitutionCategory.IT_STAFF,
      xp: 120,
      cyberChips: 4,
      assessment: {
        score: 62,
        topicBreakdown: { phishing: 58, passwords: 38, data: 76, reporting: 70 }
      },
      quiz: {
        score: 55,
        passed: false,
        weakTopics: ["Credential Theft", "Password Security"],
        topicBreakdown: { topic: "Credential Theft" }
      },
      risk: {
        topic: "Credential Theft",
        score: 72,
        reason: "Adaptive persona: credential reuse risk"
      },
      simulation: {
        templateId: "fake-login",
        action: SimulationAction.CLICKED_LINK,
        riskDelta: 12,
        riskScore: 72,
        recommendation: "Review sender verification and link inspection before interacting with future messages."
      },
      game: {
        stageId: "password-fortress-002",
        topic: "MFA",
        outcome: GameOutcome.ABANDONED,
        score: 620,
        stars: 1,
        xpEarned: 30,
        chipsConsumed: 1,
        mistakes: { items: [{ code: "weak-mfa-choice" }] }
      }
    },
    {
      key: "strong-reporter",
      email: "lerato.dlamini@ump.ac.za",
      displayName: "Lerato Dlamini",
      department: "Human Resources",
      category: InstitutionCategory.ADMIN_STAFF,
      xp: 260,
      cyberChips: 5,
      assessment: {
        score: 88,
        topicBreakdown: { phishing: 90, passwords: 84, data: 82, reporting: 96 }
      },
      quiz: {
        score: 94,
        passed: true,
        weakTopics: [],
        topicBreakdown: { topic: "Phishing Awareness" }
      },
      risk: {
        topic: "Phishing Awareness",
        score: 12,
        reason: "Adaptive persona: strong reporter"
      },
      simulation: {
        templateId: "invoice-lure",
        action: SimulationAction.REPORTED,
        riskDelta: -10,
        riskScore: 12,
        recommendation: "Good response. Keep reporting suspicious messages even when uncertain."
      },
      game: {
        stageId: "phishing-bay-001",
        topic: "Phishing Awareness",
        outcome: GameOutcome.PASSED,
        score: 1800,
        stars: 3,
        xpEarned: 130,
        chipsConsumed: 0,
        mistakes: { items: [] }
      }
    },
    {
      key: "inactive-learner",
      email: "sipho.maseko@ump.ac.za",
      displayName: "Sipho Maseko",
      department: "Student Support",
      category: InstitutionCategory.STUDENT,
      xp: 0,
      cyberChips: 5,
      assessment: {
        score: 58,
        topicBreakdown: { phishing: 55, passwords: 60, data: 52, reporting: 44 }
      },
      quiz: null,
      risk: {
        topic: "Incident Reporting",
        score: 56,
        reason: "Adaptive persona: inactive training follow-up"
      },
      simulation: {
        templateId: "file-share",
        action: SimulationAction.IGNORED,
        riskDelta: 4,
        riskScore: 56,
        recommendation:
          "Ignoring suspicious messages leaves risk unresolved. Report uncertain messages so the security team can respond."
      },
      game: null
    }
  ];

  for (const persona of adaptivePersonas) {
    const department = departmentsByName.get(persona.department);
    const user = await prisma.user.upsert({
      where: {
        tenantId_email: {
          tenantId: tenant.id,
          email: persona.email
        }
      },
      update: {
        displayName: persona.displayName,
        passwordHash: personaPasswordHash,
        status: UserStatus.ACTIVE,
        institutionCategory: persona.category,
        departmentId: department?.id,
        xp: persona.xp,
        cyberChips: persona.cyberChips
      },
      create: {
        tenantId: tenant.id,
        departmentId: department?.id,
        email: persona.email,
        displayName: persona.displayName,
        passwordHash: personaPasswordHash,
        status: UserStatus.ACTIVE,
        institutionCategory: persona.category,
        xp: persona.xp,
        cyberChips: persona.cyberChips
      }
    });

    await prisma.roleAssignment.upsert({
      where: {
        userId_role_tenantId: {
          userId: user.id,
          role: Role.LEARNER,
          tenantId: tenant.id
        }
      },
      update: {},
      create: {
        tenantId: tenant.id,
        userId: user.id,
        role: Role.LEARNER
      }
    });

    const assignment = await prisma.campaignAssignment.upsert({
      where: {
        campaignId_userId: {
          campaignId: adaptiveCampaign.id,
          userId: user.id
        }
      },
      update: {
        completedAt: persona.quiz?.passed ? new Date("2026-05-18T13:00:00.000Z") : null
      },
      create: {
        tenantId: tenant.id,
        campaignId: adaptiveCampaign.id,
        userId: user.id,
        assignedAt: new Date("2026-05-18T08:30:00.000Z"),
        completedAt: persona.quiz?.passed ? new Date("2026-05-18T13:00:00.000Z") : null
      }
    });

    await prisma.assessmentResult.upsert({
      where: { id: `seed-${persona.key}-assessment` },
      update: {
        tenantId: tenant.id,
        userId: user.id,
        assessmentId: baselineAssessment.id,
        score: persona.assessment.score,
        topicBreakdown: persona.assessment.topicBreakdown
      },
      create: {
        id: `seed-${persona.key}-assessment`,
        tenantId: tenant.id,
        userId: user.id,
        assessmentId: baselineAssessment.id,
        score: persona.assessment.score,
        topicBreakdown: persona.assessment.topicBreakdown,
        createdAt: new Date("2026-05-18T09:00:00.000Z")
      }
    });

    if (persona.quiz) {
      await prisma.quizAttempt.upsert({
        where: { id: `seed-${persona.key}-quiz` },
        update: {
          tenantId: tenant.id,
          userId: user.id,
          assignmentId: assignment.id,
          score: persona.quiz.score,
          passed: persona.quiz.passed,
          answers: { seeded: true, persona: persona.key },
          topicBreakdown: persona.quiz.topicBreakdown,
          weakTopics: persona.quiz.weakTopics
        },
        create: {
          id: `seed-${persona.key}-quiz`,
          tenantId: tenant.id,
          userId: user.id,
          assignmentId: assignment.id,
          score: persona.quiz.score,
          passed: persona.quiz.passed,
          answers: { seeded: true, persona: persona.key },
          topicBreakdown: persona.quiz.topicBreakdown,
          weakTopics: persona.quiz.weakTopics,
          createdAt: new Date("2026-05-18T10:00:00.000Z")
        }
      });
    }

    await prisma.riskScore.upsert({
      where: {
        tenantId_userId_topic: {
          tenantId: tenant.id,
          userId: user.id,
          topic: persona.risk.topic
        }
      },
      update: {
        score: persona.risk.score,
        reason: persona.risk.reason
      },
      create: {
        tenantId: tenant.id,
        userId: user.id,
        topic: persona.risk.topic,
        score: persona.risk.score,
        reason: persona.risk.reason
      }
    });

    const simulationAttempt = await prisma.simulationAttempt.upsert({
      where: { id: `seed-${persona.key}-simulation-attempt` },
      update: {
        tenantId: tenant.id,
        userId: user.id,
        templateId: persona.simulation.templateId,
        status: SimulationAttemptStatus.COMPLETED,
        startedAt: new Date("2026-05-18T11:00:00.000Z"),
        completedAt: new Date("2026-05-18T11:04:00.000Z"),
        outcome: persona.simulation.action,
        riskDelta: persona.simulation.riskDelta,
        feedback: persona.simulation.recommendation
      },
      create: {
        id: `seed-${persona.key}-simulation-attempt`,
        tenantId: tenant.id,
        userId: user.id,
        templateId: persona.simulation.templateId,
        status: SimulationAttemptStatus.COMPLETED,
        assignedAt: new Date("2026-05-18T10:45:00.000Z"),
        startedAt: new Date("2026-05-18T11:00:00.000Z"),
        completedAt: new Date("2026-05-18T11:04:00.000Z"),
        outcome: persona.simulation.action,
        riskDelta: persona.simulation.riskDelta,
        feedback: persona.simulation.recommendation
      }
    });

    await prisma.simulationEvent.upsert({
      where: { id: `seed-${persona.key}-simulation-event` },
      update: {
        tenantId: tenant.id,
        userId: user.id,
        attemptId: simulationAttempt.id,
        templateId: persona.simulation.templateId,
        action: persona.simulation.action,
        topic: persona.risk.topic,
        riskDelta: persona.simulation.riskDelta,
        riskScore: persona.simulation.riskScore,
        recommendation: persona.simulation.recommendation,
        metadata: { seeded: true, persona: persona.key }
      },
      create: {
        id: `seed-${persona.key}-simulation-event`,
        tenantId: tenant.id,
        userId: user.id,
        attemptId: simulationAttempt.id,
        templateId: persona.simulation.templateId,
        action: persona.simulation.action,
        topic: persona.risk.topic,
        riskDelta: persona.simulation.riskDelta,
        riskScore: persona.simulation.riskScore,
        recommendation: persona.simulation.recommendation,
        metadata: { seeded: true, persona: persona.key },
        createdAt: new Date("2026-05-18T11:04:00.000Z")
      }
    });

    if (persona.game) {
      const sessionId = `seed-${persona.key}-game-session`;
      const seedTelemetryEvents = buildSeedGameTelemetryEvents({
        topic: persona.game.topic,
        outcome: persona.game.outcome,
        mistakes: countSeedMistakes(persona.game.mistakes)
      });
      const learningSummary = buildGameLearningSummary({
        stageTopic: persona.game.topic,
        outcome: persona.game.outcome,
        stars: persona.game.stars,
        mistakes: countSeedMistakes(persona.game.mistakes),
        telemetryEvents: seedTelemetryEvents
      });

      await prisma.gameSession.upsert({
        where: { id: sessionId },
        update: {
          tenantId: tenant.id,
          userId: user.id,
          stageId: persona.game.stageId,
          topic: persona.game.topic,
          outcome: persona.game.outcome,
          score: persona.game.score,
          stars: persona.game.stars,
          xpEarned: persona.game.xpEarned,
          chipsConsumed: persona.game.chipsConsumed,
          mistakes: persona.game.mistakes,
          telemetryEvents: learningSummary as unknown as Prisma.InputJsonValue,
          riskSignals: { items: learningSummary.riskSignals },
          completedAt: new Date("2026-05-18T12:00:00.000Z")
        },
        create: {
          id: sessionId,
          tenantId: tenant.id,
          userId: user.id,
          stageId: persona.game.stageId,
          topic: persona.game.topic,
          outcome: persona.game.outcome,
          score: persona.game.score,
          stars: persona.game.stars,
          xpEarned: persona.game.xpEarned,
          chipsConsumed: persona.game.chipsConsumed,
          mistakes: persona.game.mistakes,
          telemetryEvents: learningSummary as unknown as Prisma.InputJsonValue,
          riskSignals: { items: learningSummary.riskSignals },
          startedAt: new Date("2026-05-18T11:45:00.000Z"),
          completedAt: new Date("2026-05-18T12:00:00.000Z"),
          createdAt: new Date("2026-05-18T11:45:00.000Z")
        }
      });

      await prisma.gameTelemetryEvent.deleteMany({ where: { sessionId } });
      await prisma.gameTelemetryEvent.createMany({
        data: learningSummary.events.map((event, sequence) => {
          const impact = getGameTelemetryEventImpact(event);

          return {
            tenantId: tenant.id,
            userId: user.id,
            sessionId,
            stageId: persona.game.stageId,
            sequence,
            eventType: event.type,
            behavior: event.behavior ?? "credential_hygiene",
            topic: event.topic ?? persona.game.topic,
            severity: event.severity ?? "LOW",
            timestampOffsetMs: event.timestampOffsetMs ?? 0,
            riskDelta: impact.delta,
            reason: impact.reason,
            details: event.details as Prisma.InputJsonValue,
            createdAt: new Date("2026-05-18T12:00:00.000Z")
          };
        })
      });
    }
  }

  } else {
    await cleanupLegacyDemoEvidence(tenant.id);
  }

  console.log("Seeded CyberAw3h operations workspace, UMP institution, and clean pilot tenant.");
  console.log("Management: admin@ump.ac.za / CyberAw3hAdmin!2026 / workspace ID: ump");
  console.log("Learner: student@ump.ac.za / CyberAw3hStudent!2026 / workspace ID: ump");
  console.log(
    `Clean pilot: ${cleanPilotTenant.adminEmail} / CyberAw3hAdmin!2026 / workspace ID: ${cleanPilotTenant.slug}`
  );
  console.log("Clean pilot import template: docs/templates/aureon-user-import-template.csv");
  if (includeLegacyDemoEvidence) {
    console.log("Adaptive test personas: amina.nkosi@ump.ac.za, kabelo.mokoena@ump.ac.za, lerato.dlamini@ump.ac.za, sipho.maseko@ump.ac.za / CyberAw3hUser!2026 / workspace ID: ump");
  } else {
    console.log("Legacy adaptive demo personas skipped. Set SEED_LEGACY_DEMO_EVIDENCE=true only when you need the old scripted demo evidence.");
  }
  console.log("Operations owner: owner@cyberaw3h.com / CyberAw3hOwner!2026 / workspace ID: cyberaw3h");
}

async function seedCleanPilotTenant({ resetActivity }: { resetActivity: boolean }) {
  const slug = "aureon";
  const domain = "aureon.co.za";
  const adminEmail = `security.admin@${domain}`;

  const tenant = await prisma.tenant.upsert({
    where: { slug },
    update: {
      name: "Aureon Financial Services",
      domain,
      isPilot: true
    },
    create: {
      name: "Aureon Financial Services",
      slug,
      domain,
      isPilot: true,
      branding: {
        create: {
          productName: "CyberAw3h",
          logoUrl: "/institutions/aureon-logo.svg",
          primaryColor: "#17324d",
          accentColor: "#2dd4bf"
        }
      }
    }
  });

  await prisma.tenantBranding.upsert({
    where: { tenantId: tenant.id },
    update: {
      productName: "CyberAw3h",
      logoUrl: "/institutions/aureon-logo.svg",
      primaryColor: "#17324d",
      accentColor: "#2dd4bf"
    },
    create: {
      tenantId: tenant.id,
      productName: "CyberAw3h",
      logoUrl: "/institutions/aureon-logo.svg",
      primaryColor: "#17324d",
      accentColor: "#2dd4bf"
    }
  });

  const adminPasswordHash = await bcrypt.hash("CyberAw3hAdmin!2026", 12);
  const admin = await prisma.user.upsert({
    where: {
      tenantId_email: {
        tenantId: tenant.id,
        email: adminEmail
      }
    },
    update: {
      passwordHash: adminPasswordHash,
      authProvider: AuthProvider.PASSWORD,
      externalId: null,
      status: UserStatus.ACTIVE,
      institutionCategory: InstitutionCategory.MANAGEMENT,
      displayName: "Aureon Security Programme Manager"
    },
    create: {
      tenantId: tenant.id,
      email: adminEmail,
      displayName: "Aureon Security Programme Manager",
      passwordHash: adminPasswordHash,
      status: UserStatus.ACTIVE,
      institutionCategory: InstitutionCategory.MANAGEMENT
    }
  });

  await prisma.roleAssignment.upsert({
    where: {
      userId_role_tenantId: {
        userId: admin.id,
        role: Role.TENANT_ADMIN,
        tenantId: tenant.id
      }
    },
    update: {},
    create: {
      tenantId: tenant.id,
      userId: admin.id,
      role: Role.TENANT_ADMIN
    }
  });

  for (const name of ["Finance", "Human Resources", "Information Technology", "Operations", "Customer Support"]) {
    await prisma.department.upsert({
      where: {
        tenantId_name: {
          tenantId: tenant.id,
          name
        }
      },
      update: {},
      create: {
        tenantId: tenant.id,
        name
      }
    });
  }

  if (resetActivity) {
    await resetPilotTenantActivity({ tenantId: tenant.id, preserveUserId: admin.id });
  }

  return { slug, adminEmail };
}

async function resetPilotTenantActivity({
  tenantId,
  preserveUserId
}: {
  tenantId: string;
  preserveUserId: string;
}) {
  const users = await prisma.user.findMany({
    where: {
      tenantId,
      id: { not: preserveUserId }
    },
    select: { id: true }
  });
  const userIds = users.map((user) => user.id);

  await prisma.quizAttempt.deleteMany({ where: { tenantId } });
  await prisma.campaignAssignment.deleteMany({ where: { tenantId } });
  await prisma.campaign.deleteMany({ where: { tenantId } });
  await prisma.assessmentResult.deleteMany({ where: { tenantId } });
  await prisma.riskScore.deleteMany({ where: { tenantId } });
  await prisma.learningEvent.deleteMany({ where: { tenantId } });
  await prisma.gameTelemetryEvent.deleteMany({ where: { tenantId } });
  await prisma.gameSession.deleteMany({ where: { tenantId } });
  await prisma.simulationEvent.deleteMany({ where: { tenantId } });
  await prisma.simulationAttempt.deleteMany({ where: { tenantId } });
  await prisma.cyberChipLedger.deleteMany({ where: { tenantId } });
  await prisma.notification.deleteMany({ where: { tenantId } });
  await prisma.feedbackTicket.deleteMany({ where: { tenantId } });
  await prisma.userImport.deleteMany({ where: { tenantId } });
  await prisma.aiDraft.deleteMany({ where: { tenantId } });
  await prisma.contentExtraction.deleteMany({ where: { tenantId } });
  await prisma.contentModule.deleteMany({ where: { tenantId } });

  if (userIds.length > 0) {
    await prisma.userSession.deleteMany({ where: { tenantId, userId: { in: userIds } } });
    await prisma.userPreference.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.roleAssignment.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  }
}

async function cleanupLegacyDemoEvidence(tenantId: string) {
  const legacyEmails = [
    "amina.nkosi@ump.ac.za",
    "kabelo.mokoena@ump.ac.za",
    "lerato.dlamini@ump.ac.za",
    "sipho.maseko@ump.ac.za"
  ];
  const legacyUsers = await prisma.user.findMany({
    where: {
      tenantId,
      email: { in: legacyEmails }
    },
    select: { id: true }
  });
  const legacyUserIds = legacyUsers.map((user) => user.id);
  const legacyCampaigns = await prisma.campaign.findMany({
    where: {
      tenantId,
      name: "Adaptive Readiness Validation"
    },
    select: { id: true, contentModuleId: true }
  });
  const legacyCampaignIds = legacyCampaigns.map((campaign) => campaign.id);
  const legacyModules = await prisma.contentModule.findMany({
    where: {
      tenantId,
      title: "Adaptive Phishing Response Lab"
    },
    select: { id: true }
  });
  const legacyModuleIds = Array.from(
    new Set([
      ...legacyModules.map((module) => module.id),
      ...legacyCampaigns
        .map((campaign) => campaign.contentModuleId)
        .filter((id): id is string => Boolean(id))
    ])
  );

  const assignmentFilters: Prisma.CampaignAssignmentWhereInput[] = [];
  if (legacyCampaignIds.length > 0) {
    assignmentFilters.push({ campaignId: { in: legacyCampaignIds } });
  }
  if (legacyUserIds.length > 0) {
    assignmentFilters.push({ userId: { in: legacyUserIds } });
  }

  const legacyAssignments =
    assignmentFilters.length > 0
      ? await prisma.campaignAssignment.findMany({
          where: {
            tenantId,
            OR: assignmentFilters
          },
          select: { id: true }
        })
      : [];
  const legacyAssignmentIds = legacyAssignments.map((assignment) => assignment.id);

  if (legacyAssignmentIds.length > 0) {
    await prisma.quizAttempt.deleteMany({
      where: {
        assignmentId: { in: legacyAssignmentIds }
      }
    });
  }

  if (legacyUserIds.length > 0) {
    await prisma.quizAttempt.deleteMany({ where: { tenantId, userId: { in: legacyUserIds } } });
    await prisma.assessmentResult.deleteMany({ where: { tenantId, userId: { in: legacyUserIds } } });
    await prisma.riskScore.deleteMany({ where: { tenantId, userId: { in: legacyUserIds } } });
    await prisma.learningEvent.deleteMany({ where: { tenantId, userId: { in: legacyUserIds } } });
    await prisma.gameTelemetryEvent.deleteMany({ where: { tenantId, userId: { in: legacyUserIds } } });
    await prisma.gameSession.deleteMany({ where: { tenantId, userId: { in: legacyUserIds } } });
    await prisma.simulationEvent.deleteMany({ where: { tenantId, userId: { in: legacyUserIds } } });
    await prisma.simulationAttempt.deleteMany({ where: { tenantId, userId: { in: legacyUserIds } } });
    await prisma.cyberChipLedger.deleteMany({ where: { tenantId, userId: { in: legacyUserIds } } });
    await prisma.notification.deleteMany({ where: { tenantId, userId: { in: legacyUserIds } } });
    await prisma.feedbackTicket.deleteMany({ where: { tenantId, userId: { in: legacyUserIds } } });
    await prisma.userSession.deleteMany({ where: { tenantId, userId: { in: legacyUserIds } } });
    await prisma.userPreference.deleteMany({ where: { userId: { in: legacyUserIds } } });
    await prisma.userImport.updateMany({
      where: { createdById: { in: legacyUserIds } },
      data: { createdById: null }
    });
    await prisma.aiDraft.updateMany({
      where: { createdById: { in: legacyUserIds } },
      data: { createdById: null }
    });
    await prisma.aiDraft.updateMany({
      where: { reviewedById: { in: legacyUserIds } },
      data: { reviewedById: null }
    });
    await prisma.contentModule.updateMany({
      where: { createdById: { in: legacyUserIds } },
      data: { createdById: null }
    });
  }

  if (legacyAssignmentIds.length > 0) {
    await prisma.campaignAssignment.deleteMany({
      where: {
        id: { in: legacyAssignmentIds }
      }
    });
  }

  if (legacyCampaignIds.length > 0) {
    await prisma.campaign.deleteMany({
      where: {
        id: { in: legacyCampaignIds }
      }
    });
  }

  if (legacyModuleIds.length > 0) {
    await prisma.aiDraft.deleteMany({ where: { moduleId: { in: legacyModuleIds } } });
    await prisma.contentExtraction.deleteMany({
      where: {
        OR: [
          { sourceModuleId: { in: legacyModuleIds } },
          { tenantModuleId: { in: legacyModuleIds } }
        ]
      }
    });
    await prisma.contentModule.deleteMany({ where: { id: { in: legacyModuleIds } } });
  }

  if (legacyUserIds.length > 0) {
    await prisma.roleAssignment.deleteMany({ where: { userId: { in: legacyUserIds } } });
    await prisma.user.deleteMany({ where: { id: { in: legacyUserIds } } });
  }
}

function countSeedMistakes(value: { items?: unknown[] }) {
  return Array.isArray(value.items) ? value.items.length : 0;
}

function buildSeedGameTelemetryEvents({
  topic,
  outcome,
  mistakes
}: {
  topic: string;
  outcome: GameOutcome;
  mistakes: number;
}): GameTelemetryEvent[] {
  if (outcome === GameOutcome.PASSED) {
    return [
      seedGameEvent("SECURE_CHOICE_SELECTED", topic, "LOW", 4200, { selected: "report", expected: "report" }),
      seedGameEvent("TILE_MATCHED", topic, "LOW", 8200, { matchedTiles: 6, byTile: { SHIELD: 3, EMAIL: 3 } }),
      seedGameEvent("OBJECTIVE_COMPLETED", topic, "LOW", 36000, { mistakes })
    ];
  }

  if (outcome === GameOutcome.ABANDONED) {
    return [
      seedGameEvent("HINT_USED", topic, "LOW", 9000, { hint: "mfa-selection" }),
      seedGameEvent("LEVEL_RETRIED", topic, "LOW", 15000, { reason: "learner_exit" }),
      seedGameEvent("MISSION_ABANDONED", topic, "LOW", 21000, { mistakes })
    ];
  }

  return [
    seedGameEvent("RISKY_CHOICE_SELECTED", topic, "MEDIUM", 5200, { selected: "allow", expected: "report" }),
    seedGameEvent("WARNING_IGNORED", topic, "HIGH", 11000, { signal: "lookalike-domain" }),
    seedGameEvent("OBJECTIVE_FAILED", topic, "MEDIUM", 30000, { mistakes })
  ];
}

function seedGameEvent(
  type: GameTelemetryEvent["type"],
  topic: string,
  severity: NonNullable<GameTelemetryEvent["severity"]>,
  timestampOffsetMs: number,
  details: Record<string, unknown>
): GameTelemetryEvent {
  return {
    type,
    topic,
    severity,
    timestampOffsetMs,
    details
  };
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
