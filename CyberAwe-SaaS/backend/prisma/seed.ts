import bcrypt from "bcryptjs";
import {
  ContentStatus,
  ContentType,
  InstitutionCategory,
  PrismaClient,
  Role,
  UserStatus
} from "@prisma/client";

const prisma = new PrismaClient();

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
      displayName: "UMP Security Manager"
    },
    create: {
      tenantId: tenant.id,
      email: "admin@ump.ac.za",
      displayName: "UMP Security Manager",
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
      displayName: "UMP Student"
    },
    create: {
      tenantId: tenant.id,
      email: "student@ump.ac.za",
      displayName: "UMP Student",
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

  for (const name of departmentNames) {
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

  await prisma.assessment.updateMany({
    where: { title: "CyberAw3h Baseline Cybersecurity Assessment" },
    data: { title: "CyberAw3h Baseline Cybersecurity Assessment" }
  });

  const baselineAssessment = await prisma.assessment.findFirst({
    where: { title: "CyberAw3h Baseline Cybersecurity Assessment" }
  });

  if (!baselineAssessment) {
    await prisma.assessment.create({
      data: {
        title: "CyberAw3h Baseline Cybersecurity Assessment",
        purpose: "Measure initial cybersecurity awareness and generate adaptive risk signals."
      }
    });
  }

  const platformModules = [
    {
      title: "OWASP Top 10 Awareness Brief",
      topic: "Web Application Security",
      summary:
        "Introduces common web application risks and safe reporting behavior for institutional users who interact with online systems.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 12,
      targetCategories: [InstitutionCategory.IT_STAFF, InstitutionCategory.LECTURER],
      riskTags: ["owasp", "web security", "source:OWASP", "sourceUrl:https://owasp.org/www-project-top-ten/"]
    },
    {
      title: "CISA Phishing Resistance Essentials",
      topic: "Phishing Awareness",
      summary:
        "Covers suspicious email patterns, link checking, attachment caution, and reporting behavior for high-volume institutional inboxes.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 10,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.MANAGEMENT
      ],
      riskTags: ["phishing", "reporting", "source:CISA", "sourceUrl:https://www.cisa.gov/secure-our-world"]
    },
    {
      title: "NIST Password and MFA Hygiene",
      topic: "Password Security",
      summary:
        "Explains passphrases, password reuse risk, multi-factor authentication, and account recovery safety in plain institutional language.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 9,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.IT_STAFF
      ],
      riskTags: ["passwords", "mfa", "identity", "source:NIST", "sourceUrl:https://www.nist.gov/cybersecurity"]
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

  console.log("Seeded CyberAw3h operations workspace and UMP institution.");
  console.log("Management: admin@ump.ac.za / CyberAw3hAdmin!2026 / workspace ID: ump");
  console.log("Learner: student@ump.ac.za / CyberAw3hStudent!2026 / workspace ID: ump");
  console.log("Operations owner: owner@cyberaw3h.com / CyberAw3hOwner!2026 / workspace ID: cyberaw3h");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
