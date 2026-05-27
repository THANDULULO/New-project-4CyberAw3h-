import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  AuthProvider,
  CampaignStatus,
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

dotenv.config({ path: "../.env" });
dotenv.config();

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required to seed CyberAw3h data.");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg(databaseUrl)
});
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

  const departmentNames = ["ICT", "Finance", "Human Resources", "Student Support", "Executive Leadership"];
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

  await prisma.user.update({
    where: { id: admin.id },
    data: { departmentId: departmentsByName.get("Executive Leadership")?.id ?? null }
  });

  await prisma.user.update({
    where: { id: learner.id },
    data: { departmentId: departmentsByName.get("Student Support")?.id ?? null }
  });

  const departmentDemoUsers = [
    {
      email: "ict.user@ump.ac.za",
      displayName: "ICT Helpdesk Analyst",
      departmentName: "ICT",
      institutionCategory: InstitutionCategory.IT_STAFF
    },
    {
      email: "finance.user@ump.ac.za",
      displayName: "Finance Payments Officer",
      departmentName: "Finance",
      institutionCategory: InstitutionCategory.ADMIN_STAFF
    },
    {
      email: "hr.user@ump.ac.za",
      displayName: "HR Records Coordinator",
      departmentName: "Human Resources",
      institutionCategory: InstitutionCategory.ADMIN_STAFF
    },
    {
      email: "executive.user@ump.ac.za",
      displayName: "Executive Office Manager",
      departmentName: "Executive Leadership",
      institutionCategory: InstitutionCategory.EXECUTIVE
    }
  ];

  const demoLearnerPasswordHash = await bcrypt.hash("CyberAw3hUser!2026", 12);

  for (const demoUser of departmentDemoUsers) {
    const user = await prisma.user.upsert({
      where: {
        tenantId_email: {
          tenantId: tenant.id,
          email: demoUser.email
        }
      },
      update: {
        displayName: demoUser.displayName,
        passwordHash: demoLearnerPasswordHash,
        status: UserStatus.ACTIVE,
        institutionCategory: demoUser.institutionCategory,
        departmentId: departmentsByName.get(demoUser.departmentName)?.id ?? null
      },
      create: {
        tenantId: tenant.id,
        email: demoUser.email,
        displayName: demoUser.displayName,
        passwordHash: demoLearnerPasswordHash,
        status: UserStatus.ACTIVE,
        institutionCategory: demoUser.institutionCategory,
        departmentId: departmentsByName.get(demoUser.departmentName)?.id ?? null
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
      title: "CISA Recognize and Report Phishing",
      topic: "Phishing Awareness",
      summary:
        "Plain-language awareness module on spotting suspicious senders, urgent link requests, attachment risk, and reporting early.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 9,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.IT_STAFF,
        InstitutionCategory.MANAGEMENT
      ],
      riskTags: [
        "phishing",
        "reporting",
        "sender verification",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:phishing-inbox",
        "source:CISA Secure Our World",
        "sourceUrl:https://www.cisa.gov/secure-our-world/recognize-and-report-phishing"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Phishing Awareness",
        riskTag: "phishing",
        scenario:
          "A message says your mailbox will close today unless you sign in through a link.",
        safeAction: "Use the approved portal or report button instead of the message link.",
        unsafeAction: "Click the link quickly because the message sounds urgent.",
        evidence: "sender address, link destination, unexpected urgency, and attachment or login request",
        improvement: "assign a short phishing simulation and reinforce reporting behavior"
      })
    },
    {
      title: "CISA MFA and Strong Password Habits",
      topic: "Passwords and MFA",
      summary:
        "Explains why long unique passwords, password managers, and MFA reduce account takeover risk for everyday users.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 10,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.IT_STAFF,
        InstitutionCategory.MANAGEMENT
      ],
      riskTags: [
        "passwords",
        "mfa",
        "credential hygiene",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:mfa-shield",
        "source:CISA Secure Our World",
        "sourceUrl:https://www.cisa.gov/secure-our-world/turn-mfa"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Passwords and MFA",
        riskTag: "mfa",
        scenario:
          "A learner receives an MFA prompt while they are not signing in.",
        safeAction: "Deny the prompt, change the password if needed, and report the unusual sign-in.",
        unsafeAction: "Approve the prompt to make the notification go away.",
        evidence: "unexpected MFA prompt, unfamiliar device, password reuse, and recent credential exposure",
        improvement: "recommend MFA refresher content and a credential-safety game mission"
      })
    },
    {
      title: "FTC Protecting Personal Information at Work",
      topic: "Data Handling",
      summary:
        "Awareness module on collecting less data, limiting access, storing sensitive records safely, and disposing of data correctly.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 12,
      targetCategories: [
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.IT_STAFF,
        InstitutionCategory.MANAGEMENT,
        InstitutionCategory.EXECUTIVE,
        InstitutionCategory.EXTERNAL_AUDITOR
      ],
      riskTags: [
        "data handling",
        "privacy",
        "least privilege",
        "role:operations",
        "awareness-level:foundational",
        "visual:data-vault",
        "source:FTC",
        "sourceUrl:https://www.ftc.gov/business-guidance/resources/protecting-personal-information-guide-business"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Data Handling",
        riskTag: "data handling",
        scenario:
          "A spreadsheet with student or customer identifiers needs to be shared for a short project.",
        safeAction: "Share the minimum data through an approved access-controlled location.",
        unsafeAction: "Email the full spreadsheet to everyone so nobody has to request access.",
        evidence: "data minimization, approved storage, access need, and retention period",
        improvement: "recommend data handling practice and a privacy refresher"
      })
    },
    {
      title: "CISA Social Engineering Pressure Checks",
      topic: "Social Engineering",
      summary:
        "Teaches users to slow down when attackers use authority, urgency, secrecy, helpfulness, or fear to force risky actions.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 10,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.MANAGEMENT,
        InstitutionCategory.EXECUTIVE
      ],
      riskTags: [
        "social engineering",
        "authority pressure",
        "verification",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:social-pressure",
        "source:CISA",
        "sourceUrl:https://www.cisa.gov/news-events/news/avoiding-social-engineering-and-phishing-attacks"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Social Engineering",
        riskTag: "authority pressure",
        scenario:
          "Someone claiming to be a senior manager asks for a payment or file transfer and says not to tell anyone.",
        safeAction: "Verify through an approved channel and follow the normal approval process.",
        unsafeAction: "Complete the request secretly because the sender sounds senior.",
        evidence: "authority pressure, secrecy, urgency, and bypassed process",
        improvement: "assign verification practice and a social-engineering simulation"
      })
    },
    {
      title: "CISA Device and Software Update Safety",
      topic: "Device Safety",
      summary:
        "Shows why updates, device locks, approved apps, and careful public-device behavior matter for institutional access.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 8,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.IT_STAFF
      ],
      riskTags: [
        "device safety",
        "software updates",
        "mobile security",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:device-update",
        "source:CISA Secure Our World",
        "sourceUrl:https://www.cisa.gov/secure-our-world/update-software"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Device Safety",
        riskTag: "software updates",
        scenario:
          "A laptop used for work has delayed security updates and will be used on public Wi-Fi.",
        safeAction: "Install approved updates, lock the device, and use required secure access controls.",
        unsafeAction: "Delay updates again because the device still appears to work.",
        evidence: "patch status, device lock, public network exposure, and approved app use",
        improvement: "recommend a device-safety reminder and endpoint hygiene challenge"
      })
    },
    {
      title: "CISA Incident Reporting Essentials",
      topic: "Reporting Incidents",
      summary:
        "Helps employees understand what to report, why early reporting matters, and what details make a report useful.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 9,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.IT_STAFF,
        InstitutionCategory.MANAGEMENT
      ],
      riskTags: [
        "incident reporting",
        "suspicious activity",
        "response",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:incident-report",
        "source:CISA",
        "sourceUrl:https://www.cisa.gov/reporting-cyber-incident"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Reporting Incidents",
        riskTag: "incident reporting",
        scenario:
          "A user clicked a suspicious link but closed the page before entering a password.",
        safeAction: "Report the click immediately and include what happened, when, and the link or message.",
        unsafeAction: "Stay quiet because no password was entered.",
        evidence: "time, message source, clicked link, device used, and any visible warning",
        improvement: "recommend report-button training and a short incident-response scenario"
      })
    },
    {
      title: "FTC Safe Browsing and Scam Avoidance",
      topic: "Safe Browsing",
      summary:
        "Covers suspicious pop-ups, fake support messages, unsafe downloads, and safer verification before using websites.",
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
        "safe browsing",
        "scams",
        "downloads",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:web-risk-map",
        "source:FTC",
        "sourceUrl:https://www.ftc.gov/business-guidance/small-businesses/cybersecurity"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Safe Browsing",
        riskTag: "safe browsing",
        scenario:
          "A browser pop-up says the device is infected and tells the user to call a support number.",
        safeAction: "Close the pop-up, avoid the number, and contact approved IT support if concerned.",
        unsafeAction: "Call the number and follow the remote-access instructions.",
        evidence: "unexpected pop-up, pressure language, remote access request, and unknown download",
        improvement: "recommend safe-browsing microlearning and a scam recognition quiz"
      })
    },
    {
      title: "FTC Privacy by Minimum Data",
      topic: "Privacy",
      summary:
        "Builds awareness around collecting only necessary personal information, protecting what remains, and deleting what is no longer needed.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 11,
      targetCategories: [
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.IT_STAFF,
        InstitutionCategory.MANAGEMENT,
        InstitutionCategory.EXECUTIVE,
        InstitutionCategory.EXTERNAL_AUDITOR
      ],
      riskTags: [
        "privacy",
        "data minimization",
        "retention",
        "role:data-handlers",
        "awareness-level:foundational",
        "visual:privacy-lock",
        "source:FTC",
        "sourceUrl:https://www.ftc.gov/business-guidance/privacy-security/data-security"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Privacy",
        riskTag: "data minimization",
        scenario:
          "A team wants to keep old personal records because they might be useful one day.",
        safeAction: "Keep only records with a real business need and follow retention rules.",
        unsafeAction: "Keep everything indefinitely in case someone asks later.",
        evidence: "business need, retention period, access controls, and disposal method",
        improvement: "recommend a privacy handling checklist and manager review"
      })
    },
    {
      title: "FTC Breach Response Awareness",
      topic: "Incident Response",
      summary:
        "Introduces non-technical staff to the first actions after possible data exposure: preserve evidence, notify the right team, and avoid making it worse.",
      contentType: ContentType.MODULE,
      difficulty: "INTERMEDIATE",
      estimatedMinutes: 12,
      targetCategories: [
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.IT_STAFF,
        InstitutionCategory.MANAGEMENT,
        InstitutionCategory.EXECUTIVE
      ],
      riskTags: [
        "breach response",
        "incident response",
        "evidence preservation",
        "role:managers",
        "awareness-level:intermediate",
        "visual:incident-report",
        "source:FTC",
        "sourceUrl:https://www.ftc.gov/business-guidance/resources/data-breach-response-guide-business"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Incident Response",
        riskTag: "breach response",
        scenario:
          "A staff member discovers personal data was accidentally exposed on a shared page.",
        safeAction: "Escalate immediately, preserve details, and follow the response plan.",
        unsafeAction: "Delete everything quickly without telling anyone.",
        evidence: "what data was exposed, where it appeared, who accessed it, and when it was discovered",
        improvement: "recommend breach-response awareness and tabletop-style practice"
      })
    },
    {
      title: "NIST Password Recovery and Passkey Basics",
      topic: "Account Security",
      summary:
        "Covers password recovery safety, unique credentials, passkeys, and why phishing-resistant authentication improves resilience.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 9,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.IT_STAFF,
        InstitutionCategory.MANAGEMENT
      ],
      riskTags: [
        "account security",
        "password recovery",
        "passkeys",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:credential-check",
        "source:NIST",
        "sourceUrl:https://www.nist.gov/cybersecurity/how-do-i-create-good-password"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Account Security",
        riskTag: "password recovery",
        scenario:
          "A user gets a password reset email they did not request.",
        safeAction: "Do not use the email link; go directly to the official service and report the reset attempt.",
        unsafeAction: "Use the link to reset the password before someone else does.",
        evidence: "unexpected reset, official login route, MFA status, and account activity",
        improvement: "recommend account-security reinforcement and MFA practice"
      })
    }
  ];

  for (const { quizQuestions, ...module } of platformModules) {
    const existing = await prisma.contentModule.findFirst({
      where: {
        isPlatform: true,
        title: module.title
      }
    });

    const contentModule = existing
      ? await prisma.contentModule.update({
        where: { id: existing.id },
        data: {
          ...module,
          status: ContentStatus.PUBLISHED,
          isPlatform: true
        }
      })
      : await prisma.contentModule.create({
        data: {
          ...module,
          status: ContentStatus.PUBLISHED,
          isPlatform: true,
          createdById: platformOwner.id
        }
      });

    await prisma.contentQuizQuestion.deleteMany({
      where: {
        moduleId: contentModule.id,
        tenantId: null
      }
    });

    await prisma.contentQuizQuestion.createMany({
      data: quizQuestions.map((question, index) => ({
        moduleId: contentModule.id,
        tenantId: null,
        topic: question.topic,
        riskTag: question.riskTag,
        prompt: question.prompt,
        options: question.options as Prisma.InputJsonValue,
        correctOptionId: question.correctOptionId,
        explanation: question.explanation,
        sortOrder: index
      }))
    });
  }

  await prisma.contentModule.updateMany({
    where: {
      isPlatform: true,
      title: {
        notIn: platformModules.map((module) => module.title)
      }
    },
    data: { status: ContentStatus.ARCHIVED }
  });

  const departmentLearningPaths = [
    {
      key: "finance",
      departmentName: "Finance",
      campaignName: "Finance Payment Fraud Week",
      title: "Finance Payment Fraud Path",
      topic: "Finance Phishing",
      summary: "Finance-only path for invoice fraud, supplier banking changes, payroll lures, and payment approval pressure.",
      difficulty: "INTERMEDIATE",
      estimatedMinutes: 14,
      targetCategories: [InstitutionCategory.ADMIN_STAFF, InstitutionCategory.MANAGEMENT],
      riskTags: ["department:finance", "invoice fraud", "supplier banking change", "payroll scam", "payment approval"],
      quiz: awarenessQuiz({
        topic: "Finance Phishing",
        riskTag: "supplier banking change",
        scenario: "A supplier emails new banking details and asks Finance to pay the next invoice urgently.",
        safeAction: "Pause the payment and verify the banking change through the approved procurement callback process.",
        unsafeAction: "Update the banking details because the supplier name looks familiar.",
        evidence: "supplier domain, purchase order, callback record, approval route, and payment-change history",
        improvement: "recommend the Finance payment-fraud path and replay the Finance Fraud Desk mission"
      })
    },
    {
      key: "ict",
      departmentName: "ICT",
      campaignName: "ICT Identity Reset Drill",
      title: "ICT Identity Reset Path",
      topic: "Access Control",
      summary: "ICT-only path for MFA resets, device health checks, helpdesk identity proofing, and least-privilege access.",
      difficulty: "ADVANCED",
      estimatedMinutes: 16,
      targetCategories: [InstitutionCategory.IT_STAFF],
      riskTags: ["department:ict", "department:it", "mfa reset", "device health", "least privilege", "helpdesk"],
      quiz: awarenessQuiz({
        topic: "Access Control",
        riskTag: "helpdesk identity proofing",
        scenario: "A user asks ICT to reset MFA from a phone number that is not on the ticket.",
        safeAction: "Verify the ticket, confirm identity through the approved method, check device risk, then reset MFA.",
        unsafeAction: "Reset MFA immediately because the user sounds stressed.",
        evidence: "service desk ticket, identity proofing result, device posture, sign-in risk, and MFA change log",
        improvement: "recommend the ICT identity-reset path and replay the IT Identity Reset mission"
      })
    },
    {
      key: "hr",
      departmentName: "Human Resources",
      campaignName: "HR Personal Data Protection Sprint",
      title: "HR Personal Data Protection Path",
      topic: "HR Data Protection",
      summary: "HR-only path for CV malware, staff data requests, onboarding documents, and personal-information handling.",
      difficulty: "INTERMEDIATE",
      estimatedMinutes: 13,
      targetCategories: [InstitutionCategory.ADMIN_STAFF, InstitutionCategory.MANAGEMENT],
      riskTags: ["department:hr", "personal data", "cv malware", "staff records", "onboarding"],
      quiz: awarenessQuiz({
        topic: "HR Data Protection",
        riskTag: "candidate file handling",
        scenario: "A candidate sends an unusual CV attachment and asks HR to open it outside the recruitment portal.",
        safeAction: "Use the approved recruitment system and reject executable or encrypted attachments.",
        unsafeAction: "Open the file locally because applicants often use different formats.",
        evidence: "file type, sender context, recruitment portal record, malware scan result, and data classification",
        improvement: "recommend the HR data-protection path and replay the HR Intake Screen mission"
      })
    },
    {
      key: "students",
      departmentName: "Student Support",
      campaignName: "Student Portal Safety Challenge",
      title: "Student Portal Safety Path",
      topic: "Student Phishing",
      summary: "Student-only path for fake portals, bursary scams, QR phishing, classroom account safety, and account recovery.",
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 11,
      targetCategories: [InstitutionCategory.STUDENT],
      riskTags: ["department:students", "student portal", "bursary scam", "qr phishing", "account safety"],
      quiz: awarenessQuiz({
        topic: "Student Phishing",
        riskTag: "fake portal",
        scenario: "A student receives a message claiming final results are available through an external portal.",
        safeAction: "Go directly to the official student portal and report the suspicious message.",
        unsafeAction: "Use the link quickly before the result window closes.",
        evidence: "portal domain, sender address, QR/link destination, urgency language, and official announcement status",
        improvement: "recommend the Student portal-safety path and replay the Student Portal Watch mission"
      })
    },
    {
      key: "executives",
      departmentName: "Executive Leadership",
      campaignName: "Executive Pressure Test",
      title: "Executive Social Engineering Path",
      topic: "Executive Social Engineering",
      summary: "Executive-only path for authority pressure, supplier exceptions, confidential requests, and high-value fraud.",
      difficulty: "ADVANCED",
      estimatedMinutes: 15,
      targetCategories: [InstitutionCategory.EXECUTIVE, InstitutionCategory.MANAGEMENT],
      riskTags: ["department:executives", "authority pressure", "supplier exception", "confidential request", "high-value fraud"],
      quiz: awarenessQuiz({
        topic: "Executive Social Engineering",
        riskTag: "authority pressure",
        scenario: "An executive office receives a confidential supplier exception request that says not to involve ICT.",
        safeAction: "Verify through approved governance and procurement channels before approving anything.",
        unsafeAction: "Approve quietly because the message claims the matter is confidential.",
        evidence: "sender domain, approval channel, supplier record, urgency language, and exception history",
        improvement: "recommend the Executive pressure path and replay the Executive Pressure Room mission"
      })
    }
  ];

  const departmentModulesByKey = new Map<string, { id: string }>();

  for (const path of departmentLearningPaths) {
    const existing = await prisma.contentModule.findFirst({
      where: {
        tenantId: tenant.id,
        title: path.title
      }
    });
    const contentModule = existing
      ? await prisma.contentModule.update({
          where: { id: existing.id },
          data: {
            title: path.title,
            topic: path.topic,
            summary: path.summary,
            contentType: ContentType.MODULE,
            difficulty: path.difficulty,
            estimatedMinutes: path.estimatedMinutes,
            targetCategories: path.targetCategories,
            riskTags: path.riskTags,
            status: ContentStatus.PUBLISHED,
            isPlatform: false
          }
        })
      : await prisma.contentModule.create({
          data: {
            tenantId: tenant.id,
            title: path.title,
            topic: path.topic,
            summary: path.summary,
            contentType: ContentType.MODULE,
            difficulty: path.difficulty,
            estimatedMinutes: path.estimatedMinutes,
            targetCategories: path.targetCategories,
            riskTags: path.riskTags,
            status: ContentStatus.PUBLISHED,
            isPlatform: false,
            createdById: admin.id
          }
        });

    await prisma.contentQuizQuestion.deleteMany({
      where: {
        moduleId: contentModule.id,
        tenantId: tenant.id
      }
    });

    await prisma.contentQuizQuestion.createMany({
      data: path.quiz.map((question, index) => ({
        tenantId: tenant.id,
        moduleId: contentModule.id,
        topic: question.topic,
        riskTag: question.riskTag,
        prompt: question.prompt,
        options: question.options as Prisma.InputJsonValue,
        correctOptionId: question.correctOptionId,
        explanation: question.explanation,
        sortOrder: index
      }))
    });

    departmentModulesByKey.set(path.key, { id: contentModule.id });
  }

  const simulationTemplates = [
    {
      id: "invoice-lure",
      title: "Suspicious invoice payment request",
      topic: "Phishing Awareness",
      difficulty: "FOUNDATIONAL",
      scenario:
        "A user receives an invoice email that appears to come from a trusted supplier but includes urgency, an unfamiliar sender domain, and a payment link.",
      reason: "Finance-themed lures are common and easy to miss under deadline pressure.",
      riskTags: ["phishing", "invoice", "urgency", "link inspection"]
    },
    {
      id: "unexpected-mfa-prompt",
      title: "Unexpected MFA approval prompt",
      topic: "Passwords and MFA",
      difficulty: "FOUNDATIONAL",
      scenario:
        "A learner receives an MFA push notification while not signing in and must decide whether to approve, deny, or report it.",
      reason: "MFA fatigue and accidental approval can turn a stolen password into an account takeover.",
      riskTags: ["mfa", "credentials", "unexpected prompt", "reporting"]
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
    },
    {
      id: "executive-urgency",
      title: "Executive urgency payment request",
      topic: "Social Engineering",
      difficulty: "FOUNDATIONAL",
      scenario:
        "A message claiming to be from a senior leader demands a confidential payment or file transfer outside the normal approval path.",
      reason: "Authority pressure tests whether users verify sensitive requests before acting.",
      riskTags: ["social engineering", "authority pressure", "verification"]
    },
    {
      id: "public-wifi-device",
      title: "Public Wi-Fi device safety check",
      topic: "Device Safety",
      difficulty: "FOUNDATIONAL",
      scenario:
        "A learner is about to use an unpatched laptop over public Wi-Fi and must choose safer device and access steps.",
      reason: "Device hygiene supports awareness outcomes beyond inbox-only behavior.",
      riskTags: ["device safety", "software updates", "mobile security"]
    },
    {
      id: "clicked-link-report",
      title: "Clicked link reporting drill",
      topic: "Reporting Incidents",
      difficulty: "FOUNDATIONAL",
      scenario:
        "A learner clicked a suspicious link but entered no credentials and must decide whether and how to report the incident.",
      reason: "Early reporting gives security teams useful signals even when harm is not confirmed.",
      riskTags: ["incident reporting", "suspicious activity", "early report"]
    },
    {
      id: "fake-support-popup",
      title: "Fake support pop-up",
      topic: "Safe Browsing",
      difficulty: "FOUNDATIONAL",
      scenario:
        "A browser warning claims the device is infected and urges the user to call a phone number or install a remote support tool.",
      reason: "Tech support scams test safe browsing, download caution, and approved support channels.",
      riskTags: ["safe browsing", "scams", "remote access"]
    },
    {
      id: "minimum-data-share",
      title: "Minimum data sharing decision",
      topic: "Privacy",
      difficulty: "FOUNDATIONAL",
      scenario:
        "A project team requests a full export of personal records when only a small subset is needed for the task.",
      reason: "Privacy awareness depends on practical minimization and access-control decisions.",
      riskTags: ["privacy", "data minimization", "least privilege"]
    },
    {
      id: "exposed-shared-folder",
      title: "Exposed shared folder response",
      topic: "Incident Response",
      difficulty: "INTERMEDIATE",
      scenario:
        "A manager discovers sensitive files may have been visible in a shared folder and must decide how to preserve evidence and escalate.",
      reason: "Breach-response awareness helps non-technical teams avoid destroying evidence or hiding incidents.",
      riskTags: ["breach response", "evidence preservation", "escalation"]
    },
    {
      id: "unexpected-password-reset",
      title: "Unexpected password reset alert",
      topic: "Account Security",
      difficulty: "FOUNDATIONAL",
      scenario:
        "A user receives a password reset email they did not request and must choose between clicking the email link or using the official login path.",
      reason: "Password reset lures test account recovery safety and phishing-resistant habits.",
      riskTags: ["account security", "password recovery", "passkeys"]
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

  await prisma.simulationTemplate.updateMany({
    where: {
      isPlatform: true,
      id: { notIn: simulationTemplates.map((template) => template.id) }
    },
    data: { status: ContentStatus.ARCHIVED }
  });

  const gameStages = [
    {
      id: "phishing-bay-001",
      title: "Inbox Triage Drill",
      world: "Cyber Nexus",
      topic: "Phishing Awareness",
      levelNumber: 4,
      difficulty: "EASY",
      maxMoves: 8,
      chipCostOnFail: 1,
      xpReward: 130,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 5, timeLimitSec: 90 },
        { type: "TRIAGE_SCENARIO", id: "inbox-vendor-invoice", subject: "Invoice overdue: action required today", sender: "accounts-payable@micros0ft-billing.co", clue: "Spoofed domain and urgency pressure", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "inbox-maintenance", subject: "Scheduled portal maintenance notice", sender: "ict-notices@institution.edu", clue: "Expected sender, no credential request", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "inbox-mfa-reset", subject: "MFA reset required before 17:00", sender: "security-helpdesk@verify-now-login.com", clue: "External reset link for identity controls", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "inbox-research-folder", subject: "Shared research folder access", sender: "prof.mokoena@institution.edu", clue: "Known sender using approved storage", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "inbox-payroll-change", subject: "Confirm new payroll banking details", sender: "hr-payroll@institution-careers.net", clue: "Financial change request from a lookalike domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "inbox-policy-brief", subject: "Cyber policy refresh pack", sender: "compliance@institution.edu", clue: "Internal sender and no suspicious action", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "inbox-qr-suspension", subject: "Scan QR to avoid account suspension", sender: "student-services@campus-alerts.info", clue: "Threatening message plus unverified QR flow", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "inbox-vendor-doc", subject: "Updated vendor proposal attached", sender: "procurement@institution.edu", clue: "Expected team, normal procurement context", isThreat: false },
        { type: "REPORT_TILE", tile: "SUSPICIOUS_EMAIL", count: 8 },
        { type: "PROTECT", tile: "INBOX", minRemaining: 3 }
      ]
    },
    {
      id: "phishing-bay-002",
      title: "Lookalike Domain Chase",
      world: "Cyber Nexus",
      topic: "Phishing Awareness",
      levelNumber: 5,
      difficulty: "MEDIUM",
      maxMoves: 9,
      chipCostOnFail: 1,
      xpReward: 155,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 7, timeLimitSec: 78 },
        { type: "TRIAGE_SCENARIO", id: "domain-microsoft-zero", subject: "Microsoft 365 storage warning", sender: "support@micros0ft-storage.com", clue: "The letter o is replaced with zero in the domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "domain-real-ict", subject: "VPN maintenance window", sender: "ict@institution.edu", clue: "Uses the official institution domain", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "domain-payroll-careers", subject: "Payroll form returned", sender: "payroll@institution-careers.net", clue: "Looks official but is outside the institution domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "domain-library", subject: "Book reservation ready", sender: "library@institution.edu", clue: "Expected service from the correct domain", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "domain-sharepoint-app", subject: "Shared document requires sign-in", sender: "no-reply@sharepoint-review.app", clue: "Unapproved app domain requesting access", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "domain-training", subject: "Security awareness session reminder", sender: "training@institution.edu", clue: "Approved training account and no credential request", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "domain-helpdesk-hyphen", subject: "Helpdesk password reset queue", sender: "helpdesk@institution-reset.com", clue: "External reset domain trying to look official", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "domain-compliance", subject: "Policy acknowledgement received", sender: "compliance@institution.edu", clue: "Normal confirmation from internal compliance", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "domain-google-doc", subject: "Google Doc: salary adjustment", sender: "drive-share@gooogle-docs.net", clue: "Misspelled brand and sensitive lure", isThreat: true },
        { type: "REPORT_TILE", tile: "SUSPICIOUS_EMAIL", count: 9 }
      ]
    },
    {
      id: "data-breach-zone-001",
      title: "Encrypt or Lose It",
      world: "Cyber Nexus",
      topic: "Data Protection",
      levelNumber: 6,
      difficulty: "HARD",
      maxMoves: 4,
      chipCostOnFail: 1,
      xpReward: 280,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 4, timeLimitSec: 80 },
        { type: "SEQUENCE_STEP", id: "classify-data", position: 1, label: "Classify", detail: "Decide whether the file contains personal, financial, or confidential data." },
        { type: "SEQUENCE_STEP", id: "choose-approved-store", position: 2, label: "Store Safely", detail: "Move it to approved encrypted storage instead of personal apps." },
        { type: "SEQUENCE_STEP", id: "limit-sharing", position: 3, label: "Limit Access", detail: "Share only with the people who genuinely need it." },
        { type: "SEQUENCE_STEP", id: "verify-encryption", position: 4, label: "Verify", detail: "Confirm encryption and audit history before sending or archiving." },
        { type: "ORDER_PROTOCOL", tile: "DATA_FILE", count: 4 }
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
        { type: "SEQUENCE_STEP", id: "define-source", position: 1, label: "Source", detail: "Identify the trusted source network or user group first." },
        { type: "SEQUENCE_STEP", id: "set-destination", position: 2, label: "Destination", detail: "Specify the exact service or system that should be reached." },
        { type: "SEQUENCE_STEP", id: "least-access", position: 3, label: "Least Access", detail: "Allow only the required port, protocol, and time window." },
        { type: "SEQUENCE_STEP", id: "log-review", position: 4, label: "Log & Review", detail: "Enable logging and schedule a rule review after deployment." },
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
        { type: "TRIAGE_SCENARIO", id: "authority-dean-gift", subject: "Dean needs gift cards within 20 minutes", sender: "office-of-dean@instltution.edu", clue: "Authority pressure plus misspelled domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "authority-manager-policy", subject: "Department policy review meeting", sender: "manager@institution.edu", clue: "Normal internal meeting request", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "authority-ceo-bank", subject: "Confidential banking update for supplier", sender: "executive-office@institution-vip.com", clue: "Secrecy pressure and external domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "authority-it-audit", subject: "Approved access audit starts Monday", sender: "audit@institution.edu", clue: "Internal audit notice with no rushed action", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "authority-whatsapp", subject: "Move this request to WhatsApp now", sender: "director.office@campus-urgent.info", clue: "Pushes conversation outside approved channels", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "authority-hr-townhall", subject: "All-staff town hall reminder", sender: "hr@institution.edu", clue: "Expected sender and normal announcement", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "authority-vendor-exception", subject: "Approve vendor exception without review", sender: "procurement-lead@institution-approvals.co", clue: "Bypasses normal approval process", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "authority-security-test", subject: "Security drill starts at 14:00", sender: "security@institution.edu", clue: "Internal security sender and clear context", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "authority-marks-release", subject: "Release marks list to private address", sender: "registrar-office@instltution.edu", clue: "Sensitive data request from a lookalike domain", isThreat: true },
        { type: "REPORT_TILE", tile: "SUSPICIOUS_EMAIL", count: 10 }
      ]
    },
    {
      id: "zero-trust-gate-001",
      title: "Zero Trust Gate",
      world: "Cyber Nexus",
      topic: "Zero Trust",
      levelNumber: 9,
      difficulty: "ADVANCED",
      maxMoves: 4,
      chipCostOnFail: 1,
      xpReward: 440,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 4, timeLimitSec: 65 },
        { type: "SEQUENCE_STEP", id: "verify-user", position: 1, label: "Verify User", detail: "Check identity, MFA strength, and recent sign-in risk." },
        { type: "SEQUENCE_STEP", id: "verify-device", position: 2, label: "Verify Device", detail: "Confirm the device is managed, healthy, and encrypted." },
        { type: "SEQUENCE_STEP", id: "grant-minimum", position: 3, label: "Minimum Access", detail: "Grant the smallest access needed for this task." },
        { type: "SEQUENCE_STEP", id: "continuous-check", position: 4, label: "Keep Checking", detail: "Monitor behavior and revoke access when risk changes." },
        { type: "ORDER_PROTOCOL", tile: "MFA", count: 4 },
        { type: "MILESTONE_REWARD", reward: "POWER_MOVES_UNLOCKED" }
      ]
    },
    {
      id: "incident-command-001",
      title: "Incident Command Chain",
      world: "Cyber Nexus",
      topic: "Incident Response",
      levelNumber: 10,
      difficulty: "CRITICAL",
      maxMoves: 4,
      chipCostOnFail: 1,
      xpReward: 500,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 4, timeLimitSec: 55 },
        { type: "SEQUENCE_STEP", id: "contain", position: 1, label: "Contain", detail: "Disconnect affected access paths without destroying evidence." },
        { type: "SEQUENCE_STEP", id: "preserve", position: 2, label: "Preserve", detail: "Capture screenshots, headers, timestamps, and affected assets." },
        { type: "SEQUENCE_STEP", id: "report", position: 3, label: "Report", detail: "Escalate to the approved security contact immediately." },
        { type: "SEQUENCE_STEP", id: "recover", position: 4, label: "Recover", detail: "Reset credentials, patch gaps, and restore only trusted services." },
        { type: "ORDER_PROTOCOL", tile: "WARN", count: 4 }
      ]
    },
    {
      id: "finance-fraud-desk-001",
      title: "Finance Fraud Desk",
      world: "Cyber Nexus",
      topic: "Finance Phishing",
      levelNumber: 11,
      difficulty: "HARD",
      maxMoves: 9,
      chipCostOnFail: 1,
      xpReward: 360,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 7, timeLimitSec: 72, audienceRole: "Finance" },
        { type: "TRIAGE_SCENARIO", id: "finance-bank-change", subject: "Supplier banking details changed today", sender: "accounts@vendor-payments.co", clue: "Banking change from a non-approved supplier domain", isThreat: true, role: "Finance", coaching: "Verify supplier banking changes through the approved procurement channel." },
        { type: "TRIAGE_SCENARIO", id: "finance-po-confirmed", subject: "PO approved: stationery order", sender: "procurement@institution.edu", clue: "Internal procurement confirmation with no payment redirection", isThreat: false, role: "Finance" },
        { type: "TRIAGE_SCENARIO", id: "finance-ceo-urgent", subject: "Confidential transfer before 15:00", sender: "executive.office@institution-vip.com", clue: "Urgency, secrecy, and lookalike executive domain", isThreat: true, role: "Finance", coaching: "High-value payment requests need second-channel verification." },
        { type: "TRIAGE_SCENARIO", id: "finance-invoice-macro", subject: "Updated invoice attached - enable macros", sender: "billing@known-supplier.co.za", clue: "Macro-enabled invoice is a malware risk even when the supplier name looks familiar", isThreat: true, role: "Finance" },
        { type: "TRIAGE_SCENARIO", id: "finance-budget-review", subject: "Budget review pack uploaded", sender: "finance-office@institution.edu", clue: "Official finance sender using the approved portal", isThreat: false, role: "Finance" },
        { type: "TRIAGE_SCENARIO", id: "finance-payroll-form", subject: "Payroll audit: confirm staff banking sheet", sender: "audit-team@institution-audit.net", clue: "External lookalike domain asking for sensitive payroll data", isThreat: true, role: "Finance" },
        { type: "TRIAGE_SCENARIO", id: "finance-vendor-meeting", subject: "Vendor review meeting agenda", sender: "procurement@institution.edu", clue: "Normal meeting context from an internal department", isThreat: false, role: "Finance" },
        { type: "REPORT_TILE", tile: "SUSPICIOUS_EMAIL", count: 9 }
      ]
    },
    {
      id: "hr-intake-screen-001",
      title: "HR Intake Screen",
      world: "Cyber Nexus",
      topic: "HR Data Protection",
      levelNumber: 12,
      difficulty: "HARD",
      maxMoves: 9,
      chipCostOnFail: 1,
      xpReward: 370,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 7, timeLimitSec: 74, audienceRole: "HR" },
        { type: "TRIAGE_SCENARIO", id: "hr-cv-script", subject: "Application CV attached as .js file", sender: "candidate@outlook-mail.co", clue: "Executable attachment disguised as a CV", isThreat: true, role: "HR", coaching: "Applicant files should be opened only in approved formats and systems." },
        { type: "TRIAGE_SCENARIO", id: "hr-approved-candidate", subject: "Candidate interview confirmation", sender: "recruitment@institution.edu", clue: "Expected internal recruitment sender and calendar context", isThreat: false, role: "HR" },
        { type: "TRIAGE_SCENARIO", id: "hr-private-id-request", subject: "Send all ID copies to private mailbox", sender: "hr-director@instltution.edu", clue: "Personal data request from a misspelled domain", isThreat: true, role: "HR" },
        { type: "TRIAGE_SCENARIO", id: "hr-benefits-update", subject: "Benefits policy update published", sender: "people@institution.edu", clue: "Internal sender linking to approved HR portal", isThreat: false, role: "HR" },
        { type: "TRIAGE_SCENARIO", id: "hr-reference-rar", subject: "Reference checks packed in encrypted RAR", sender: "agency@talent-fast.net", clue: "Encrypted archive blocks normal scanning", isThreat: true, role: "HR" },
        { type: "TRIAGE_SCENARIO", id: "hr-training-roster", subject: "Training roster for onboarding", sender: "learning@institution.edu", clue: "Normal onboarding context and internal sender", isThreat: false, role: "HR" },
        { type: "TRIAGE_SCENARIO", id: "hr-payroll-correction", subject: "Correct employee tax numbers now", sender: "payroll@institution-forms.com", clue: "Sensitive staff data request from external lookalike", isThreat: true, role: "HR" },
        { type: "REPORT_TILE", tile: "DATA_FILE", count: 9 }
      ]
    },
    {
      id: "it-identity-reset-001",
      title: "IT Identity Reset",
      world: "Cyber Nexus",
      topic: "Access Control",
      levelNumber: 13,
      difficulty: "ADVANCED",
      maxMoves: 5,
      chipCostOnFail: 1,
      xpReward: 430,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 5, timeLimitSec: 70, audienceRole: "IT" },
        { type: "SEQUENCE_STEP", id: "verify-ticket", position: 1, label: "Verify Ticket", detail: "Confirm the reset came through the approved service desk queue." },
        { type: "SEQUENCE_STEP", id: "confirm-identity", position: 2, label: "Confirm Identity", detail: "Use the approved identity proofing method before touching credentials." },
        { type: "SEQUENCE_STEP", id: "check-device-risk", position: 3, label: "Check Device", detail: "Review device health, location, and recent sign-in risk." },
        { type: "SEQUENCE_STEP", id: "reset-with-mfa", position: 4, label: "Reset + MFA", detail: "Reset credentials and require MFA re-registration if risk is high." },
        { type: "SEQUENCE_STEP", id: "close-and-monitor", position: 5, label: "Monitor", detail: "Close the ticket with evidence and watch for follow-up alerts." },
        { type: "ORDER_PROTOCOL", tile: "MFA", count: 5 }
      ]
    },
    {
      id: "student-portal-watch-001",
      title: "Student Portal Watch",
      world: "Cyber Nexus",
      topic: "Student Phishing",
      levelNumber: 14,
      difficulty: "MEDIUM",
      maxMoves: 9,
      chipCostOnFail: 1,
      xpReward: 300,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 7, timeLimitSec: 78, audienceRole: "Students" },
        { type: "TRIAGE_SCENARIO", id: "student-results-portal", subject: "Final results released early", sender: "results@institution-portal.net", clue: "Fake results portal using an external domain", isThreat: true, role: "Students" },
        { type: "TRIAGE_SCENARIO", id: "student-library", subject: "Library book due tomorrow", sender: "library@institution.edu", clue: "Expected service notice from official domain", isThreat: false, role: "Students" },
        { type: "TRIAGE_SCENARIO", id: "student-bursary", subject: "Bursary payment needs bank confirmation", sender: "funding@campus-grants.info", clue: "Financial lure asking for banking details", isThreat: true, role: "Students" },
        { type: "TRIAGE_SCENARIO", id: "student-classroom", subject: "Assignment feedback available", sender: "no-reply@classroom.institution.edu", clue: "Approved learning subdomain and normal academic action", isThreat: false, role: "Students" },
        { type: "TRIAGE_SCENARIO", id: "student-qr-wifi", subject: "Scan QR to keep campus Wi-Fi", sender: "wifi-help@campus-access.co", clue: "Unverified QR flow threatening account loss", isThreat: true, role: "Students" },
        { type: "TRIAGE_SCENARIO", id: "student-security-training", subject: "CyberAw3h mission reminder", sender: "training@institution.edu", clue: "Internal training sender and expected content", isThreat: false, role: "Students" },
        { type: "TRIAGE_SCENARIO", id: "student-whatsapp-admin", subject: "Admin moved fee query to WhatsApp", sender: "fees-office@instltution.edu", clue: "Misspelled domain and move to unofficial channel", isThreat: true, role: "Students" },
        { type: "REPORT_TILE", tile: "SUSPICIOUS_EMAIL", count: 9 }
      ]
    },
    {
      id: "executive-pressure-room-001",
      title: "Executive Pressure Room",
      world: "Cyber Nexus",
      topic: "Executive Social Engineering",
      levelNumber: 15,
      difficulty: "CRITICAL",
      maxMoves: 8,
      chipCostOnFail: 1,
      xpReward: 520,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 7, timeLimitSec: 62, audienceRole: "Executives" },
        { type: "TRIAGE_SCENARIO", id: "exec-board-pack", subject: "Board pack uploaded to secure portal", sender: "governance@institution.edu", clue: "Expected governance sender and approved portal", isThreat: false, role: "Executives" },
        { type: "TRIAGE_SCENARIO", id: "exec-supplier-exception", subject: "Approve supplier exception in private", sender: "procurement-chair@institution-approvals.co", clue: "Bypasses normal approval with external lookalike domain", isThreat: true, role: "Executives" },
        { type: "TRIAGE_SCENARIO", id: "exec-media-request", subject: "Media office briefing at 11:00", sender: "communications@institution.edu", clue: "Normal internal communications request", isThreat: false, role: "Executives" },
        { type: "TRIAGE_SCENARIO", id: "exec-legal-secrecy", subject: "Legal settlement: do not tell IT", sender: "legal-office@institution-securemail.com", clue: "Secrecy pressure and external securemail domain", isThreat: true, role: "Executives" },
        { type: "TRIAGE_SCENARIO", id: "exec-travel-vip", subject: "VIP travel profile expired", sender: "travel-desk@institution.travel-help.net", clue: "Credential lure through a third-party lookalike", isThreat: true, role: "Executives" },
        { type: "TRIAGE_SCENARIO", id: "exec-audit-confirm", subject: "Audit committee minutes approved", sender: "audit@institution.edu", clue: "Internal audit sender and normal governance context", isThreat: false, role: "Executives" },
        { type: "TRIAGE_SCENARIO", id: "exec-gift-card", subject: "Need gift cards for visiting delegates", sender: "vc.office@instltution.edu", clue: "Gift-card request plus misspelled institution domain", isThreat: true, role: "Executives" },
        { type: "REPORT_TILE", tile: "SUSPICIOUS_EMAIL", count: 8 }
      ]
    }
  ];

  await cleanupRemovedMatchSymbolGameStages();
  await cleanupDuplicatePlatformGameStages();
  await preparePlatformGameStageReorder(gameStages.map((stage) => stage.id));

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

  const campaignStart = new Date();
  const campaignDue = new Date(campaignStart.getTime() + 14 * 24 * 60 * 60 * 1000);

  for (const path of departmentLearningPaths) {
    const module = departmentModulesByKey.get(path.key);
    const department = departmentsByName.get(path.departmentName);

    if (!module || !department) continue;

    const existingCampaign = await prisma.campaign.findFirst({
      where: {
        tenantId: tenant.id,
        name: path.campaignName
      }
    });
    const campaign = existingCampaign
      ? await prisma.campaign.update({
          where: { id: existingCampaign.id },
          data: {
            contentModuleId: module.id,
            description: `${path.departmentName} learning path: ${path.summary}`,
            status: CampaignStatus.ACTIVE,
            startDate: campaignStart,
            dueDate: campaignDue,
            audienceDepartmentId: department.id,
            audienceRole: null,
            audienceCategory: null
          }
        })
      : await prisma.campaign.create({
          data: {
            tenantId: tenant.id,
            contentModuleId: module.id,
            name: path.campaignName,
            description: `${path.departmentName} learning path: ${path.summary}`,
            status: CampaignStatus.ACTIVE,
            startDate: campaignStart,
            dueDate: campaignDue,
            audienceDepartmentId: department.id
          }
        });

    const departmentUsers = await prisma.user.findMany({
      where: {
        tenantId: tenant.id,
        status: UserStatus.ACTIVE,
        departmentId: department.id
      },
      select: { id: true }
    });

    await prisma.campaignAssignment.createMany({
      data: departmentUsers.map((user) => ({
        tenantId: tenant.id,
        campaignId: campaign.id,
        userId: user.id
      })),
      skipDuplicates: true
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

async function preparePlatformGameStageReorder(stageIds: string[]) {
  for (const [index, id] of stageIds.entries()) {
    await prisma.gameStage.updateMany({
      where: {
        id,
        tenantId: null,
        isPlatform: true
      },
      data: {
        levelNumber: -1000 - index
      }
    });
  }
}

async function cleanupDuplicatePlatformGameStages() {
  await prisma.$executeRaw`
    WITH ranked_platform_stages AS (
      SELECT
        id,
        row_number() OVER (
          PARTITION BY world, "levelNumber"
          ORDER BY
            CASE
              WHEN id IN (
                'password-fortress-001',
                'password-fortress-002',
                'phishing-bay-001',
                'phishing-bay-002',
                'malware-mines-001',
                'data-breach-zone-001',
                'firewall-forge-001',
                'social-engineering-001',
                'cloud-vault-001',
                'zero-trust-gate-001',
                'incident-command-001',
                'breach-storm-001'
              ) THEN 0
              ELSE 1
            END,
            "createdAt",
            id
        ) AS rank
      FROM "GameStage"
      WHERE "tenantId" IS NULL AND "isPlatform" = true
    )
    DELETE FROM "GameStage"
    WHERE id IN (
      SELECT id
      FROM ranked_platform_stages
      WHERE rank > 1
    )
  `;
}

async function cleanupRemovedMatchSymbolGameStages() {
  await prisma.$executeRaw`
    WITH match_symbol_stages AS (
      SELECT id
      FROM "GameStage"
      WHERE objectives @> '[{"mode":"MATCH3"}]'::jsonb
    )
    UPDATE "GameSession"
    SET "stageId" = NULL
    WHERE "stageId" IN (SELECT id FROM match_symbol_stages)
  `;

  await prisma.$executeRaw`
    WITH match_symbol_stages AS (
      SELECT id
      FROM "GameStage"
      WHERE objectives @> '[{"mode":"MATCH3"}]'::jsonb
    )
    UPDATE "GameTelemetryEvent"
    SET "stageId" = NULL
    WHERE "stageId" IN (SELECT id FROM match_symbol_stages)
  `;

  await prisma.$executeRaw`
    DELETE FROM "GameStage"
    WHERE objectives @> '[{"mode":"MATCH3"}]'::jsonb
  `;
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

function awarenessQuiz({
  topic,
  riskTag,
  scenario,
  safeAction,
  unsafeAction,
  evidence,
  improvement
}: {
  topic: string;
  riskTag: string;
  scenario: string;
  safeAction: string;
  unsafeAction: string;
  evidence: string;
  improvement: string;
}) {
  return [
    {
      topic,
      riskTag,
      prompt: `${scenario} What is the safest first action?`,
      options: [
        { id: "a", text: unsafeAction },
        { id: "b", text: safeAction },
        { id: "c", text: "Forward it to a few colleagues and wait for a majority opinion." },
        { id: "d", text: "Ignore it permanently without saving or reporting any details." }
      ],
      correctOptionId: "b",
      explanation: `The safest response is to slow down and follow the approved process. ${safeAction}`
    },
    {
      topic,
      riskTag,
      prompt: `Which evidence should be captured or considered for this ${topic.toLowerCase()} event?`,
      options: [
        { id: "a", text: "Only the user's opinion about whether it felt suspicious." },
        { id: "b", text: `The important signals: ${evidence}.` },
        { id: "c", text: "Only screenshots, because timing and source details do not matter." },
        { id: "d", text: "No evidence is needed unless the incident is already public." }
      ],
      correctOptionId: "b",
      explanation: "Useful evidence helps security teams connect patterns and respond before a small signal becomes a wider incident."
    },
    {
      topic,
      riskTag,
      prompt: `If a learner repeatedly struggles with ${riskTag}, what should CyberAw3h do next?`,
      options: [
        { id: "a", text: "Do nothing because every learner should receive identical follow-up." },
        { id: "b", text: `${improvement}.` },
        { id: "c", text: "Mark the account compromised without any review or supporting evidence." },
        { id: "d", text: "Remove the learner from future awareness campaigns." }
      ],
      correctOptionId: "b",
      explanation: "Adaptive awareness uses quiz, simulation, and game evidence to recommend the next useful learning action."
    }
  ];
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
