import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import { Pool } from "pg";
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

const pool = new Pool({ connectionString: databaseUrl });
const prisma = new PrismaClient({
  adapter: new PrismaPg(pool)
});
const includeLegacyDemoEvidence = process.env.SEED_LEGACY_DEMO_EVIDENCE === "true";

// The scripted demo evidence was authored around late May 2026. Shift it so the newest event lands
// yesterday, keeping dashboards looking current whenever the demo data is seeded.
const legacyEvidenceAnchor = Date.parse("2026-05-25T16:00:00.000Z");
function demoDate(iso: string) {
  return new Date(Date.parse(iso) + (Date.now() - 24 * 60 * 60 * 1000 - legacyEvidenceAnchor));
}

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
      body:
        "Phishing messages work by creating pressure: a deadline, a threat, or a reward that pushes you to act " +
        "before you think. The message might claim your account will be suspended, a package is stuck, or a " +
        "colleague urgently needs a favor. That sense of urgency is the first warning sign, not a reason to " +
        "hurry.\n\n" +
        "Before clicking anything, check the sender address itself, not just the display name. A message that " +
        "looks like it's from IT Support or a manager can still come from a lookalike domain with a single " +
        "character changed. Hover over any link (without clicking) to see where it actually leads — if the " +
        "destination doesn't match the text or the organisation it claims to be from, that's a red flag.\n\n" +
        "Unexpected attachments are just as risky as links, especially file types like .zip, .exe, or macro-" +
        "enabled documents you weren't expecting. If a message asks you to log in, enter a password, or " +
        "approve a payment, go directly to the official site or app yourself instead of using the link " +
        "provided — legitimate organisations don't need you to click through their email to verify your " +
        "identity.\n\n" +
        "If something looks off, don't reply to the sender and don't forward it to coworkers to ask if it's " +
        "real. Use your organisation's official Report Phishing button or process instead. Reporting early " +
        "protects everyone else who might receive the same message, and it's never the wrong call — when in " +
        "doubt, report it.",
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
      body:
        "Most account takeovers don't happen because someone guessed a password character by character — they " +
        "happen because a password was reused somewhere else that later got breached, or because it was short " +
        "enough to crack quickly. The fix isn't a more complicated password you have to remember; it's a " +
        "longer, unique one for every account, ideally generated and stored by a password manager so you never " +
        "have to reuse or memorise them.\n\n" +
        "A password manager also protects you from a common trick: phishing sites that look identical to the " +
        "real login page. A password manager won't autofill your credentials on a lookalike domain, because it " +
        "checks the exact site address — you as a human might not notice the difference, but the manager will.\n\n" +
        "Multi-factor authentication (MFA) is the second layer that matters most. Even if a password does leak, " +
        "MFA means a stolen password alone isn't enough to get in. Turn it on for email, banking, and any work " +
        "account that offers it, and prefer an authenticator app or hardware key over SMS codes where you have " +
        "the choice, since text messages can be intercepted more easily.\n\n" +
        "One important habit: if you ever get an MFA prompt you didn't trigger yourself, that's a signal someone " +
        "else has your password and is trying to get in. Don't approve it to make the notification stop — deny " +
        "it, change that password immediately, and report the attempt.",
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
    },
    {
      title: "CISA Ransomware Prevention and Recovery Basics",
      topic: "Ransomware",
      summary:
        "Explains how ransomware enters through email, drive-by downloads, and unpatched systems, and how backups, patching, and isolation limit damage before and after an attack.",
      contentType: ContentType.MODULE,
      difficulty: "INTERMEDIATE",
      estimatedMinutes: 13,
      targetCategories: [
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.IT_STAFF,
        InstitutionCategory.MANAGEMENT,
        InstitutionCategory.EXECUTIVE
      ],
      riskTags: [
        "ransomware",
        "backup",
        "isolation",
        "patching",
        "role:all-staff",
        "awareness-level:intermediate",
        "visual:ransomware-lock",
        "source:CISA",
        "sourceUrl:https://www.cisa.gov/stopransomware"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Ransomware",
        riskTag: "ransomware",
        scenario:
          "A laptop shows a full-screen message demanding payment to restore encrypted files.",
        safeAction: "Disconnect the device from the network immediately, do not pay, and escalate to IT.",
        unsafeAction: "Pay the ransom quickly to retrieve access before anyone notices.",
        evidence: "disconnection time, affected files, network connections, and backup recency",
        improvement: "recommend ransomware simulation and a backup-verification practice task"
      })
    },
    {
      title: "NCSC Secure Remote Work Essentials",
      topic: "Remote Work Security",
      summary:
        "Covers VPN usage, securing home networks, avoiding shoulder-surfing on video calls, locking screens, and handling sensitive documents outside the office.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 11,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.MANAGEMENT,
        InstitutionCategory.EXECUTIVE
      ],
      riskTags: [
        "remote work",
        "vpn",
        "home network",
        "screen lock",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:remote-work-shield",
        "source:NCSC UK",
        "sourceUrl:https://www.ncsc.gov.uk/collection/home-working"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Remote Work Security",
        riskTag: "remote work",
        scenario:
          "A staff member takes a work call from a cafe and shares their screen over a public Wi-Fi connection.",
        safeAction: "Use the approved VPN, find a private spot, and avoid displaying sensitive data on screen.",
        unsafeAction: "Continue the call because the cafe looks quiet and the Wi-Fi is fast.",
        evidence: "network type, screen exposure, VPN status, and call participants",
        improvement: "assign a remote-work safety module and a screen-lock habit challenge"
      })
    },
    {
      title: "SANS Dangerous Email Attachments and Links",
      topic: "Email Security",
      summary:
        "Trains users to pause before opening attachments, hover to inspect links, verify sender identity, and report suspected malicious email before forwarding it.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 8,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.MANAGEMENT
      ],
      riskTags: [
        "email security",
        "attachments",
        "link inspection",
        "sender verification",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:email-danger",
        "source:SANS Institute",
        "sourceUrl:https://www.sans.org/newsletters/ouch/"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Email Security",
        riskTag: "attachments",
        scenario:
          "An email arrives from a known colleague asking to open a shared invoice attached as a macro-enabled document.",
        safeAction: "Verify the request by calling the colleague directly and avoid enabling macros.",
        unsafeAction: "Open and enable the macros because it came from a known email address.",
        evidence: "sender identity, attachment type, macro request, and email context",
        improvement: "recommend email-attachment awareness and an Office macro-safety scenario"
      })
    },
    {
      title: "CISA USB Drive and Physical Security Awareness",
      topic: "Physical Security",
      summary:
        "Highlights the danger of unverified USB drives, tailgating into secure areas, unattended devices, and visible sensitive documents in shared or public spaces.",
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
        "physical security",
        "usb",
        "tailgating",
        "clean desk",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:usb-danger",
        "source:CISA",
        "sourceUrl:https://www.cisa.gov/sites/default/files/publications/CISA_MS-ISAC_Ransomware_Guide_S508C.pdf"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Physical Security",
        riskTag: "usb",
        scenario:
          "A branded USB drive is found in a car park near the office and handed to a staff member.",
        safeAction: "Hand the drive to IT without plugging it in, as it may be a baiting attack.",
        unsafeAction: "Plug it in quickly to find an owner label before someone else picks it up.",
        evidence: "origin, device type, who found it, and whether it was plugged in",
        improvement: "recommend a USB baiting scenario and physical access awareness refresher"
      })
    },
    {
      title: "AI-Generated Threats: Deepfakes and Voice Cloning",
      topic: "AI-Powered Attacks",
      summary:
        "Explains how attackers use AI to create convincing impersonations via voice calls, video, or written messages, and how users can verify requests that feel wrong even when they look real.",
      contentType: ContentType.MODULE,
      difficulty: "INTERMEDIATE",
      estimatedMinutes: 12,
      targetCategories: [
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.MANAGEMENT,
        InstitutionCategory.EXECUTIVE,
        InstitutionCategory.IT_STAFF
      ],
      riskTags: [
        "deepfake",
        "voice cloning",
        "ai threats",
        "verification",
        "role:managers",
        "awareness-level:intermediate",
        "visual:ai-threat",
        "source:NCSC UK",
        "sourceUrl:https://www.ncsc.gov.uk/blog-post/chatgpt-and-large-language-models-whats-the-risk"
      ],
      quizQuestions: awarenessQuiz({
        topic: "AI-Powered Attacks",
        riskTag: "deepfake",
        scenario:
          "An executive receives a video call from someone who looks and sounds exactly like the CEO, requesting an urgent wire transfer.",
        safeAction: "End the call and verify through a known direct number before any action is taken.",
        unsafeAction: "Proceed because the face and voice are convincing and the request is urgent.",
        evidence: "call origin, visual artifacts, unusual request type, and verification via known channel",
        improvement: "recommend an AI threat awareness module and an executive social-engineering simulation"
      })
    },
    {
      title: "NCSC Cloud Storage Safety and Oversharing",
      topic: "Cloud Security",
      summary:
        "Covers least-privilege sharing in cloud platforms, dangers of public link sharing, reviewing who has access to sensitive folders, and safely offboarding departing users.",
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
        "cloud security",
        "oversharing",
        "least privilege",
        "access control",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:cloud-shield",
        "source:NCSC UK",
        "sourceUrl:https://www.ncsc.gov.uk/collection/cloud"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Cloud Security",
        riskTag: "oversharing",
        scenario:
          "A staff member creates a public share link for a folder containing student or client records to make it easy to send.",
        safeAction: "Share with specific named individuals only, using the minimum permission needed.",
        unsafeAction: "Use the public link because it is faster and the folder name is vague.",
        evidence: "share link type, folder contents, recipient list, and permission level",
        improvement: "recommend a cloud-sharing safety check and folder-access review task"
      })
    },
    {
      title: "SANS Mobile Device Security for Business Users",
      topic: "Mobile Security",
      summary:
        "Addresses app permissions, unmanaged device risks, lost or stolen device response, screen lock habits, and avoiding sensitive work on personal or rooted devices.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 9,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.MANAGEMENT
      ],
      riskTags: [
        "mobile security",
        "byod",
        "screen lock",
        "app permissions",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:mobile-lock",
        "source:SANS Institute",
        "sourceUrl:https://www.sans.org/newsletters/ouch/mobile-device-security/"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Mobile Security",
        riskTag: "mobile security",
        scenario:
          "A staff member uses their personal phone for work email and the device has no screen lock set.",
        safeAction: "Enable a strong screen lock and enroll the device through the approved MDM process.",
        unsafeAction: "Leave it as-is because the phone is always in their possession.",
        evidence: "screen lock status, device management enrollment, app permissions, and work data access",
        improvement: "recommend mobile-security awareness and MDM enrollment verification"
      })
    },
    {
      title: "CISA Supply Chain Risk for Non-Technical Staff",
      topic: "Supply Chain Security",
      summary:
        "Helps non-technical users understand that trusted software, vendors, and service providers can be compromised, and what to do when a supplier reports a breach or pushes an unexpected update.",
      contentType: ContentType.MODULE,
      difficulty: "INTERMEDIATE",
      estimatedMinutes: 11,
      targetCategories: [
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.IT_STAFF,
        InstitutionCategory.MANAGEMENT,
        InstitutionCategory.EXECUTIVE
      ],
      riskTags: [
        "supply chain",
        "third-party risk",
        "vendor security",
        "software updates",
        "role:operations",
        "awareness-level:intermediate",
        "visual:supply-chain",
        "source:CISA",
        "sourceUrl:https://www.cisa.gov/supply-chain-security"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Supply Chain Security",
        riskTag: "supply chain",
        scenario:
          "A staff member receives notification that a widely-used payroll software provider has suffered a breach and recommends an immediate update.",
        safeAction: "Verify the notification through the official vendor channel before applying any update.",
        unsafeAction: "Apply the update immediately from the email link because the vendor is trusted.",
        evidence: "official vendor communication, update source, urgency indicators, and IT approval",
        improvement: "recommend a supply-chain awareness session and a vendor verification practice"
      })
    },
    {
      title: "NCSC Recognising Insider Threats",
      topic: "Insider Threats",
      summary:
        "Covers the warning signs of both malicious and accidental insider risk, the role of access control, monitoring ethics, and how to raise concerns without creating a culture of suspicion.",
      contentType: ContentType.MODULE,
      difficulty: "INTERMEDIATE",
      estimatedMinutes: 14,
      targetCategories: [
        InstitutionCategory.IT_STAFF,
        InstitutionCategory.MANAGEMENT,
        InstitutionCategory.EXECUTIVE,
        InstitutionCategory.EXTERNAL_AUDITOR
      ],
      riskTags: [
        "insider threat",
        "access control",
        "whistleblowing",
        "anomalous behavior",
        "role:managers",
        "awareness-level:intermediate",
        "visual:insider-risk",
        "source:NCSC UK",
        "sourceUrl:https://www.ncsc.gov.uk/collection/insider-risk"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Insider Threats",
        riskTag: "insider threat",
        scenario:
          "A staff member who recently resigned is observed downloading large volumes of customer data late at night.",
        safeAction: "Report the anomalous activity to IT and HR immediately and preserve relevant logs.",
        unsafeAction: "Assume it is a personal project and avoid raising a concern that might embarrass a colleague.",
        evidence: "data volume, time of access, account status, and business justification",
        improvement: "recommend insider-threat awareness and anomalous-access monitoring practice"
      })
    },
    {
      title: "NIST Zero Trust Principles for Everyday Users",
      topic: "Zero Trust Security",
      summary:
        "Introduces the zero-trust mindset in plain language: never assume a network is safe, always verify identity, limit access to what is needed, and report anything unexpected.",
      contentType: ContentType.MODULE,
      difficulty: "ADVANCED",
      estimatedMinutes: 15,
      targetCategories: [
        InstitutionCategory.IT_STAFF,
        InstitutionCategory.MANAGEMENT,
        InstitutionCategory.EXECUTIVE
      ],
      riskTags: [
        "zero trust",
        "least privilege",
        "identity verification",
        "network security",
        "role:it-managers",
        "awareness-level:advanced",
        "visual:zero-trust-grid",
        "source:NIST",
        "sourceUrl:https://www.nist.gov/publications/zero-trust-architecture"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Zero Trust Security",
        riskTag: "zero trust",
        scenario:
          "A manager believes their department's internal network is safe so they reuse the same password for multiple systems.",
        safeAction: "Use unique credentials and MFA for every system regardless of network location.",
        unsafeAction: "Reuse passwords internally because the internal network is protected by a firewall.",
        evidence: "password uniqueness, MFA status, network assumptions, and access scope",
        improvement: "recommend a zero-trust principles brief and an identity-security challenge"
      })
    },
    {
      title: "Safe Online Charity Donations",
      topic: "Online Scams",
      summary:
        "Many genuine charities accept online donations, but scammers create fake fundraisers to steal money and personal details. This module shows you how to check a charity is real before donating and what warning signs to watch for.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 8,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.MANAGEMENT
      ],
      riskTags: [
        "online scams",
        "charity fraud",
        "donation safety",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:scam-shield",
        "source:FTC",
        "sourceUrl:https://www.ftc.gov/news-events/topics/charity-fraud"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Online Scams",
        riskTag: "charity fraud",
        scenario:
          "You receive a message asking you to donate via wire transfer to help victims of a recent disaster. The charity name sounds familiar.",
        safeAction: "Search for the official charity website directly and donate only through their verified page.",
        unsafeAction: "Send the wire transfer quickly because disasters require fast action.",
        evidence: "charity registration, domain name, payment method, and urgency pressure",
        improvement: "recommend a scam-recognition quiz and a charity verification practice"
      })
    },
    {
      title: "Staying Safe While Shopping Online",
      topic: "Online Shopping Safety",
      summary:
        "Online shopping is convenient, but fake stores, counterfeit goods, and payment skimmers can cost you money and your personal details. This module walks you through quick checks before you buy anything online.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 9,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF
      ],
      riskTags: [
        "online shopping",
        "payment security",
        "fake stores",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:shopping-safe",
        "source:NCSC UK",
        "sourceUrl:https://www.ncsc.gov.uk/guidance/shopping-online-securely"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Online Shopping Safety",
        riskTag: "online shopping",
        scenario:
          "You find a website selling branded shoes at 80% off with no reviews, an unusual domain, and only wire transfer as the payment option.",
        safeAction: "Close the page — the low price, unusual domain, and limited payment options are red flags.",
        unsafeAction: "Pay quickly because the deal might disappear before you can check.",
        evidence: "website domain, seller reviews, payment options, and price plausibility",
        improvement: "recommend an online-shopping safety brief and a spot-the-fake-store exercise"
      })
    },
    {
      title: "Public Wi-Fi: What You Share Without Knowing",
      topic: "Public Wi-Fi Dangers",
      summary:
        "Coffee shops, airports, and hotels offer free Wi-Fi, but unsecured networks let attackers intercept your data or create fake hotspots. This module explains how to stay protected when working or browsing on the go.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 8,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.MANAGEMENT
      ],
      riskTags: [
        "public wifi",
        "network security",
        "vpn",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:wifi-danger",
        "source:CISA",
        "sourceUrl:https://www.cisa.gov/news-events/news/securing-network-infrastructure-devices"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Public Wi-Fi Dangers",
        riskTag: "public wifi",
        scenario:
          "You are at an airport and connect to a network called 'Free Airport WiFi' to check your work email before a flight.",
        safeAction: "Use your phone's mobile data or an approved VPN before accessing any work systems.",
        unsafeAction: "Connect and log in quickly because you only need to check one email.",
        evidence: "network name verification, VPN status, data type accessed, and time on network",
        improvement: "recommend a public-Wi-Fi awareness reminder and a VPN setup guide"
      })
    },
    {
      title: "Your Home Router: The Door You Forgot to Lock",
      topic: "Home Network Security",
      summary:
        "Most people never change the default password on their home router, giving attackers easy access to every device on the network. This module shows you four simple steps to secure your home network in under 10 minutes.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 7,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF
      ],
      riskTags: [
        "home network",
        "router security",
        "default credentials",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:home-network",
        "source:NCSC UK",
        "sourceUrl:https://www.ncsc.gov.uk/guidance/home-working-security"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Home Network Security",
        riskTag: "router security",
        scenario:
          "A colleague works from home and discovers their router still uses the factory default username and password that came in the box.",
        safeAction: "Log into the router settings, change the admin password to a strong unique one, and update the firmware.",
        unsafeAction: "Leave it because the router is in the house and no one can access it from outside.",
        evidence: "default credentials, firmware version, connected device list, and remote access settings",
        improvement: "recommend a home-network security checklist and a router-hardening guide"
      })
    },
    {
      title: "Spotting a Fake Website Before It Spots You",
      topic: "Fake Websites",
      summary:
        "Attackers build convincing copies of banking, shopping, and government websites to steal login details and payment information. This module shows you the visual and URL clues that reveal a website is fake.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 8,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.MANAGEMENT
      ],
      riskTags: [
        "fake websites",
        "url inspection",
        "browser security",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:web-fake",
        "source:CISA",
        "sourceUrl:https://www.cisa.gov/secure-our-world"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Fake Websites",
        riskTag: "fake websites",
        scenario:
          "You click a search result for your bank and reach a site that looks identical but the URL shows 'securebank-login.xyz' instead of your bank's real domain.",
        safeAction: "Close the tab, type your bank's real address directly into the browser, and report the fake site.",
        unsafeAction: "Log in anyway because the page looks exactly like the real banking site.",
        evidence: "URL domain, SSL certificate owner, page spelling errors, and how you arrived",
        improvement: "recommend a URL-inspection exercise and a fake-login-page simulation"
      })
    },
    {
      title: "Social Media: What You Post Can Be Used Against You",
      topic: "Social Media Safety",
      summary:
        "Oversharing on social media gives attackers the information they need to impersonate you, reset your passwords, or trick your contacts. This module explains what to keep private and how to review your settings.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 9,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF
      ],
      riskTags: [
        "social media",
        "oversharing",
        "privacy settings",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:social-risk",
        "source:NCSC UK",
        "sourceUrl:https://www.ncsc.gov.uk/guidance/social-media-personal-information"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Social Media Safety",
        riskTag: "oversharing",
        scenario:
          "A student posts photos of their new workplace ID badge, office location, and first-day schedule on Instagram.",
        safeAction: "Remove or blur the sensitive details before posting and review who can see your profile.",
        unsafeAction: "Post freely because it is just for friends and family.",
        evidence: "badge numbers, location data, schedule details, and public profile visibility",
        improvement: "recommend a social-media privacy settings review and an oversharing awareness brief"
      })
    },
    {
      title: "Online Gaming and the Scams That Come With It",
      topic: "Gaming Security",
      summary:
        "Online games are targeted by scammers offering free currency, cheat tools, and account upgrades that are designed to steal your credentials and payment details. This module covers the most common gaming scams and how to avoid them.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 8,
      targetCategories: [
        InstitutionCategory.STUDENT
      ],
      riskTags: [
        "gaming security",
        "account hijacking",
        "free offers",
        "role:students",
        "awareness-level:foundational",
        "visual:gaming-risk",
        "source:SANS Institute",
        "sourceUrl:https://www.sans.org/newsletters/ouch/"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Gaming Security",
        riskTag: "account hijacking",
        scenario:
          "A pop-up in your favourite game offers 10,000 free coins if you enter your username and password on an unofficial site.",
        safeAction: "Close the pop-up — no legitimate game gives away currency in exchange for your password.",
        unsafeAction: "Enter your credentials quickly before the offer expires.",
        evidence: "unofficial site, login request, offer too good to be true, and account history after entry",
        improvement: "recommend a gaming-scam awareness module and a credential-safety reminder"
      })
    },
    {
      title: "Protecting Your Identity Online",
      topic: "Identity Protection",
      summary:
        "Identity theft happens when someone uses your personal information to open accounts, get loans, or commit crimes in your name. This module walks through simple habits that make your identity much harder to steal.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 11,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.MANAGEMENT
      ],
      riskTags: [
        "identity theft",
        "personal information",
        "data protection",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:identity-lock",
        "source:FTC",
        "sourceUrl:https://consumer.ftc.gov/features/identity-theft"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Identity Protection",
        riskTag: "identity theft",
        scenario:
          "Someone phones claiming to be your bank and asks you to confirm your ID number, account number, and the last four digits of your card to 'verify your identity.'",
        safeAction: "Hang up and call your bank directly using the number on your card or their official website.",
        unsafeAction: "Provide the details because the caller already knows your name and bank.",
        evidence: "call origin, information requested, how caller knew your name, and callback option",
        improvement: "recommend an identity-protection brief and a social-engineering call simulation"
      })
    },
    {
      title: "Two-Factor Authentication: Your Second Line of Defence",
      topic: "Two-Factor Authentication",
      summary:
        "Two-factor authentication (2FA) means attackers need more than just your password to access your accounts. This practical module shows how to enable 2FA on the apps and services you use every day.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 8,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.MANAGEMENT
      ],
      riskTags: [
        "two-factor authentication",
        "account security",
        "mfa",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:mfa-shield",
        "source:CISA Secure Our World",
        "sourceUrl:https://www.cisa.gov/secure-our-world/turn-mfa"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Two-Factor Authentication",
        riskTag: "two-factor authentication",
        scenario:
          "A colleague says they skipped setting up 2FA on their work account because it adds 10 extra seconds each login.",
        safeAction: "Explain that 2FA blocks over 99% of automated account attacks even if the password is stolen.",
        unsafeAction: "Agree — a strong password is enough and 2FA is only for IT people.",
        evidence: "2FA method, account type, password strength, and recent login attempts",
        improvement: "recommend a 2FA setup walkthrough and an account-security challenge"
      })
    },
    {
      title: "Tech Support Scams: When 'Help' Is the Threat",
      topic: "Tech Support Scams",
      summary:
        "Scammers call or send pop-ups pretending to be Microsoft, Apple, or your IT team to get remote access to your device. Once in, they install malware or demand payment. This module teaches you to recognise and report tech support scams.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 8,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.MANAGEMENT
      ],
      riskTags: [
        "tech support scam",
        "remote access",
        "pop-up fraud",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:tech-scam",
        "source:FTC",
        "sourceUrl:https://consumer.ftc.gov/articles/how-avoid-tech-support-scams"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Tech Support Scams",
        riskTag: "tech support scam",
        scenario:
          "A pop-up fills your screen showing a Microsoft logo and a phone number, warning that your computer has a virus and you must call immediately.",
        safeAction: "Close the browser or restart the computer, then contact your actual IT support team.",
        unsafeAction: "Call the number immediately because the pop-up shows official-looking logos.",
        evidence: "pop-up origin, phone number domain, remote-access request, and payment demand",
        improvement: "recommend a tech-support-scam recognition brief and a fake-pop-up simulation"
      })
    },
    {
      title: "Safe Online Banking Habits",
      topic: "Online Banking Safety",
      summary:
        "Banking online is safe when you take a few precautions, but fake banking sites, SIM swaps, and session hijacking can empty your account. This module covers five habits that protect your finances online.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 9,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.MANAGEMENT
      ],
      riskTags: [
        "online banking",
        "financial security",
        "sim swap",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:banking-safe",
        "source:SANS Institute",
        "sourceUrl:https://www.sans.org/newsletters/ouch/"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Online Banking Safety",
        riskTag: "online banking",
        scenario:
          "You receive an SMS from your bank with a one-time code even though you have not tried to log in.",
        safeAction: "Do not enter the code anywhere, call your bank directly, and change your password immediately.",
        unsafeAction: "Enter the code to see what happens, then change the password later.",
        evidence: "OTP origin, login attempt history, recent SIM or account changes, and bank notification",
        improvement: "recommend an online-banking safety brief and a credential-protection game mission"
      })
    },
    {
      title: "Cryptocurrency and Investment Scams",
      topic: "Cryptocurrency Scams",
      summary:
        "Crypto and high-return investment scams have cost millions of people their savings. This module explains how 'guaranteed returns,' fake celebrity endorsements, and pig-butchering schemes work so you can spot them before you lose anything.",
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
        "cryptocurrency",
        "investment scam",
        "pig butchering",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:crypto-scam",
        "source:FTC",
        "sourceUrl:https://consumer.ftc.gov/articles/what-know-about-cryptocurrency-and-scams"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Cryptocurrency Scams",
        riskTag: "investment scam",
        scenario:
          "A contact you met online three months ago encourages you to invest in a crypto platform they use. They show you screenshots of huge profits.",
        safeAction: "Stop and research the platform independently through official financial regulators before sending any money.",
        unsafeAction: "Invest a small amount first to test it and then invest more once you see the profit.",
        evidence: "platform registration, contact origin, withdrawal restrictions, and regulator database check",
        improvement: "recommend a financial-scam awareness module and a relationship-building scam scenario"
      })
    },
    {
      title: "Disaster and Emergency Cyber Scams",
      topic: "Disaster Scams",
      summary:
        "After floods, fires, pandemics, and other crises, scammers launch fake donation drives, government relief scams, and emergency supply fraud. This module helps you stay cautious without losing the ability to give and receive genuine help.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 8,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.MANAGEMENT
      ],
      riskTags: [
        "disaster scams",
        "emergency fraud",
        "impersonation",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:disaster-scam",
        "source:FTC",
        "sourceUrl:https://consumer.ftc.gov/features/scam-alerts"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Disaster Scams",
        riskTag: "disaster scams",
        scenario:
          "A social media page advertises government flood relief funding and asks you to submit your ID number and bank account to receive payment.",
        safeAction: "Ignore the page and check the official government website or call the helpline instead.",
        unsafeAction: "Submit the details quickly because the relief period may expire.",
        evidence: "official government domain, information requested, payment method, and page creation date",
        improvement: "recommend a disaster-scam awareness module and a government-impersonation scenario"
      })
    },
    {
      title: "Tax Season Scams: Protecting Your Refund",
      topic: "Tax Scams",
      summary:
        "Scammers impersonate tax authorities to steal refunds, demand immediate payments, or collect personal information during tax season. This module explains what real tax authorities will and will never do.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 8,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.MANAGEMENT
      ],
      riskTags: [
        "tax scam",
        "government impersonation",
        "financial fraud",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:tax-scam",
        "source:SANS Institute",
        "sourceUrl:https://www.sans.org/newsletters/ouch/"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Tax Scams",
        riskTag: "tax scam",
        scenario:
          "You receive a call threatening immediate arrest unless you pay a tax debt using gift cards within the hour.",
        safeAction: "Hang up — tax authorities never demand gift card payments or threaten immediate arrest by phone.",
        unsafeAction: "Buy the gift cards to avoid arrest and sort out the dispute later.",
        evidence: "payment method demanded, urgency level, official communication channel, and debt verification",
        improvement: "recommend a tax-scam awareness brief and a government-call-verification practice"
      })
    },
    {
      title: "Online Job Scams: Too Good to Be True",
      topic: "Job Scams",
      summary:
        "Fake job offers target people looking for work by asking for upfront fees, personal documents, or bank account access as part of a fake 'hiring process.' This module shows you how to verify an employer before sharing anything.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 9,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.ADMIN_STAFF
      ],
      riskTags: [
        "job scam",
        "recruitment fraud",
        "financial fraud",
        "role:students",
        "awareness-level:foundational",
        "visual:job-scam",
        "source:FTC",
        "sourceUrl:https://consumer.ftc.gov/articles/job-scams"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Job Scams",
        riskTag: "job scam",
        scenario:
          "A recruiter offers a high-paying remote job after a WhatsApp interview and asks you to pay a registration fee and provide your ID documents to start.",
        safeAction: "Stop — legitimate employers never charge fees before employment or hire via WhatsApp alone.",
        unsafeAction: "Pay the fee and provide the documents because you need the job urgently.",
        evidence: "fee request, communication platform, identity documents requested, and company verification",
        improvement: "recommend a job-scam awareness module and a fake-offer verification exercise"
      })
    },
    {
      title: "Your Digital Footprint: More Visible Than You Think",
      topic: "Digital Footprint",
      summary:
        "Every search, like, comment, and purchase leaves a permanent record. This module explains how your digital footprint is used by advertisers, employers, and attackers, and how to take back some control.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 9,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF
      ],
      riskTags: [
        "digital footprint",
        "privacy",
        "online reputation",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:footprint-track",
        "source:NCSC UK",
        "sourceUrl:https://www.ncsc.gov.uk/guidance/protecting-your-privacy-online"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Digital Footprint",
        riskTag: "digital footprint",
        scenario:
          "A student uses their personal email and real name for all social media, gaming, and study accounts, all cross-linked.",
        safeAction: "Review what is publicly visible, separate personal and professional accounts, and adjust privacy settings.",
        unsafeAction: "Leave everything connected because having a consistent online presence is important.",
        evidence: "account linkage, public information, privacy settings, and what appears in a search",
        improvement: "recommend a digital-footprint review task and a privacy settings walkthrough"
      })
    },
    {
      title: "Understanding App Permissions: What You're Really Agreeing To",
      topic: "App Permissions",
      summary:
        "Many apps request access to your camera, microphone, contacts, and location far beyond what they need to function. This module explains which permissions to question and how to review and remove dangerous ones.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 8,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF
      ],
      riskTags: [
        "app permissions",
        "privacy",
        "mobile security",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:app-permissions",
        "source:CISA",
        "sourceUrl:https://www.cisa.gov/secure-our-world"
      ],
      quizQuestions: awarenessQuiz({
        topic: "App Permissions",
        riskTag: "app permissions",
        scenario:
          "A free flashlight app you just installed requests access to your contacts, location, and microphone.",
        safeAction: "Deny all permissions the app does not need and consider finding a simpler alternative.",
        unsafeAction: "Accept all permissions to make the app work properly.",
        evidence: "app category, permissions requested, developer reputation, and app store reviews",
        improvement: "recommend an app-permission awareness brief and a permission audit exercise"
      })
    },
    {
      title: "Romance and Friendship Scams Online",
      topic: "Romance Scams",
      summary:
        "Scammers build fake romantic or friendship relationships online over weeks or months before asking for money, investments, or personal details. This module explains the tactics they use and the warning signs to watch for.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 10,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.MANAGEMENT
      ],
      riskTags: [
        "romance scam",
        "social engineering",
        "online relationships",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:romance-risk",
        "source:FTC",
        "sourceUrl:https://consumer.ftc.gov/articles/what-you-need-know-about-romance-scams"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Romance Scams",
        riskTag: "romance scam",
        scenario:
          "Someone you met on a dating app three months ago says they are stuck abroad after an emergency and needs money urgently. They promise to repay you when they return.",
        safeAction: "Stop contact, do not send money, and report the profile to the platform and your local fraud authority.",
        unsafeAction: "Send the money because you have been talking for months and they feel genuine.",
        evidence: "relationship length, in-person verification, money requests, and investment pressure",
        improvement: "recommend a romance-scam awareness module and a fake-profile recognition exercise"
      })
    },
    {
      title: "Smart Home and IoT Security",
      topic: "Smart Home Security",
      summary:
        "Smart speakers, cameras, doorbells, and thermostats are connected to your network — and often poorly secured. This module explains how to secure your smart home devices so they do not become a backdoor into your network.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 8,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF
      ],
      riskTags: [
        "smart home",
        "iot security",
        "default credentials",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:smart-home",
        "source:NCSC UK",
        "sourceUrl:https://www.ncsc.gov.uk/guidance/smart-devices-in-the-home"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Smart Home Security",
        riskTag: "iot security",
        scenario:
          "You set up a new smart security camera using the factory default username and password and add it to your home Wi-Fi without updating the firmware.",
        safeAction: "Change the default credentials, update the firmware, and put IoT devices on a separate guest network.",
        unsafeAction: "Leave the defaults because the camera is inside the house and password changes are complicated.",
        evidence: "default credentials, firmware version, network placement, and remote access settings",
        improvement: "recommend a smart-home security walkthrough and an IoT default-credential awareness brief"
      })
    },
    {
      title: "Secure Video Conferencing Best Practices",
      topic: "Video Conferencing Safety",
      summary:
        "Uninvited guests can join poorly secured video calls, eavesdrop on sensitive discussions, or launch meeting bombing attacks. This module covers the settings and habits that keep your virtual meetings private.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 7,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.MANAGEMENT
      ],
      riskTags: [
        "video conferencing",
        "meeting security",
        "remote work",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:video-secure",
        "source:SANS Institute",
        "sourceUrl:https://www.sans.org/newsletters/ouch/"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Video Conferencing Safety",
        riskTag: "video conferencing",
        scenario:
          "You share a meeting link in a public forum to make it easier for all attendees to join a sensitive academic review meeting.",
        safeAction: "Use a password-protected meeting, waiting room, and share the link only with named attendees via secure channels.",
        unsafeAction: "Share it publicly because it saves time and the meeting is not that sensitive.",
        evidence: "meeting link exposure, waiting room setting, attendee verification, and topic sensitivity",
        improvement: "recommend a video-conferencing safety brief and a meeting-security checklist"
      })
    },
    {
      title: "Healthcare Data Privacy: Why Medical Information Is Valuable",
      topic: "Healthcare Privacy",
      summary:
        "Medical records, health apps, and fitness trackers hold some of the most sensitive personal information. This module explains why healthcare data is targeted by attackers and how to protect yours.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 9,
      targetCategories: [
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.MANAGEMENT,
        InstitutionCategory.EXECUTIVE
      ],
      riskTags: [
        "healthcare privacy",
        "medical data",
        "sensitive information",
        "role:operations",
        "awareness-level:foundational",
        "visual:health-data",
        "source:CISA",
        "sourceUrl:https://www.cisa.gov/stopransomware/healthcare"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Healthcare Privacy",
        riskTag: "medical data",
        scenario:
          "A staff member emails a patient list to their personal Gmail account to work on it from home over the weekend.",
        safeAction: "Use only approved secure systems and request IT to grant access via VPN or the approved remote platform.",
        unsafeAction: "Email it to Gmail because the list is for internal use only and will be deleted after the weekend.",
        evidence: "data type, destination system, approval process, and encryption status",
        improvement: "recommend a healthcare data-handling module and a secure-remote-access setup task"
      })
    },
    {
      title: "Protecting Older Family Members from Online Scams",
      topic: "Protecting Vulnerable Users",
      summary:
        "Elderly relatives are disproportionately targeted by phone, email, and pop-up scams because they may be less familiar with common online tactics. This module gives you the language and examples to help them stay safe.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 9,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.MANAGEMENT
      ],
      riskTags: [
        "vulnerable users",
        "elder fraud",
        "family security",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:family-protect",
        "source:FTC",
        "sourceUrl:https://consumer.ftc.gov/features/pass-it-on"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Protecting Vulnerable Users",
        riskTag: "elder fraud",
        scenario:
          "Your elderly parent receives a call from someone claiming to be their grandchild in legal trouble who needs bail money sent via gift card immediately.",
        safeAction: "Create a family code word for real emergencies and call your grandchild directly on their known number to verify.",
        unsafeAction: "Send the money quickly because the voice sounds distressed and familiar.",
        evidence: "caller verification, agreed code word, payment method, and urgency pressure",
        improvement: "recommend a family-safety conversation guide and a grandparent-scam awareness brief"
      })
    },
    {
      title: "Holiday and Seasonal Shopping Scams",
      topic: "Seasonal Scams",
      summary:
        "Fake deals, counterfeit gift cards, and parcel delivery scams spike every shopping season. This module prepares you to shop safely and spot the most common holiday scam patterns before they cost you.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 8,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF
      ],
      riskTags: [
        "seasonal scams",
        "gift card fraud",
        "delivery scam",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:holiday-scam",
        "source:FTC",
        "sourceUrl:https://consumer.ftc.gov/features/scam-alerts"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Seasonal Scams",
        riskTag: "seasonal scams",
        scenario:
          "You receive an SMS saying a parcel could not be delivered and you must pay a small customs fee via a link to reschedule.",
        safeAction: "Do not click the link — check the delivery status directly on the courier's official website instead.",
        unsafeAction: "Pay the small fee quickly because it is not much and the parcel might be returned.",
        evidence: "SMS sender, fee request, link domain, and whether you are expecting a parcel",
        improvement: "recommend a delivery-scam awareness brief and a suspicious-SMS identification exercise"
      })
    },
    {
      title: "Recognising Misinformation and Fake News",
      topic: "Misinformation Awareness",
      summary:
        "Fake news and manipulated content spread faster than corrections and can lead to real harm when people act on false information. This module gives you a simple framework for checking whether a story or post is reliable before sharing it.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 9,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF
      ],
      riskTags: [
        "misinformation",
        "fake news",
        "critical thinking",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:info-check",
        "source:CISA",
        "sourceUrl:https://www.cisa.gov/topics/election-security/foreign-influence-operations-and-disinformation"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Misinformation Awareness",
        riskTag: "misinformation",
        scenario:
          "A viral social media post claims a new government regulation will close all universities within 30 days and asks people to sign a petition urgently.",
        safeAction: "Check the original source, search for coverage from established news outlets, and avoid sharing until verified.",
        unsafeAction: "Share the post immediately to warn others while the information is still timely.",
        evidence: "original source, corroborating outlets, emotional urgency, and petition destination",
        improvement: "recommend a misinformation detection exercise and a source-verification checklist"
      })
    },
    {
      title: "Understanding Spam and How to Handle It Safely",
      topic: "Spam Management",
      summary:
        "Spam is more than annoying — some spam carries malware, phishing links, and subscription traps. This module explains how spam ends up in your inbox, how to unsubscribe safely, and when to delete without clicking anything.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 7,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF
      ],
      riskTags: [
        "spam",
        "email hygiene",
        "malicious links",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:email-danger",
        "source:CISA Secure Our World",
        "sourceUrl:https://www.cisa.gov/secure-our-world"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Spam Management",
        riskTag: "spam",
        scenario:
          "A promotional email promises to remove you from all mailing lists if you click an 'unsubscribe' link at the bottom.",
        safeAction: "If you do not recognise the sender, delete the email without clicking — the link may confirm your address is active.",
        unsafeAction: "Click unsubscribe because it is the polite and effective way to stop spam.",
        evidence: "sender recognition, unsubscribe link domain, email content, and subscription origin",
        improvement: "recommend an email-hygiene brief and a safe-unsubscribe exercise"
      })
    },
    {
      title: "Password Sharing at Work: Why It Costs More Than You Think",
      topic: "Password Sharing Risks",
      summary:
        "Sharing passwords between colleagues makes auditing impossible, creates accountability gaps, and gives attackers a much larger attack surface. This module explains why shared credentials are dangerous and what to use instead.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 8,
      targetCategories: [
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.IT_STAFF,
        InstitutionCategory.MANAGEMENT
      ],
      riskTags: [
        "password sharing",
        "credential hygiene",
        "accountability",
        "role:operations",
        "awareness-level:foundational",
        "visual:credential-check",
        "source:NIST",
        "sourceUrl:https://www.nist.gov/cybersecurity"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Password Sharing Risks",
        riskTag: "password sharing",
        scenario:
          "A team uses one shared admin password for a cloud system so everyone can log in without waiting for IT to create individual accounts.",
        safeAction: "Request individual accounts so every action is traceable and access can be revoked per person.",
        unsafeAction: "Keep sharing the password because it is faster and the team is trustworthy.",
        evidence: "number of users with access, audit trail quality, password change process, and accountability gaps",
        improvement: "recommend a credential-management brief and a least-privilege access review"
      })
    },
    {
      title: "Cyberbullying: Recognising, Reporting, and Recovering",
      topic: "Cyberbullying Awareness",
      summary:
        "Cyberbullying causes real harm to mental health and academic performance. This module explains what cyberbullying looks like across platforms, how to report it safely, and how to support someone experiencing it.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 10,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER
      ],
      riskTags: [
        "cyberbullying",
        "digital wellbeing",
        "reporting",
        "role:students",
        "awareness-level:foundational",
        "visual:bullying-report",
        "source:NCSC UK",
        "sourceUrl:https://www.ncsc.gov.uk/section/education-skills/resources-for-schools"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Cyberbullying Awareness",
        riskTag: "cyberbullying",
        scenario:
          "A student is repeatedly sent hurtful messages through a class group chat and is too embarrassed to tell anyone.",
        safeAction: "Save screenshots, block the sender, report to the platform and the institution, and tell a trusted adult.",
        unsafeAction: "Ignore it and leave the group chat without telling anyone.",
        evidence: "message content, platform, frequency, and impact on academic engagement",
        improvement: "recommend a cyberbullying support pathway and a peer-bystander awareness brief"
      })
    },
    {
      title: "Securing Your Home Office Setup",
      topic: "Home Office Security",
      summary:
        "Working from home blurs the line between personal and professional security. This module covers the key steps to turn any home workspace into a secure extension of your organisation — from device placement to locking screens.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 9,
      targetCategories: [
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF,
        InstitutionCategory.MANAGEMENT
      ],
      riskTags: [
        "home office",
        "physical security",
        "screen lock",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:remote-work-shield",
        "source:NCSC UK",
        "sourceUrl:https://www.ncsc.gov.uk/collection/home-working"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Home Office Security",
        riskTag: "home office",
        scenario:
          "A remote worker takes calls about sensitive student records at the kitchen table while other family members walk through.",
        safeAction: "Find a private room, use headphones, lock the screen when stepping away, and avoid visible sensitive documents.",
        unsafeAction: "Continue at the kitchen table because the family can be trusted with what they hear.",
        evidence: "room privacy, screen visibility, document handling, and call content sensitivity",
        improvement: "recommend a home-office security walkthrough and a screen-lock habit challenge"
      })
    },
    {
      title: "OWASP Basics for Non-Technical Users",
      topic: "Web Application Risks",
      summary:
        "The OWASP Top 10 describes the most common ways websites are attacked. This module translates each risk into plain language so anyone who uses web applications can understand what protections they rely on and why reporting issues matters.",
      contentType: ContentType.MODULE,
      difficulty: "INTERMEDIATE",
      estimatedMinutes: 12,
      targetCategories: [
        InstitutionCategory.IT_STAFF,
        InstitutionCategory.MANAGEMENT,
        InstitutionCategory.EXTERNAL_AUDITOR
      ],
      riskTags: [
        "owasp",
        "web security",
        "application risk",
        "role:it-managers",
        "awareness-level:intermediate",
        "visual:web-risk-map",
        "source:OWASP",
        "sourceUrl:https://owasp.org/www-project-top-ten/"
      ],
      quizQuestions: awarenessQuiz({
        topic: "Web Application Risks",
        riskTag: "owasp",
        scenario:
          "A web form on the institution portal allows users to enter any text and it appears on the next page without filtering, including HTML and JavaScript.",
        safeAction: "Report it to the security team — this is a sign of cross-site scripting vulnerability that attackers exploit.",
        unsafeAction: "Ignore it because it is probably intentional and you are not a developer.",
        evidence: "input validation, output encoding, user report, and security team notification",
        improvement: "recommend an OWASP awareness brief and a responsible-disclosure reporting exercise"
      })
    },
    {
      title: "Safe File Sharing and Collaboration",
      topic: "File Sharing Safety",
      summary:
        "Sharing files through personal email, consumer cloud storage, or USB drives outside approved systems creates compliance and security risks. This module explains the right tools and the right permissions for sharing work files safely.",
      contentType: ContentType.MODULE,
      difficulty: "FOUNDATIONAL",
      estimatedMinutes: 8,
      targetCategories: [
        InstitutionCategory.STUDENT,
        InstitutionCategory.LECTURER,
        InstitutionCategory.ADMIN_STAFF
      ],
      riskTags: [
        "file sharing",
        "collaboration security",
        "data leakage",
        "role:all-staff",
        "awareness-level:foundational",
        "visual:cloud-shield",
        "source:CISA",
        "sourceUrl:https://www.cisa.gov/secure-our-world"
      ],
      quizQuestions: awarenessQuiz({
        topic: "File Sharing Safety",
        riskTag: "file sharing",
        scenario:
          "A lecturer sends exam papers to an external examiner using a public file-hosting service with a publicly accessible link.",
        safeAction: "Use the institution's approved sharing platform, set it to named recipient only, and set an expiry date.",
        unsafeAction: "The link is long and random so nobody will guess it — it is fine to share it publicly.",
        evidence: "file sensitivity, sharing method, recipient scope, and link expiry",
        improvement: "recommend a file-sharing security brief and an approved-platform guide"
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
      body:
        "Payment fraud rarely breaks into a system. It persuades a person to move the money. The message usually " +
        "arrives just before a deadline, from someone who sounds like a supplier, a manager or the bank.\n\n" +
        "Changed banking details are the classic case. A supplier emails to say their account has changed, often " +
        "with a convincing invoice attached. Never act on the email alone: call the supplier on the number already " +
        "on your records, not the number in the message, and have a second person approve any change to payee details.\n\n" +
        "Fake proof of payment is common in South Africa. Someone sends a screenshot or PDF showing a transfer, then " +
        "asks you to release goods or refund an overpayment. Proof of payment is not payment: only release goods " +
        "after the money is cleared in your own account, and be suspicious of any request to refund a payment you " +
        "cannot yet see.\n\n" +
        "Executive urgency is the third pattern: a message that looks like it comes from a director asking for an " +
        "urgent, confidential transfer. Real requests survive a callback. Fraudulent ones pressure you to skip it.\n\n" +
        "Build the habit: verify through a second channel, never approve alone, and report anything that felt wrong " +
        "even if you did nothing. A reported attempt protects the colleague who receives the same message next.",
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
      body:
        "Scammers target students at the moments money and marks move: registration, results and funding allocations. " +
        "Most campus scams copy one of those moments and add a deadline so you act before you think.\n\n" +
        "Fake NSFAS and bursary messages are the most damaging. NSFAS does not charge students to apply, and it will " +
        "not ask you for money, your PIN or a one-time PIN (OTP) by WhatsApp, SMS or a link in an email. If a message " +
        "says your funding is on hold until you verify your banking details, or a bursary offer asks for an admin " +
        "fee, treat it as fraud, however official the logo looks. Check your funding status only by typing the " +
        "official NSFAS address yourself or using the official portal, never through a link you were sent.\n\n" +
        "Fake results and fee notices work the same way: pay R99 to see your marks early, or your registration will " +
        "be cancelled in 12 hours. Real messages come from your institution's own domain and can be checked on the " +
        "official student portal, which you should open yourself.\n\n" +
        "Job, learnership and accommodation offers that ask you to pay first are another common trap, as are " +
        "messages from a friend's hacked account asking for airtime or a quick loan. And if your phone suddenly loses " +
        "signal while you receive OTP messages you did not request, your SIM may have been swapped: call your network " +
        "provider from another phone straight away.\n\n" +
        "If you clicked or shared details: stop, change the password on any account involved, call your bank on the " +
        "number printed on your card if banking details were shared, and report it through Help & Feedback so " +
        "others can be warned. Reporting early is never the wrong call.",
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
            ...("body" in path && path.body ? { body: path.body } : {}),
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
            body: "body" in path ? path.body : null,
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
    },
    {
      id: "nsfas-banking-update",
      title: "NSFAS banking details update",
      topic: "Student Phishing",
      difficulty: "FOUNDATIONAL",
      scenario:
        "A student receives an email saying their NSFAS funding allowance will be put on hold unless they verify their banking details through a link within 24 hours, and must decide whether to click, ignore it, or report it.",
      reason: "Fake NSFAS and bursary messages target students when funding is due and push them to share banking details under time pressure.",
      riskTags: ["student phishing", "nsfas", "bursary scam", "banking details", "urgency"]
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

  // prettier-ignore
  const gameStages = [
    // ── WORLD 1: SIGNAL BASICS (Levels 1-8) ──────────────────────────
    {
      id: "signal-basics-001",
      title: "First Contact",
      world: "Signal Basics",
      topic: "Phishing Awareness",
      levelNumber: 1,
      difficulty: "EASY",
      maxMoves: null,
      chipCostOnFail: 1,
      xpReward: 60,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 4, timeLimitSec: 120 },
        { type: "TRIAGE_SCENARIO", id: "sb1-bank-link", subject: "Verify your banking details now", sender: "alerts@absa-secure.co", clue: "External domain pretending to be a bank", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "sb1-meeting", subject: "Team stand-up at 9:00 AM", sender: "manager@institution.edu", clue: "Normal internal calendar notice", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "sb1-prize", subject: "You have been selected for a R500 voucher", sender: "rewards@lucky-campus.info", clue: "Unsolicited prize from an unknown external sender", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "sb1-policy", subject: "Updated remote work policy", sender: "hr@institution.edu", clue: "Official HR sender with no unusual request", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "sb1-reset", subject: "Reset your password immediately", sender: "security@institution-login.net", clue: "Password urgency from an external lookalike domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "sb1-training", subject: "Your CyberAw3h module is ready", sender: "training@institution.edu", clue: "Expected training sender and normal link", isThreat: false }
      ]
    },
    {
      id: "signal-basics-002",
      title: "Red Flag Radar",
      world: "Signal Basics",
      topic: "Phishing Awareness",
      levelNumber: 2,
      difficulty: "EASY",
      maxMoves: null,
      chipCostOnFail: 1,
      xpReward: 75,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 4, timeLimitSec: 110 },
        { type: "TRIAGE_SCENARIO", id: "sb2-gift-card", subject: "The Director needs iTunes gift cards now", sender: "director.pa@instltution.edu", clue: "Gift card lure from a misspelled institution domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "sb2-newsletter", subject: "Monthly IT security digest", sender: "ict-security@institution.edu", clue: "Regular internal digest with no sensitive request", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "sb2-attachment", subject: "Your salary slip is attached — open now", sender: "payroll@hr-direct.org", clue: "Sensitive document from an unrecognised external domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "sb2-timetable", subject: "Semester timetable update", sender: "registrar@institution.edu", clue: "Expected academic sender and normal schedule update", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "sb2-survey", subject: "Complete this survey to keep your account", sender: "accounts@survey-verify.net", clue: "Account threat combined with unknown external sender", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "sb2-wellbeing", subject: "Campus wellbeing week programme", sender: "studentlife@institution.edu", clue: "Internal student services sender, no credentials requested", isThreat: false }
      ]
    },
    {
      id: "signal-basics-003",
      title: "Safe Protocol",
      world: "Signal Basics",
      topic: "Incident Reporting",
      levelNumber: 3,
      difficulty: "EASY",
      maxMoves: 3,
      chipCostOnFail: 1,
      xpReward: 90,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 3, timeLimitSec: 90 },
        { type: "SEQUENCE_STEP", id: "sp-stop", position: 1, label: "Stop", detail: "Do not click any links or open attachments before verifying." },
        { type: "SEQUENCE_STEP", id: "sp-report", position: 2, label: "Report", detail: "Forward the suspicious message to the security team immediately." },
        { type: "SEQUENCE_STEP", id: "sp-delete", position: 3, label: "Delete", detail: "Remove the message from your inbox after reporting it." }
      ]
    },
    {
      id: "signal-basics-004",
      title: "Sender Spotlight",
      world: "Signal Basics",
      topic: "Phishing Awareness",
      levelNumber: 4,
      difficulty: "EASY",
      maxMoves: null,
      chipCostOnFail: 1,
      xpReward: 100,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 5, timeLimitSec: 105 },
        { type: "TRIAGE_SCENARIO", id: "ss-microsoft-fake", subject: "Your Microsoft account is at risk", sender: "no-reply@m1crosoft-alert.com", clue: "Digit-swap in the sender domain — m1crosoft not microsoft", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ss-ict-update", subject: "System maintenance tonight from 22:00", sender: "ict@institution.edu", clue: "Legitimate ICT notice from the official domain", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ss-dropbox-fake", subject: "Someone shared a file in Dropbox", sender: "noreply@dr0pbox-share.net", clue: "Misspelled Dropbox domain targeting credential theft", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ss-finance-legit", subject: "Payment run completed successfully", sender: "finance@institution.edu", clue: "Expected internal payment confirmation", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ss-docusign-fake", subject: "Sign your contract before access expires", sender: "sign@docusign-secure.info", clue: "Lookalike DocuSign domain with deadline pressure", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ss-parking-legit", subject: "Campus parking permit renewal open", sender: "facilities@institution.edu", clue: "Internal facilities sender with no external link pressure", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ss-sharepoint-fake", subject: "Shared file: performance review", sender: "alert@sharepoint-docs.app", clue: "External SharePoint lookalike requesting login", isThreat: true }
      ]
    },
    {
      id: "signal-basics-005",
      title: "Urgency Trap",
      world: "Signal Basics",
      topic: "Social Engineering",
      levelNumber: 5,
      difficulty: "EASY",
      maxMoves: null,
      chipCostOnFail: 1,
      xpReward: 115,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 5, timeLimitSec: 100 },
        { type: "TRIAGE_SCENARIO", id: "ut-account-expire", subject: "Your account expires in 2 hours", sender: "system@accounts-expire.co", clue: "Artificial urgency and unfamiliar external domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ut-library-due", subject: "Library items due tomorrow", sender: "library@institution.edu", clue: "Normal library notice from the official domain", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ut-invoice-final", subject: "FINAL NOTICE: Pay invoice to avoid suspension", sender: "billing@subscription-alert.org", clue: "Payment pressure from an external third-party domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ut-research-portal", subject: "Research ethics approval granted", sender: "research@institution.edu", clue: "Expected research office sender", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ut-verify-today", subject: "Verify your identity or lose access today", sender: "verify@identity-secure.net", clue: "Identity threat combining urgency and external domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ut-seminar", subject: "Guest lecture: AI in Cybersecurity — Wed 14:00", sender: "events@institution.edu", clue: "Expected events team sender and normal invitation", isThreat: false }
      ]
    },
    {
      id: "signal-basics-006",
      title: "Link Inspection",
      world: "Signal Basics",
      topic: "Phishing Awareness",
      levelNumber: 6,
      difficulty: "MEDIUM",
      maxMoves: null,
      chipCostOnFail: 1,
      xpReward: 130,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 5, timeLimitSec: 95 },
        { type: "TRIAGE_SCENARIO", id: "li-bank-link", subject: "Confirm your FNB transaction: bit.ly/3xK9mP", sender: "fnb-alerts@bank-secure.co", clue: "Shortened link and external lookalike bank domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "li-canvas-link", subject: "New assignment posted on Canvas", sender: "no-reply@canvas.institution.edu", clue: "Approved Canvas subdomain with expected assignment notice", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "li-credential-harvest", subject: "Update your login before the maintenance window", sender: "support@institution-helpdesk.com", clue: "Credential request from external helpdesk lookalike", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "li-zoom-legit", subject: "Zoom link for Thursday project meeting", sender: "teamlead@institution.edu", clue: "Known sender and standard meeting tool", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "li-google-phish", subject: "Google Drive document needs your signature", sender: "docs@drive-secure.co", clue: "External domain masquerading as Google Drive", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "li-annual-report", subject: "Annual report published on the intranet", sender: "communications@institution.edu", clue: "Internal communications and expected annual release", isThreat: false }
      ]
    },
    {
      id: "signal-basics-007",
      title: "Attachment Ambush",
      world: "Signal Basics",
      topic: "Malware Awareness",
      levelNumber: 7,
      difficulty: "MEDIUM",
      maxMoves: null,
      chipCostOnFail: 1,
      xpReward: 150,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 5, timeLimitSec: 90 },
        { type: "TRIAGE_SCENARIO", id: "aa-macro-excel", subject: "Updated salary model — enable macros to view", sender: "finance@institution-shared.net", clue: "Macro-enabled file from a suspicious external sender", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "aa-pdf-legit", subject: "Annual leave policy PDF", sender: "hr@institution.edu", clue: "Expected PDF from an official internal sender", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "aa-exe-disguise", subject: "Security patch — run Setup.exe to protect your device", sender: "patch@security-update-now.com", clue: "Executable from an external sender impersonating IT", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "aa-docx-legit", subject: "Research grant application template", sender: "research@institution.edu", clue: "Expected document from a known research office sender", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "aa-zip-malware", subject: "Invoice ZIP — extract and open to process", sender: "accounts@vendor-invoices.biz", clue: "Compressed archive from an unknown vendor domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "aa-csv-legit", subject: "Catering order list for Friday function", sender: "events@institution.edu", clue: "Internal events team CSV with no macro or executable", isThreat: false }
      ]
    },
    {
      id: "signal-basics-008",
      title: "Clue Decoder",
      world: "Signal Basics",
      topic: "Phishing Awareness",
      levelNumber: 8,
      difficulty: "MEDIUM",
      maxMoves: null,
      chipCostOnFail: 1,
      xpReward: 165,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 6, timeLimitSec: 88 },
        { type: "TRIAGE_SCENARIO", id: "cd-lookalike-1", subject: "Staff wellness survey results ready", sender: "wellness@lnstitution.edu", clue: "The letter i is replaced by l (el) in the institution domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "cd-legit-1", subject: "Graduation ceremony venue confirmed", sender: "ceremonies@institution.edu", clue: "Expected events communication from the correct domain", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "cd-lookalike-2", subject: "IT security audit requires your credentials", sender: "audit@institution.edu.security-check.co", clue: "Extra domain segment appended to the real institution domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "cd-legit-2", subject: "New research database access granted", sender: "library@institution.edu", clue: "Normal access notice from the library's official domain", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "cd-lookalike-3", subject: "Payroll: submit your banking changes today", sender: "payroll@institution.edu.hr-forms.net", clue: "Legitimate-looking prefix with an external redirect domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "cd-legit-3", subject: "Campus Wi-Fi password rotation notice", sender: "ict@institution.edu", clue: "Official ICT sender with no credential collection link", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "cd-lookalike-4", subject: "Access your module marks now", sender: "results@institutlon.edu", clue: "Letter o swapped for zero (0) in institution — institutl0n", isThreat: true }
      ]
    },
    // ── WORLD 2: THREAT VECTORS (Levels 9-20) ─────────────────────────
    {
      id: "phishing-bay-001",
      title: "Inbox Triage Drill",
      world: "Threat Vectors",
      topic: "Phishing Awareness",
      levelNumber: 9,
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
      world: "Threat Vectors",
      topic: "Phishing Awareness",
      levelNumber: 10,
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
      world: "Threat Vectors",
      topic: "Data Protection",
      levelNumber: 11,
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
      world: "Threat Vectors",
      topic: "Network Security",
      levelNumber: 12,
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
      world: "Threat Vectors",
      topic: "Social Engineering",
      levelNumber: 13,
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
      world: "Threat Vectors",
      topic: "Zero Trust",
      levelNumber: 14,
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
      world: "Threat Vectors",
      topic: "Incident Response",
      levelNumber: 15,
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
      world: "Threat Vectors",
      topic: "Finance Phishing",
      levelNumber: 16,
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
      world: "Threat Vectors",
      topic: "HR Data Protection",
      levelNumber: 17,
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
      world: "Threat Vectors",
      topic: "Access Control",
      levelNumber: 18,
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
      world: "Threat Vectors",
      topic: "Student Phishing",
      levelNumber: 19,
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
      world: "Threat Vectors",
      topic: "Executive Social Engineering",
      levelNumber: 20,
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
    },
    // ── WORLD 3: SOCIAL PRESSURE (Levels 21-28) ───────────────────────
    {
      id: "sp-credential-harvest-001",
      title: "Credential Harvest",
      world: "Social Pressure",
      topic: "Credential Phishing",
      levelNumber: 21,
      difficulty: "HARD",
      maxMoves: null,
      chipCostOnFail: 1,
      xpReward: 360,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 7, timeLimitSec: 75 },
        { type: "TRIAGE_SCENARIO", id: "ch-fake-sso", subject: "Sign in with Microsoft to continue", sender: "login@microsoft-sso-secure.co", clue: "Fake SSO page harvesting Microsoft credentials from external domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ch-legit-vpn", subject: "VPN certificate renewal needed", sender: "ict@institution.edu", clue: "Official ICT notification using the correct domain", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ch-fake-google", subject: "Confirm Google account to regain access", sender: "accounts@google-signin.co", clue: "Third-party Google impersonation collecting credentials", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ch-legit-mfa", subject: "MFA enrolment guide from IT", sender: "helpdesk@institution.edu", clue: "Official helpdesk guide with no credential collection link", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ch-fake-365", subject: "Your Microsoft 365 subscription ends today", sender: "billing@ms365-renew.org", clue: "Fake Microsoft billing from an external subscription-scare domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ch-legit-portal", subject: "Student portal feature update", sender: "itsupport@institution.edu", clue: "Internal IT support with no password field or external link", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ch-fake-zoom", subject: "Your Zoom account needs re-verification", sender: "noreply@zoom-account-verify.net", clue: "Zoom lookalike harvesting video platform credentials", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ch-legit-linkedin", subject: "LinkedIn Learning new course available", sender: "linkedinlearning@institution.edu", clue: "Expected learning platform notice via institutional email", isThreat: false }
      ]
    },
    {
      id: "sp-mfa-fatigue-001",
      title: "MFA Fatigue Attack",
      world: "Social Pressure",
      topic: "MFA Security",
      levelNumber: 22,
      difficulty: "HARD",
      maxMoves: 4,
      chipCostOnFail: 1,
      xpReward: 375,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 4, timeLimitSec: 70 },
        { type: "SEQUENCE_STEP", id: "mfa-deny", position: 1, label: "Deny the Push", detail: "Reject the unexpected MFA approval request immediately — you did not initiate a login." },
        { type: "SEQUENCE_STEP", id: "mfa-change-pw", position: 2, label: "Change Password", detail: "Reset your password urgently since repeated MFA pushes indicate a stolen password." },
        { type: "SEQUENCE_STEP", id: "mfa-report-it", position: 3, label: "Report to IT", detail: "Alert the security team so they can track the source of the attack." },
        { type: "SEQUENCE_STEP", id: "mfa-enable-phish-resistant", position: 4, label: "Switch to FIDO", detail: "Request upgrade to phishing-resistant MFA like a hardware key or passkey." }
      ]
    },
    {
      id: "sp-supply-chain-001",
      title: "Supply Chain Trap",
      world: "Social Pressure",
      topic: "Supply Chain Security",
      levelNumber: 23,
      difficulty: "HARD",
      maxMoves: null,
      chipCostOnFail: 1,
      xpReward: 395,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 7, timeLimitSec: 72 },
        { type: "TRIAGE_SCENARIO", id: "sc-legit-supplier", subject: "Updated service agreement from DataClean", sender: "contracts@dataclean.co.za", clue: "Known supplier using their verified domain", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "sc-fake-vendor", subject: "Vendor portal login required for renewal", sender: "admin@vendor-portal-renewals.net", clue: "Generic vendor portal from an unverified external domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "sc-software-update", subject: "Mandatory software update from TechVend", sender: "updates@techvend-secure.com", clue: "Software update pushed from a lookalike vendor domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "sc-legit-update", subject: "Zoom client update available", sender: "ict@institution.edu", clue: "IT department announcing an update through official channels", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "sc-tampered-link", subject: "Access the shared procurement portal here", sender: "procurement@supplier-joint.co", clue: "Joint portal link from an unrecognised combined domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "sc-legit-procurement", subject: "Tender evaluation results uploaded", sender: "procurement@institution.edu", clue: "Internal procurement office using approved internal domain", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "sc-fake-audit-tool", subject: "Install audit compliance tool before Friday", sender: "audit-tools@compliance-check.co", clue: "Software installation request from an external compliance impersonator", isThreat: true }
      ]
    },
    {
      id: "sp-qr-crisis-001",
      title: "QR Code Crisis",
      world: "Social Pressure",
      topic: "QR Phishing",
      levelNumber: 24,
      difficulty: "HARD",
      maxMoves: null,
      chipCostOnFail: 1,
      xpReward: 410,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 6, timeLimitSec: 70 },
        { type: "TRIAGE_SCENARIO", id: "qr-parking", subject: "Scan QR code to pay for campus parking", sender: "parking@institution.edu", clue: "Official parking management using approved domain and verified QR", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "qr-fake-wifi", subject: "Scan to connect to upgraded campus Wi-Fi", sender: "wifi-upgrade@campus-connect.info", clue: "Wi-Fi QR from unknown external domain placed on a printed flyer", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "qr-legit-event", subject: "CyberAw3h awareness day QR registration", sender: "training@institution.edu", clue: "Official training team and expected event QR", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "qr-fake-account", subject: "Scan to save your student account from deletion", sender: "accounts@student-save.co", clue: "Account threat QR from an unknown domain targeting student panic", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "qr-poster", subject: "Scan for free data bundle from campus telecom", sender: "No sender — found on a corridor poster", clue: "Unverified physical QR with no official branding or contact details", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "qr-legit-survey", subject: "Scan to complete the IT service satisfaction survey", sender: "ict@institution.edu", clue: "IT department's official satisfaction survey via institutional email", isThreat: false }
      ]
    },
    {
      id: "sp-account-takeover-001",
      title: "Account Takeover",
      world: "Social Pressure",
      topic: "Account Security",
      levelNumber: 25,
      difficulty: "ADVANCED",
      maxMoves: 5,
      chipCostOnFail: 1,
      xpReward: 440,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 5, timeLimitSec: 65 },
        { type: "SEQUENCE_STEP", id: "ato-detect", position: 1, label: "Detect", detail: "Identify unusual login locations, device changes, or forwarding rules added to your account." },
        { type: "SEQUENCE_STEP", id: "ato-revoke", position: 2, label: "Revoke Sessions", detail: "Sign out of all active sessions immediately from account security settings." },
        { type: "SEQUENCE_STEP", id: "ato-change-pw", position: 3, label: "Reset Credentials", detail: "Change the compromised password using a unique, strong passphrase." },
        { type: "SEQUENCE_STEP", id: "ato-notify", position: 4, label: "Notify Security", detail: "Report the takeover to IT security so they can check for data exfiltration." },
        { type: "SEQUENCE_STEP", id: "ato-review-rules", position: 5, label: "Audit Rules", detail: "Check email forwarding rules, delegate access, and connected apps for attacker persistence." }
      ]
    },
    {
      id: "sp-cloud-lure-001",
      title: "Cloud Storage Lure",
      world: "Social Pressure",
      topic: "Cloud Security",
      levelNumber: 26,
      difficulty: "ADVANCED",
      maxMoves: null,
      chipCostOnFail: 1,
      xpReward: 460,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 7, timeLimitSec: 68 },
        { type: "TRIAGE_SCENARIO", id: "cl-onedrive-fake", subject: "OneDrive: your shared folder is almost full", sender: "storage@onedrive-alert.co", clue: "Cloud storage scare from a non-Microsoft external domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "cl-sharepoint-legit", subject: "Project files shared via SharePoint", sender: "projectlead@institution.edu", clue: "Internal staff sharing via approved SharePoint from official sender", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "cl-dropbox-phish", subject: "Dropbox file needs your sign-in", sender: "share@dropbox-fileshare.net", clue: "Fake Dropbox subdomain attempting credential theft", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "cl-teams-legit", subject: "Teams recording from Monday's meeting", sender: "no-reply@teams.microsoft.com", clue: "Legitimate Microsoft Teams notification from the official domain", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "cl-gdrive-fake", subject: "Google Drive document shared — login required", sender: "docs@gdrive-viewdoc.app", clue: "Google Drive impersonation via external app domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "cl-institution-legit", subject: "Research data backed up to institutional cloud", sender: "itsupport@institution.edu", clue: "IT support confirming automated backup with no action required", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "cl-box-fake", subject: "Box: your account will be deleted in 24 hours", sender: "admin@box-account-notice.org", clue: "Deletion threat to force urgent login on a fake Box page", isThreat: true }
      ]
    },
    {
      id: "sp-insider-threat-001",
      title: "Insider Risk Signal",
      world: "Social Pressure",
      topic: "Insider Threat",
      levelNumber: 27,
      difficulty: "ADVANCED",
      maxMoves: 5,
      chipCostOnFail: 1,
      xpReward: 480,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 5, timeLimitSec: 62 },
        { type: "SEQUENCE_STEP", id: "it-observe", position: 1, label: "Observe", detail: "Note unusual behaviour: large downloads, after-hours access, or copying sensitive files." },
        { type: "SEQUENCE_STEP", id: "it-log", position: 2, label: "Log Evidence", detail: "Document timestamps, file names, and system access without confronting the person." },
        { type: "SEQUENCE_STEP", id: "it-report", position: 3, label: "Report Confidentially", detail: "Escalate through the approved security or HR channel — not through personal messaging." },
        { type: "SEQUENCE_STEP", id: "it-revoke", position: 4, label: "Limit Access", detail: "Work with IT to reduce the person's data access while the investigation runs." },
        { type: "SEQUENCE_STEP", id: "it-preserve", position: 5, label: "Preserve Logs", detail: "Ensure audit logs and monitoring data are retained and not deleted." }
      ]
    },
    {
      id: "sp-mobile-trap-001",
      title: "Mobile Device Trap",
      world: "Social Pressure",
      topic: "Mobile Security",
      levelNumber: 28,
      difficulty: "ADVANCED",
      maxMoves: null,
      chipCostOnFail: 1,
      xpReward: 500,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 7, timeLimitSec: 65 },
        { type: "TRIAGE_SCENARIO", id: "mob-sms-bank", subject: "SMS: Your card was blocked — tap to unlock", sender: "ABSA-Alert (SMS from +27608812345)", clue: "SMS with a short-code from an unverified number pushing urgency", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "mob-legit-sms", subject: "SMS: Your OTP is 583920 — do not share", sender: "Institution IT (2FA service)", clue: "Expected OTP you requested during login — not suspicious", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "mob-whatsapp", subject: "WhatsApp: claim your government relief fund now", sender: "Unknown WhatsApp number", clue: "Unsolicited WhatsApp claiming financial relief to collect identity details", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "mob-legit-app", subject: "Institutional app update available", sender: "System notification from official app", clue: "Expected app update via official Google Play or Apple App Store", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "mob-fake-app", subject: "Download the campus portal app now (APK)", sender: "Email from campus-portal-app.co", clue: "Sideloaded APK from a third-party domain bypassing app stores", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "mob-legit-calendar", subject: "Calendar invite: IT awareness walk", sender: "security@institution.edu", clue: "Official security team calendar invite and expected event", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "mob-nfc-skim", subject: "Tap your device on the poster to claim free data", sender: "Physical NFC tag near campus entrance", clue: "Unverified NFC tag with no institution branding or security seal", isThreat: true }
      ]
    },
    // ── WORLD 4: IDENTITY WARS (Levels 29-36) ────────────────────────
    {
      id: "iw-ransomware-001",
      title: "Ransomware Zero Hour",
      world: "Identity Wars",
      topic: "Ransomware Response",
      levelNumber: 29,
      difficulty: "CRITICAL",
      maxMoves: 5,
      chipCostOnFail: 2,
      xpReward: 560,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 5, timeLimitSec: 58 },
        { type: "SEQUENCE_STEP", id: "rw-isolate", position: 1, label: "Isolate Device", detail: "Immediately disconnect the infected machine from all networks — wired and wireless." },
        { type: "SEQUENCE_STEP", id: "rw-preserve", position: 2, label: "Preserve Evidence", detail: "Do not power off the device — document the ransom screen and preserve volatile memory." },
        { type: "SEQUENCE_STEP", id: "rw-alert", position: 3, label: "Alert CIRT", detail: "Call the Cyber Incident Response Team — do not use the infected machine to report." },
        { type: "SEQUENCE_STEP", id: "rw-assess", position: 4, label: "Assess Spread", detail: "Check adjacent systems for encryption patterns and prevent lateral movement." },
        { type: "SEQUENCE_STEP", id: "rw-restore", position: 5, label: "Restore from Backup", detail: "After containment, restore clean backups — never pay the ransom without legal guidance." }
      ]
    },
    {
      id: "iw-ceo-fraud-001",
      title: "CEO Fraud Interception",
      world: "Identity Wars",
      topic: "Business Email Compromise",
      levelNumber: 30,
      difficulty: "CRITICAL",
      maxMoves: null,
      chipCostOnFail: 2,
      xpReward: 580,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 7, timeLimitSec: 60 },
        { type: "TRIAGE_SCENARIO", id: "bec-transfer-now", subject: "Transfer R250 000 to new supplier before close of business", sender: "ceo@institution-group.co", clue: "Lookalike CEO domain with a hyphen not in the official name", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "bec-legit-report", subject: "Q3 financial report for board review", sender: "cfo@institution.edu", clue: "Expected CFO report from the official institution domain", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "bec-secrecy", subject: "Confidential: process this payment — no IT involvement", sender: "director@instltution.edu", clue: "Secrecy instruction plus misspelled institution domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "bec-legit-audit", subject: "External auditor access confirmed", sender: "finance@institution.edu", clue: "Normal finance confirmation with no immediate payment request", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "bec-urgent-wire", subject: "Wire transfer needed urgently for merger deal", sender: "md.office@institution-corp.net", clue: "Merger pressure combined with a domain that adds -corp not in the real name", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "bec-approved-po", subject: "PO confirmed: office renovation deposit", sender: "procurement@institution.edu", clue: "Standard procurement confirmation through official channels", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "bec-vendor-change", subject: "New supplier banking — update records today", sender: "accounts@institution-vendors.org", clue: "Banking change from an unrecognised external domain pretending to be internal", isThreat: true }
      ]
    },
    {
      id: "iw-malware-response-001",
      title: "Malware Deployment",
      world: "Identity Wars",
      topic: "Malware Response",
      levelNumber: 31,
      difficulty: "CRITICAL",
      maxMoves: 5,
      chipCostOnFail: 2,
      xpReward: 600,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 5, timeLimitSec: 56 },
        { type: "SEQUENCE_STEP", id: "mal-detect", position: 1, label: "Detect", detail: "Identify the malware indicator: unusual process, file, or outbound connection." },
        { type: "SEQUENCE_STEP", id: "mal-contain", position: 2, label: "Contain", detail: "Isolate the device from the network before the malware can spread or exfiltrate data." },
        { type: "SEQUENCE_STEP", id: "mal-scan", position: 3, label: "Scan and Remove", detail: "Run an approved endpoint security scan to identify and quarantine the malicious file." },
        { type: "SEQUENCE_STEP", id: "mal-patch", position: 4, label: "Patch Vulnerability", detail: "Close the entry point that allowed the malware in — update the exploited software." },
        { type: "SEQUENCE_STEP", id: "mal-report", position: 5, label: "Document and Report", detail: "Create an incident record with file hashes, affected systems, and timeline for future prevention." }
      ]
    },
    {
      id: "iw-deepfake-001",
      title: "Deepfake Deception",
      world: "Identity Wars",
      topic: "AI-Enabled Social Engineering",
      levelNumber: 32,
      difficulty: "CRITICAL",
      maxMoves: null,
      chipCostOnFail: 2,
      xpReward: 620,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 7, timeLimitSec: 58 },
        { type: "TRIAGE_SCENARIO", id: "df-voice-ceo", subject: "Voicemail from CEO requesting urgent wire transfer", sender: "Voicemail on desk phone from +27115551234", clue: "Voice-only request with no written trail, financial urgency, and unusual channel", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "df-video-legit", subject: "Recorded board meeting from Monday", sender: "governance@institution.edu", clue: "Expected recording shared via official governance channel", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "df-whatsapp-voice", subject: "WhatsApp voice note: approve this payment now", sender: "Unknown WhatsApp number claiming to be your manager", clue: "WhatsApp voice from unverified contact bypassing official channels", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "df-teams-legit", subject: "Teams meeting: quarterly review notes shared", sender: "manager@institution.edu", clue: "Normal meeting follow-up from a known internal sender", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "df-ai-call", subject: "Phone call: urgent, the Director needs your action code", sender: "Inbound call from +27801234567", clue: "Urgent voice request for a security code — security codes are never requested by phone", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "df-email-legit", subject: "Strategy document from the VC's office", sender: "vc-office@institution.edu", clue: "Normal document from an internal office with no unusual request", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "df-video-fake", subject: "Video message: urgent instruction to release funds", sender: "From a video link in an email from finance@institution-exec.co", clue: "AI-generated video hosted on a lookalike domain used to impersonate an executive", isThreat: true }
      ]
    },
    {
      id: "iw-dark-web-001",
      title: "Breach Alert Response",
      world: "Identity Wars",
      topic: "Data Breach Response",
      levelNumber: 33,
      difficulty: "CRITICAL",
      maxMoves: 5,
      chipCostOnFail: 2,
      xpReward: 640,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 5, timeLimitSec: 55 },
        { type: "SEQUENCE_STEP", id: "br-verify", position: 1, label: "Verify the Alert", detail: "Confirm the breach report is from a trusted source like HaveIBeenPwned or your security team." },
        { type: "SEQUENCE_STEP", id: "br-reset", position: 2, label: "Reset Credentials", detail: "Immediately change all passwords associated with the breached service." },
        { type: "SEQUENCE_STEP", id: "br-mfa", position: 3, label: "Enable MFA", detail: "Add multi-factor authentication to every account that shares those credentials." },
        { type: "SEQUENCE_STEP", id: "br-audit", position: 4, label: "Audit Connected Accounts", detail: "Check other accounts that used the same password or email for suspicious activity." },
        { type: "SEQUENCE_STEP", id: "br-notify", position: 5, label: "Notify Affected Parties", detail: "If institutional data was exposed, notify the information officer and affected individuals." }
      ]
    },
    {
      id: "iw-third-party-001",
      title: "Third Party Breach",
      world: "Identity Wars",
      topic: "Third Party Risk",
      levelNumber: 34,
      difficulty: "CRITICAL",
      maxMoves: 5,
      chipCostOnFail: 2,
      xpReward: 660,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 5, timeLimitSec: 52 },
        { type: "SEQUENCE_STEP", id: "tp-identify", position: 1, label: "Identify Vendor", detail: "Determine which third-party system or API was compromised and what data it could access." },
        { type: "SEQUENCE_STEP", id: "tp-revoke", position: 2, label: "Revoke Access", detail: "Disable the vendor integration, API keys, and any shared credentials immediately." },
        { type: "SEQUENCE_STEP", id: "tp-assess", position: 3, label: "Assess Data Exposure", detail: "Determine what institutional data the vendor held and who could be affected." },
        { type: "SEQUENCE_STEP", id: "tp-notify-legal", position: 4, label: "Notify Legal", detail: "Inform the legal team and data protection officer about potential regulatory obligations." },
        { type: "SEQUENCE_STEP", id: "tp-review-contract", position: 5, label: "Review Contracts", detail: "Audit third-party security obligations and determine contractual breach liability." }
      ]
    },
    {
      id: "iw-regulatory-001",
      title: "POPIA Under Fire",
      world: "Identity Wars",
      topic: "Data Compliance",
      levelNumber: 35,
      difficulty: "CRITICAL",
      maxMoves: 5,
      chipCostOnFail: 2,
      xpReward: 680,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 5, timeLimitSec: 50 },
        { type: "SEQUENCE_STEP", id: "reg-identify-data", position: 1, label: "Identify Data", detail: "Determine what personal information was accessed, by whom, and from which system." },
        { type: "SEQUENCE_STEP", id: "reg-72-hours", position: 2, label: "72-Hour Window", detail: "Under POPIA and GDPR, the Information Regulator must be notified within 72 hours." },
        { type: "SEQUENCE_STEP", id: "reg-notify-subjects", position: 3, label: "Notify Data Subjects", detail: "Inform affected individuals as soon as it is reasonably possible after containment." },
        { type: "SEQUENCE_STEP", id: "reg-document", position: 4, label: "Document Everything", detail: "Record the breach details, timeline, and response steps for the regulatory submission." },
        { type: "SEQUENCE_STEP", id: "reg-prevent", position: 5, label: "Prevent Recurrence", detail: "Implement controls that prevent the same breach vector from being exploited again." }
      ]
    },
    {
      id: "iw-apt-001",
      title: "APT Infiltration",
      world: "Identity Wars",
      topic: "Advanced Persistent Threat",
      levelNumber: 36,
      difficulty: "EXPERT",
      maxMoves: null,
      chipCostOnFail: 2,
      xpReward: 720,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 8, timeLimitSec: 52 },
        { type: "TRIAGE_SCENARIO", id: "apt-spear1", subject: "Research collaboration proposal from Dr J. Chen, MIT", sender: "j.chen@mit-research.co", clue: "Spear phish using a real researcher's name with a lookalike MIT domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "apt-legit1", subject: "IEEE conference paper submission portal open", sender: "submissions@ieeeconference.org", clue: "Expected IEEE portal from the verified international domain", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "apt-watering-hole", subject: "Read our published cybersecurity framework", sender: "info@cyber-research-hub.co", clue: "Watering-hole link from a generic research hub not affiliated with any institution", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "apt-legit2", subject: "NRF grant application open for 2025", sender: "grants@nrf.ac.za", clue: "Official South African NRF grant notice from their verified domain", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "apt-usb", subject: "USB labelled 'Salary Increases 2025' found in car park", sender: "Physical USB — no sender", clue: "Physical baiting attack — USB dropped to trigger curiosity and malware execution", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "apt-legit3", subject: "Staff conference proceedings uploaded", sender: "research@institution.edu", clue: "Expected research office communication using official domain", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "apt-linkedin", subject: "LinkedIn: a colleague shared a document with you", sender: "linkedin@notifications-linkedin.co", clue: "LinkedIn impersonation from a lookalike notification domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "apt-legit4", subject: "Budget forecast spreadsheet from finance", sender: "finance@institution.edu", clue: "Normal internal financial document from official department", isThreat: false }
      ]
    },
    // ── WORLD 5: DEPARTMENT ELITE (Levels 37-44) ─────────────────────
    {
      id: "de-finance-elite-001",
      title: "Finance Mastermind",
      world: "Department Elite",
      topic: "Finance Fraud Detection",
      levelNumber: 37,
      difficulty: "CRITICAL",
      maxMoves: null,
      chipCostOnFail: 2,
      xpReward: 700,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 8, timeLimitSec: 55, audienceRole: "Finance" },
        { type: "TRIAGE_SCENARIO", id: "fem-wire-ceo", subject: "Urgent wire — CEO travelling, needs R500k before 16:00", sender: "ceo.travel@institution-exec.co", clue: "Executive travel lure from a lookalike domain bypassing normal approval", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "fem-legit-reconcile", subject: "Month-end reconciliation pack available", sender: "finance@institution.edu", clue: "Expected internal finance communication for normal processes", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "fem-ghost-vendor", subject: "New vendor ABCDataSolutions added — action payment", sender: "payments@institution-finance.net", clue: "Ghost vendor payment request from a lookalike finance domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "fem-legit-po", subject: "PO released for catering — R18 500", sender: "procurement@institution.edu", clue: "Normal procurement PO from official internal channel", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "fem-double-payment", subject: "Reprocess last month's payment — banking error", sender: "vendor@reprocess-payments.co", clue: "Double-payment social engineering from an unknown external vendor domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "fem-legit-invoice", subject: "Verified invoice from DataSystems SA — R45 000", sender: "billing@datasystemssa.co.za", clue: "Known supplier on approved vendor list with verified domain", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "fem-urgent-tax", subject: "SARS urgent levy: pay R120 000 within 24h or face penalty", sender: "levy@sars-urgent-compliance.co", clue: "SARS impersonation using urgency and a lookalike government domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "fem-legit-budget", subject: "Updated budget template from CFO", sender: "cfo@institution.edu", clue: "Direct CFO communication using official domain", isThreat: false }
      ]
    },
    {
      id: "de-hr-elite-001",
      title: "HR Identity Crisis",
      world: "Department Elite",
      topic: "HR Data Breach",
      levelNumber: 38,
      difficulty: "CRITICAL",
      maxMoves: null,
      chipCostOnFail: 2,
      xpReward: 720,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 8, timeLimitSec: 53, audienceRole: "HR" },
        { type: "TRIAGE_SCENARIO", id: "hre-bulk-ids", subject: "ICT needs all staff ID copies for audit", sender: "ict-audit@institution-compliance.net", clue: "Bulk identity document request from a lookalike compliance domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "hre-legit-leave", subject: "Leave management system updated", sender: "hr@institution.edu", clue: "Normal HR system notice from official internal domain", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "hre-salary-dump", subject: "Export full salary list for external consultant", sender: "hr-consult@institution-advisory.co", clue: "Full salary data export to an external advisory company without proper authorisation", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "hre-legit-policy", subject: "Disciplinary procedure policy updated", sender: "people@institution.edu", clue: "Expected policy update from official people team channel", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "hre-fake-interview", subject: "Send candidate personal details before the interview", sender: "agency@placement-direct.biz", clue: "Recruitment agency requesting personal data before the institution's verification process", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "hre-legit-recruitment", subject: "Interview confirmation for shortlisted candidates", sender: "recruitment@institution.edu", clue: "Official recruitment team communication with expected hiring context", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "hre-payroll-breach", subject: "Employee banking details changed — confirm immediately", sender: "payroll@institution-hrportal.net", clue: "Mass banking change request from a fake HR portal lookalike domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "hre-legit-training", subject: "Mandatory compliance training assigned", sender: "learning@institution.edu", clue: "Official learning team assigning expected compliance training", isThreat: false }
      ]
    },
    {
      id: "de-it-elite-001",
      title: "IT Privilege Escalation",
      world: "Department Elite",
      topic: "Privilege Management",
      levelNumber: 39,
      difficulty: "CRITICAL",
      maxMoves: 5,
      chipCostOnFail: 2,
      xpReward: 740,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 5, timeLimitSec: 50, audienceRole: "IT" },
        { type: "SEQUENCE_STEP", id: "pe-detect", position: 1, label: "Detect Escalation", detail: "Identify accounts that have been granted admin rights outside the normal change process." },
        { type: "SEQUENCE_STEP", id: "pe-revoke", position: 2, label: "Revoke Rights", detail: "Immediately remove elevated privileges that were granted without authorisation." },
        { type: "SEQUENCE_STEP", id: "pe-audit-trail", position: 3, label: "Audit Trail", detail: "Pull access logs to determine who escalated the account and when." },
        { type: "SEQUENCE_STEP", id: "pe-root-cause", position: 4, label: "Root Cause", detail: "Identify the vulnerability or social engineering vector that enabled the escalation." },
        { type: "SEQUENCE_STEP", id: "pe-harden", position: 5, label: "Harden Controls", detail: "Implement just-in-time access and privileged access workstations to prevent recurrence." }
      ]
    },
    {
      id: "de-student-elite-001",
      title: "Student Data Leak",
      world: "Department Elite",
      topic: "Student Identity Fraud",
      levelNumber: 40,
      difficulty: "CRITICAL",
      maxMoves: null,
      chipCostOnFail: 2,
      xpReward: 760,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 8, timeLimitSec: 52, audienceRole: "Students" },
        { type: "TRIAGE_SCENARIO", id: "ste-marks-sell", subject: "Access all your marks early — pay R99", sender: "marks@institution-early.co", clue: "Fake early marks access monetising student anxiety via external domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ste-legit-results", subject: "Supplementary exam results published", sender: "registrar@institution.edu", clue: "Expected registrar communication from official domain", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ste-nsfas-fake", subject: "NSFAS: update your banking details to release your bursary", sender: "nsfas@nsfas-studentfunding.co", clue: "NSFAS impersonation asking for banking details via external lookalike domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ste-legit-nsfas", subject: "NSFAS funding status updated on the student portal", sender: "noreply@nsfas.org.za", clue: "Official NSFAS portal update from the verified .org.za domain", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ste-deregistration", subject: "Fee hold: your registration will be cancelled in 12h", sender: "admin@institution-fees.org", clue: "Deregistration fear tactic from a non-institutional fees domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ste-legit-fees", subject: "Semester 2 fees statement available", sender: "studentaccounts@institution.edu", clue: "Official fees statement from the student accounts department", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ste-fake-grad", subject: "Download your graduation certificate here", sender: "graduation@institution-certs.co", clue: "Fake certificate download from a non-institutional domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ste-legit-grad", subject: "Graduation ceremony confirmation — 12 December", sender: "ceremonies@institution.edu", clue: "Expected graduation notice from the official ceremonies office", isThreat: false }
      ]
    },
    {
      id: "de-exec-elite-001",
      title: "Board Level Attack",
      world: "Department Elite",
      topic: "Executive Compromise",
      levelNumber: 41,
      difficulty: "EXPERT",
      maxMoves: null,
      chipCostOnFail: 2,
      xpReward: 800,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 8, timeLimitSec: 50, audienceRole: "Executives" },
        { type: "TRIAGE_SCENARIO", id: "exe-board-pack-fake", subject: "Confidential board pack — login to view before Thursday", sender: "boardsec@institution-boardportal.co", clue: "Board pack hosted on a third-party portal outside official governance channels", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "exe-legit-board", subject: "November board pack uploaded to Board Effect", sender: "governance@institution.edu", clue: "Governance team sharing via the officially approved board portal", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "exe-investor-lure", subject: "New investor seeking 40% stake — reply in confidence", sender: "deals@investment-broker.co", clue: "Unsolicited investment proposal designed to extract confidential financial data", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "exe-legit-audit", subject: "External audit findings ready for review", sender: "audit@institution.edu", clue: "Expected audit communication from internal governance channel", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "exe-media-crisis", subject: "Journalist requesting urgent comment — respond privately", sender: "media@press-inquiry.net", clue: "Media pressure attempting to bypass communications protocol via external domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "exe-legit-comms", subject: "Approved media statement from communications team", sender: "communications@institution.edu", clue: "Properly channelled media response from the official communications office", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "exe-travel-spear", subject: "Your private jet booking confirmation for Dubai trip", sender: "travel@executive-vip-services.co", clue: "Spear phish using executive travel details to establish trust and collect credentials", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "exe-legit-travel", subject: "Conference travel arrangements confirmed", sender: "travel@institution.edu", clue: "Normal travel coordination from the institution's internal travel desk", isThreat: false }
      ]
    },
    {
      id: "de-multi-vector-001",
      title: "Multi-Vector Strike",
      world: "Department Elite",
      topic: "Combined Attack Response",
      levelNumber: 42,
      difficulty: "EXPERT",
      maxMoves: null,
      chipCostOnFail: 2,
      xpReward: 840,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 8, timeLimitSec: 48 },
        { type: "TRIAGE_SCENARIO", id: "mv-email-sms", subject: "Email + SMS combo: verify your account login on both devices", sender: "security@institution-verify.co (email) and SMS from +27601234567", clue: "Coordinated email and SMS attack combining urgency across two channels", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "mv-legit-combo", subject: "Two-step verification code sent to your registered number", sender: "noreply@accounts.institution.edu", clue: "Expected dual-factor confirmation during a login you initiated", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "mv-voice-email", subject: "Voicemail followed by email asking for financial approval", sender: "Voicemail from unknown + email from finance@institution-approvals.co", clue: "Multi-channel social engineering — voice plus email to build false urgency", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "mv-legit-2fa", subject: "Your login attempt from a new browser requires verification", sender: "security@institution.edu", clue: "Legitimate security alert from official sender about your own login action", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "mv-linkedin-email", subject: "LinkedIn message then email with confidential file", sender: "LinkedIn message + file from j.smith@institution-partner.co", clue: "Relationship built on LinkedIn then exploited via fake partner email domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "mv-legit-teams", subject: "Teams message and email confirming project update", sender: "projectmanager@institution.edu on both channels", clue: "Normal dual-channel follow-up from a known internal contact", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "mv-physical-digital", subject: "Brochure QR code from conference — leads to login page", sender: "Physical brochure from an unverified external conference sponsor", clue: "Physical conference material leading to a credential harvest page", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "mv-legit-conference", subject: "Conference session recordings available on the portal", sender: "events@institution.edu", clue: "Expected post-conference communication from official events team", isThreat: false }
      ]
    },
    {
      id: "de-crisis-coord-001",
      title: "Crisis Coordination",
      world: "Department Elite",
      topic: "Major Incident Coordination",
      levelNumber: 43,
      difficulty: "EXPERT",
      maxMoves: 6,
      chipCostOnFail: 2,
      xpReward: 880,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 6, timeLimitSec: 48 },
        { type: "SEQUENCE_STEP", id: "cc-declare", position: 1, label: "Declare Incident", detail: "Formally declare a major cyber incident and activate the Incident Response Plan." },
        { type: "SEQUENCE_STEP", id: "cc-team", position: 2, label: "Assemble CIRT", detail: "Convene the Cyber Incident Response Team including IT, legal, comms, and senior management." },
        { type: "SEQUENCE_STEP", id: "cc-contain", position: 3, label: "Contain Breach", detail: "Implement technical containment: isolate affected systems and block attack vectors." },
        { type: "SEQUENCE_STEP", id: "cc-communicate", position: 4, label: "Communicate", detail: "Release approved internal communications — no public statements without legal sign-off." },
        { type: "SEQUENCE_STEP", id: "cc-regulators", position: 5, label: "Notify Regulators", detail: "Notify the Information Regulator, SARB, or relevant body within the required timeframe." },
        { type: "SEQUENCE_STEP", id: "cc-review", position: 6, label: "Post-Incident Review", detail: "Conduct a full review within 72 hours: lessons learned, timeline, and control improvements." }
      ]
    },
    {
      id: "de-nexus-gauntlet-001",
      title: "Nexus Gauntlet",
      world: "Department Elite",
      topic: "Full Spectrum Defence",
      levelNumber: 44,
      difficulty: "EXPERT",
      maxMoves: null,
      chipCostOnFail: 2,
      xpReward: 950,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 9, timeLimitSec: 45 },
        { type: "TRIAGE_SCENARIO", id: "ng-spear-research", subject: "Collaboration invite from Harvard Cyber Institute", sender: "cyber@harvard-collab.edu.research.co", clue: "Legitimate-looking but the domain appends .research.co beyond the real Harvard domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ng-legit-collab", subject: "Formal collaboration MOU from Cape Town University", sender: "research@uct.ac.za", clue: "Verified South African institution domain used correctly", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ng-physical-access", subject: "Contractor badge request — access needed urgently", sender: "contractors@institution-access.co", clue: "Physical access request from non-institutional domain bypassing security desk", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ng-legit-facilities", subject: "Visitor management system: contractor check-in", sender: "facilities@institution.edu", clue: "Normal facilities management email using official domain", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ng-ai-email", subject: "AI-drafted policy approved — sign here", sender: "ai-tools@institution-docusign.net", clue: "AI tool impersonation on a fake DocuSign domain requesting signature approval", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ng-legit-policy-sign", subject: "POPIA compliance policy requires your acknowledgement", sender: "compliance@institution.edu", clue: "Official compliance team using approved internal channels", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ng-cloud-misconfig", subject: "Storage bucket exposed — access your data here", sender: "cloud-alert@institution-storage.net", clue: "Cloud misconfiguration alert from a non-IT domain — could be a phish or an attacker notification", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ng-legit-cloud", subject: "Cloud storage report from IT infrastructure team", sender: "infrastructure@institution.edu", clue: "Official IT infrastructure communication with no external link", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ng-nation-state", subject: "Geopolitical research grant — apply before Friday", sender: "grants@international-research-council.co", clue: "Generic international grants domain with no verifiable affiliation — potential nation-state lure", isThreat: true }
      ]
    },
    // ── WORLD 6: NEXUS COMMAND (Levels 45-52) ────────────────────────
    {
      id: "nc-state-actor-001",
      title: "State Actor Probe",
      world: "Nexus Command",
      topic: "Nation-State Threats",
      levelNumber: 45,
      difficulty: "EXPERT",
      maxMoves: null,
      chipCostOnFail: 2,
      xpReward: 920,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 8, timeLimitSec: 44 },
        { type: "TRIAGE_SCENARIO", id: "sa-spear-phish", subject: "Exclusive research preview from Oxford Global Security Centre", sender: "research@oxford-gsc-collab.co", clue: "Mimic of Oxford using a non-official .co lookalike subdomain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "sa-legit-oxford", subject: "Oxford University Press journal access renewed", sender: "access@oup.com", clue: "Official Oxford University Press domain for journal access", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "sa-watering-hole", subject: "Cybersecurity policy analysis — download the report", sender: "policy@africanstudies-net.org", clue: "Domain registered six weeks ago posing as a regional policy institute", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "sa-legit-policy", subject: "CSIR cybersecurity framework published", sender: "info@csir.co.za", clue: "South African government research body using the verified .co.za domain", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "sa-foreign-contact", subject: "Defence industry research partnership from Kyoto Lab", sender: "partnership@kyoto-defence-lab.net", clue: "Unverified foreign defence research contact — potential intelligence gathering attempt", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "sa-legit-international", subject: "UN cybercrime treaty consultation open for comment", sender: "info@unodc.org", clue: "Official UN Office on Drugs and Crime domain for the verified treaty process", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "sa-satellite-lure", subject: "Satellite data access for climate research project", sender: "data@satellite-research-access.co", clue: "Generic satellite access domain with no identifiable satellite agency affiliation", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "sa-legit-nasa", subject: "NASA Earthdata access confirmed for your project", sender: "earthdata@urs.earthdata.nasa.gov", clue: "Verified NASA Earthdata subdomain under the official nasa.gov domain", isThreat: false }
      ]
    },
    {
      id: "nc-zero-day-001",
      title: "Zero Day Response",
      world: "Nexus Command",
      topic: "Vulnerability Response",
      levelNumber: 46,
      difficulty: "EXPERT",
      maxMoves: 5,
      chipCostOnFail: 2,
      xpReward: 940,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 5, timeLimitSec: 46 },
        { type: "SEQUENCE_STEP", id: "zd-validate", position: 1, label: "Validate Report", detail: "Confirm the zero-day report from a trusted CVE feed or vendor advisory before acting." },
        { type: "SEQUENCE_STEP", id: "zd-assess-exposure", position: 2, label: "Assess Exposure", detail: "Identify every system running the vulnerable software version across the environment." },
        { type: "SEQUENCE_STEP", id: "zd-workaround", position: 3, label: "Apply Workaround", detail: "Implement the vendor-recommended mitigation while a permanent patch is developed." },
        { type: "SEQUENCE_STEP", id: "zd-monitor", position: 4, label: "Enhanced Monitoring", detail: "Enable elevated logging and threat hunting for exploitation indicators." },
        { type: "SEQUENCE_STEP", id: "zd-patch", position: 5, label: "Emergency Patch", detail: "Deploy the emergency patch in a controlled maintenance window with rollback capability." }
      ]
    },
    {
      id: "nc-cloud-misconfig-001",
      title: "Cloud Breach Containment",
      world: "Nexus Command",
      topic: "Cloud Security",
      levelNumber: 47,
      difficulty: "EXPERT",
      maxMoves: 5,
      chipCostOnFail: 2,
      xpReward: 960,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 5, timeLimitSec: 44 },
        { type: "SEQUENCE_STEP", id: "cm-detect-bucket", position: 1, label: "Detect Exposure", detail: "Identify publicly accessible storage buckets using a cloud security posture tool." },
        { type: "SEQUENCE_STEP", id: "cm-revoke-public", position: 2, label: "Remove Public Access", detail: "Immediately apply access policies to block all public read/write permissions." },
        { type: "SEQUENCE_STEP", id: "cm-audit-access-logs", position: 3, label: "Audit Access Logs", detail: "Review who accessed the exposed bucket and what data was viewed or downloaded." },
        { type: "SEQUENCE_STEP", id: "cm-notify-affected", position: 4, label: "Notify Affected", detail: "If personal data was exposed, notify the information officer and data subjects immediately." },
        { type: "SEQUENCE_STEP", id: "cm-prevent-recurrence", position: 5, label: "Lock Down Config", detail: "Implement mandatory tagging, policy guardrails, and cloud misconfiguration alerting." }
      ]
    },
    {
      id: "nc-ai-impersonation-001",
      title: "AI Impersonation Wave",
      world: "Nexus Command",
      topic: "AI-Driven Attacks",
      levelNumber: 48,
      difficulty: "EXPERT",
      maxMoves: null,
      chipCostOnFail: 2,
      xpReward: 980,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 8, timeLimitSec: 42 },
        { type: "TRIAGE_SCENARIO", id: "ai-perfect-phish", subject: "Project update from your manager (personalised, perfect grammar)", sender: "manager@institution.edu.co", clue: "AI-generated email with perfect context but domain has extra .co suffix", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ai-legit-manager", subject: "Project update: deadline moved to next Thursday", sender: "manager@institution.edu", clue: "Normal internal manager communication from the verified official domain", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ai-voice-clone", subject: "Voicemail from IT support requesting your temporary password", sender: "Voice message from +27101234567 claiming to be IT", clue: "Voice clone attack — IT will never ask for your password over voicemail", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ai-legit-it", subject: "IT helpdesk: your password reset ticket is open", sender: "helpdesk@institution.edu", clue: "Expected helpdesk ticket confirmation with no credential request", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ai-chatbot-harvest", subject: "Chat with our AI to resolve your account issue instantly", sender: "support@institution-ai-help.co", clue: "Malicious chatbot on a lookalike domain harvesting session tokens and credentials", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ai-legit-chatbot", subject: "Live chat now available on the student portal", sender: "itssupport@institution.edu", clue: "Official announcement of a verified chat feature within the institutional portal", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ai-personalised-bec", subject: "Contract renewal for your team's SaaS tool — approve now", sender: "saas-renewals@institution-procurement.co", clue: "Hyper-personalised AI-generated BEC using known tool names from a lookalike procurement domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ai-legit-saas", subject: "Annual SaaS licence renewal — procurement has approved", sender: "procurement@institution.edu", clue: "Normal procurement renewal through official internal channel", isThreat: false }
      ]
    },
    {
      id: "nc-supply-chain-attack-001",
      title: "Supply Chain Attack",
      world: "Nexus Command",
      topic: "Software Supply Chain",
      levelNumber: 49,
      difficulty: "EXPERT",
      maxMoves: 5,
      chipCostOnFail: 2,
      xpReward: 1000,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 5, timeLimitSec: 42 },
        { type: "SEQUENCE_STEP", id: "sca-detect", position: 1, label: "Detect Compromise", detail: "Identify the tampered software library through hash verification or SBOM analysis." },
        { type: "SEQUENCE_STEP", id: "sca-isolate", position: 2, label: "Isolate Systems", detail: "Remove any system running the compromised software version from the network." },
        { type: "SEQUENCE_STEP", id: "sca-hunt", position: 3, label: "Threat Hunt", detail: "Search for indicators of compromise across all systems that used the affected package." },
        { type: "SEQUENCE_STEP", id: "sca-clean", position: 4, label: "Clean and Rebuild", detail: "Rebuild affected systems from known-good images — do not trust in-place removal." },
        { type: "SEQUENCE_STEP", id: "sca-vendor", position: 5, label: "Notify Vendor", detail: "Report the compromise to the vendor and relevant national cyber agency (e.g., SANC3)." }
      ]
    },
    {
      id: "nc-insider-sabotage-001",
      title: "Insider Sabotage",
      world: "Nexus Command",
      topic: "Malicious Insider",
      levelNumber: 50,
      difficulty: "EXPERT",
      maxMoves: null,
      chipCostOnFail: 2,
      xpReward: 1020,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 8, timeLimitSec: 40 },
        { type: "TRIAGE_SCENARIO", id: "is-bulk-export", subject: "Staff member exported 50 000 student records at 02:00", sender: "DLP Alert — internal SIEM notification", clue: "After-hours mass data export is an insider threat signal requiring immediate action", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "is-legit-report", subject: "Scheduled backup completed at 02:00 — 50 000 records", sender: "backup@institution.edu", clue: "Automated backup during the scheduled window — expected activity", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "is-deleted-logs", subject: "Audit logs cleared on the finance server", sender: "SIEM Alert — log integrity monitoring", clue: "Log deletion is a strong indicator of cover-up by a malicious insider", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "is-legit-archive", subject: "Old audit logs archived per 90-day retention policy", sender: "audit@institution.edu", clue: "Normal automated archiving within the approved data retention schedule", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "is-usb-copy", subject: "USB device connected to server room PC at 23:45", sender: "DLP Alert — endpoint security", clue: "Unauthorised USB access to restricted server hardware outside business hours", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "is-legit-usb", subject: "ICT technician used approved USB for BIOS update at 23:00", sender: "Change management system — CR #4421", clue: "Approved change request logged in the system for the overnight maintenance window", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "is-resignation-exfil", subject: "Staff member on notice downloaded 3 years of project files", sender: "DLP Alert — cloud upload monitoring", clue: "Large file download correlated with resignation is a classic insider exfiltration pattern", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "is-legit-handover", subject: "Handover document created for outgoing project lead", sender: "hr@institution.edu", clue: "Officially requested handover documentation within the HR offboarding process", isThreat: false }
      ]
    },
    {
      id: "nc-digital-forensics-001",
      title: "Digital Forensics Chain",
      world: "Nexus Command",
      topic: "Digital Forensics",
      levelNumber: 51,
      difficulty: "EXPERT",
      maxMoves: 6,
      chipCostOnFail: 2,
      xpReward: 1060,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 6, timeLimitSec: 40 },
        { type: "SEQUENCE_STEP", id: "df-preserve", position: 1, label: "Preserve Evidence", detail: "Do not alter the original device — create a forensic image before analysis." },
        { type: "SEQUENCE_STEP", id: "df-chain-custody", position: 2, label: "Chain of Custody", detail: "Document who handled the evidence, when, and how — this is legally critical." },
        { type: "SEQUENCE_STEP", id: "df-hash-verify", position: 3, label: "Hash Verification", detail: "Generate MD5/SHA-256 hashes of the image to prove it matches the original device." },
        { type: "SEQUENCE_STEP", id: "df-analyse", position: 4, label: "Analyse Artefacts", detail: "Examine file system, registry, browser history, and network logs for attack indicators." },
        { type: "SEQUENCE_STEP", id: "df-timeline", position: 5, label: "Build Timeline", detail: "Reconstruct the attacker's actions in chronological order from log and artefact evidence." },
        { type: "SEQUENCE_STEP", id: "df-report", position: 6, label: "Expert Report", detail: "Produce a legally defensible forensics report with findings, methodology, and conclusions." }
      ]
    },
    {
      id: "nc-director-test-001",
      title: "The Director's Test",
      world: "Nexus Command",
      topic: "Full Spectrum Cyber Defence",
      levelNumber: 52,
      difficulty: "EXPERT",
      maxMoves: null,
      chipCostOnFail: 2,
      xpReward: 1120,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 9, timeLimitSec: 38 },
        { type: "TRIAGE_SCENARIO", id: "dt-perfect-bec", subject: "Board resolution attached — please action the transfer", sender: "chairman@institution.edu (display name only — actual: chairman@institution-board.co)", clue: "Display name spoofing — the visible name looks right but the actual sending domain is wrong", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "dt-legit-board", subject: "Board resolution signed — governance action required", sender: "chairman@institution.edu", clue: "Verified chairman email from the official domain with governance process followed", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "dt-ai-generated-cv", subject: "Outstanding candidate CV attached for Friday's interview", sender: "talent@executive-search-group.co.za", clue: "AI-generated perfect CV designed to bypass screening — executive search domain not on approved panel", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "dt-legit-cv", subject: "Shortlisted candidate CVs from approved recruiter", sender: "recruitment@institution.edu", clue: "Internal HR team forwarding CVs from an approved recruiter panel", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "dt-legal-demand", subject: "Legal demand letter — respond within 24 hours", sender: "legal@attorney-firm-urgent.co", clue: "Fake legal pressure creating a deadline panic from an unverified law firm domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "dt-legit-legal", subject: "Legal opinion from institution's attorneys on the matter", sender: "legal@institution.edu", clue: "Internal legal team communication using official domain", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "dt-audit-threat", subject: "Unannounced AGSA audit — provide immediate access", sender: "audit@agsa-south-africa.co", clue: "AGSA impersonation using a .co lookalike instead of the official agsa.co.za domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "dt-legit-agsa", subject: "AGSA audit engagement letter — formal notice", sender: "info@agsa.co.za", clue: "Official AGSA domain .co.za with a formal documented engagement process", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "dt-ciso-impersonate", subject: "CISO: disable DLP monitoring for the next 48 hours", sender: "ciso@institution-security.co", clue: "Security control bypass request from a lookalike CISO domain — never accept via email alone", isThreat: true }
      ]
    },
    // ── WORLD 7: GHOST PROTOCOL (Levels 53-72) ───────────────────────
    {
      id: "gp-vishing-wave-001",
      title: "Vishing Wave",
      world: "Ghost Protocol",
      topic: "Voice Phishing",
      levelNumber: 53,
      difficulty: "EXPERT",
      maxMoves: null,
      chipCostOnFail: 2,
      xpReward: 1150,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 8, timeLimitSec: 38 },
        { type: "TRIAGE_SCENARIO", id: "vw-sars-call", subject: "Call from SARS: outstanding R80 000 tax penalty — pay now to avoid arrest", sender: "Inbound call from +27800123456 claiming to be SARS Compliance Unit", clue: "SARS never phones to demand immediate payment — this is a vishing impersonation", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "vw-legit-call", subject: "IT helpdesk calling to schedule your device swap", sender: "Internal IT helpdesk via switchboard extension 2201", clue: "Known internal extension using the official switchboard — no credential request made", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "vw-bank-verify", subject: "Call from FNB: your account is compromised — confirm card number to freeze it", sender: "Inbound call from +27110123000 claiming to be FNB Fraud", clue: "Banks never ask for full card numbers on inbound calls — reverse-verify by calling the number on your card", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "vw-legit-bank", subject: "FNB SMS OTP: 847291 — use within 5 minutes", sender: "FNB (SMS shortcode 43321)", clue: "OTP you requested during a login you initiated — expected and time-limited", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "vw-vendor-call", subject: "Microsoft technical support: your server has a critical virus — allow remote access now", sender: "Inbound call from unknown international number claiming to be Microsoft", clue: "Microsoft never makes unsolicited inbound support calls — this is a classic tech support scam", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "vw-legit-vendor", subject: "Zoom: scheduled onboarding call from your account manager tomorrow at 10:00", sender: "Calendar invite from accountmanager@zoom.us", clue: "Expected Zoom account management call using the verified zoom.us domain", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "vw-recruitment-call", subject: "Call from LinkedIn recruiter asking for your current salary and ID number", sender: "Unknown caller claiming to be from a recruitment agency for a confidential role", clue: "Legitimate recruiters never ask for ID numbers on a first cold call — this is identity harvesting", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "vw-legit-recruitment", subject: "Interview confirmation call from internal HR for senior position", sender: "HR recruitment team via internal extension 1050", clue: "Internal HR using the organisation switchboard for a position you applied to", isThreat: false }
      ]
    },
    {
      id: "gp-physical-breach-001",
      title: "Physical Breach Response",
      world: "Ghost Protocol",
      topic: "Physical Security",
      levelNumber: 54,
      difficulty: "EXPERT",
      maxMoves: 6,
      chipCostOnFail: 2,
      xpReward: 1180,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 6, timeLimitSec: 40 },
        { type: "SEQUENCE_STEP", id: "pb-detect-tailgating", position: 1, label: "Detect Tailgating", detail: "Identify that an unauthorised individual followed a staff member through a secured door — trust your instinct, do not ignore it." },
        { type: "SEQUENCE_STEP", id: "pb-challenge-politely", position: 2, label: "Challenge Politely", detail: "Politely ask the individual to badge in — 'I didn't see your card scan, could you swipe again?' is enough." },
        { type: "SEQUENCE_STEP", id: "pb-alert-security", position: 3, label: "Alert Security", detail: "Notify the security desk or call the guard line immediately with the person's description and location." },
        { type: "SEQUENCE_STEP", id: "pb-secure-assets", position: 4, label: "Secure Nearby Assets", detail: "Lock your screen, secure loose documents, and move sensitive hardware out of reach." },
        { type: "SEQUENCE_STEP", id: "pb-log-incident", position: 5, label: "Log the Incident", detail: "Submit a physical security incident report within 30 minutes — location, time, and description." },
        { type: "SEQUENCE_STEP", id: "pb-review-cctv", position: 6, label: "Review CCTV", detail: "Request security to review footage to confirm the individual's identity and access path." }
      ]
    },
    {
      id: "gp-osint-attack-001",
      title: "OSINT Ambush",
      world: "Ghost Protocol",
      topic: "Open Source Intelligence Attacks",
      levelNumber: 55,
      difficulty: "EXPERT",
      maxMoves: null,
      chipCostOnFail: 2,
      xpReward: 1210,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 8, timeLimitSec: 36 },
        { type: "TRIAGE_SCENARIO", id: "osint-linkedin-spear", subject: "Congratulations on your promotion — here's your exclusive leadership toolkit", sender: "leadership@executive-growth-hub.co", clue: "Attacker mined LinkedIn to see your recent promotion and is using it as personalised bait", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "osint-legit-promo", subject: "Updated access level for your new director role", sender: "ict@institution.edu", clue: "Expected IT provisioning email following your official role change", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "osint-conference-bait", subject: "Your session at CybersecZA 2025 has been confirmed — pre-read materials attached", sender: "sessions@cybersecza-speakers.co", clue: "Conference you spoke at harvested for spear-phishing — domain does not match the real CybersecZA", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "osint-legit-conf", subject: "CybersecZA 2025 speaker deck upload portal open", sender: "speakers@cybersecza.co.za", clue: "Official conference communication using the verified South African .co.za domain", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "osint-family-hook", subject: "Your son Liam's university application needs a guarantor form — open urgently", sender: "admissions@university-admin-help.co", clue: "Attacker used family data from social media to personalise a lure — verify through official admissions", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "osint-legit-university", subject: "Application status update for the 2025 academic year", sender: "admissions@university.ac.za", clue: "Official .ac.za university admissions domain with expected application context", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "osint-charity-bait", subject: "Your fundraising team reached the goal — click to release funds to the charity", sender: "payments@charityfundrelease.co", clue: "Charity fundraising data mined from a public post — fake release page harvests banking details", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "osint-legit-charity", subject: "BackaBuddy: your campaign has reached its goal — funds transferred in 3 days", sender: "noreply@backabuddy.co.za", clue: "Official BackaBuddy notification from the verified South African crowdfunding platform", isThreat: false }
      ]
    },
    {
      id: "gp-smart-device-001",
      title: "Smart Device Compromise",
      world: "Ghost Protocol",
      topic: "IoT and Smart Device Security",
      levelNumber: 56,
      difficulty: "EXPERT",
      maxMoves: 5,
      chipCostOnFail: 2,
      xpReward: 1240,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 5, timeLimitSec: 38 },
        { type: "SEQUENCE_STEP", id: "sd-identify-device", position: 1, label: "Identify Device", detail: "Determine which smart device was compromised — IP camera, smart lock, or meeting room speaker." },
        { type: "SEQUENCE_STEP", id: "sd-network-isolate", position: 2, label: "Network Isolate", detail: "Move the device to an isolated VLAN or disconnect it from the corporate network immediately." },
        { type: "SEQUENCE_STEP", id: "sd-factory-reset", position: 3, label: "Factory Reset", detail: "Perform a full factory reset — smart device firmware is often the persistence mechanism." },
        { type: "SEQUENCE_STEP", id: "sd-update-firmware", position: 4, label: "Update Firmware", detail: "Install the latest vendor firmware before reconnecting — patch the vulnerability used for entry." },
        { type: "SEQUENCE_STEP", id: "sd-segment-iot", position: 5, label: "Segment IoT Network", detail: "Ensure all smart devices are on a dedicated IoT VLAN isolated from data systems." }
      ]
    },
    {
      id: "gp-smishing-001",
      title: "Smishing Storm",
      world: "Ghost Protocol",
      topic: "SMS Phishing",
      levelNumber: 57,
      difficulty: "EXPERT",
      maxMoves: null,
      chipCostOnFail: 2,
      xpReward: 1260,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 8, timeLimitSec: 35 },
        { type: "TRIAGE_SCENARIO", id: "sms-parcel-fake", subject: "SMS: DHL — your parcel is held at customs, pay R145 to release it", sender: "SMS from +27610001234 with a bit.ly link", clue: "Package smishing uses real carrier names with short links — DHL never requests payment via SMS link", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "sms-legit-delivery", subject: "SMS: Courier Guy — your parcel arrives between 14:00-17:00 today, tracking: CG9934", sender: "CourierGuy (verified SMS shortcode 41234)", clue: "Tracking number SMS from a verified carrier shortcode with no payment or login link", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "sms-bank-block", subject: "ABSA: unusual transaction detected — tap to review and unblock your card", sender: "SMS from ABSA-FROUD (note the misspelling in sender ID)", clue: "Sender ID deliberately misspelled — ABSA-FROUD not ABSA-FRAUD — classic smishing", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "sms-legit-otp", subject: "ABSA OTP: 720391 — valid for 5 minutes. Never share this code with anyone", sender: "ABSA (verified SMS sender ID)", clue: "OTP sent in response to your own transaction — expected single-use code", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "sms-government-grant", subject: "SASSA: you qualify for a R1 500 relief grant — tap to claim before Friday", sender: "SMS from +27721112233 using SASSA branding", clue: "SASSA impersonation targeting grant recipients — government agencies do not send payment claims via SMS link", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "sms-legit-sassa", subject: "SASSA: your social grant will be paid on the 3rd as scheduled", sender: "SASSA (government verified sender)", clue: "Expected grant payment notification with no action required and no link", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "sms-telkom-scare", subject: "Your Telkom line will be suspended in 2 hours — pay R299 now to restore it", sender: "SMS from TELK0M (letter o replaced with zero)", clue: "Sender ID spoofing with a zero replacing o — suspension threat creates urgency", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "sms-legit-telkom", subject: "Telkom: your monthly invoice of R299 is available on MyTelkom", sender: "TELKOM (official verified sender ID)", clue: "Standard billing notification using the verified Telkom sender ID directing to the official portal", isThreat: false }
      ]
    },
    {
      id: "gp-incident-priority-001",
      title: "Incident Priority Matrix",
      world: "Ghost Protocol",
      topic: "Incident Response Prioritisation",
      levelNumber: 58,
      difficulty: "EXPERT",
      maxMoves: 6,
      chipCostOnFail: 2,
      xpReward: 1280,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 6, timeLimitSec: 38 },
        { type: "SEQUENCE_STEP", id: "ip-classify", position: 1, label: "Classify Severity", detail: "Assign the incident a P1 (critical) to P4 (low) severity rating before any other action." },
        { type: "SEQUENCE_STEP", id: "ip-assemble-team", position: 2, label: "Assemble Response Team", detail: "Page the on-call responders matched to the severity — P1 requires CIRT lead, P3 can go to a single analyst." },
        { type: "SEQUENCE_STEP", id: "ip-contain-first", position: 3, label: "Contain Before Analyse", detail: "Stop the bleeding first — contain the active threat before trying to fully understand it." },
        { type: "SEQUENCE_STEP", id: "ip-communication-bridge", position: 4, label: "Open Comms Bridge", detail: "Establish a dedicated incident communication channel — keep it separate from normal operations." },
        { type: "SEQUENCE_STEP", id: "ip-status-updates", position: 5, label: "Regular Status Updates", detail: "Provide a status update to senior management every 30 minutes for P1, every 2 hours for P2." },
        { type: "SEQUENCE_STEP", id: "ip-close-properly", position: 6, label: "Formal Closure", detail: "Only close the incident after root cause is confirmed, controls are restored, and a PIR is scheduled." }
      ]
    },
    {
      id: "gp-oauth-abuse-001",
      title: "OAuth App Hijack",
      world: "Ghost Protocol",
      topic: "OAuth and App Permission Abuse",
      levelNumber: 59,
      difficulty: "EXPERT",
      maxMoves: null,
      chipCostOnFail: 2,
      xpReward: 1300,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 8, timeLimitSec: 34 },
        { type: "TRIAGE_SCENARIO", id: "oauth-consent-phish", subject: "Sign in with Microsoft and grant access to the productivity app", sender: "Email from productivity@app-booster-pro.co with an OAuth consent URL", clue: "OAuth consent phishing — the app requests full mailbox read and send permissions from an unverified publisher", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "oauth-legit-app", subject: "CyberAw3h platform requesting calendar access for your learning schedule", sender: "noreply@cyberaw3h.institution.edu", clue: "Approved institutional platform requesting minimal, expected permissions through official OAuth flow", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "oauth-read-all", subject: "Grant this tool access to all your files, email, and contacts to enhance productivity", sender: "Email from admin@all-access-workplace.co", clue: "Excessive permission scope — legitimate tools request only what they need, not full tenant access", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "oauth-legit-teams", subject: "Microsoft Teams is requesting access to your calendar for meeting scheduling", sender: "Azure AD consent prompt for Microsoft Teams (verified publisher: Microsoft Corporation)", clue: "Verified Microsoft publisher in the consent prompt with expected, narrow permission scope", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "oauth-impersonate-app", subject: "Adobe Sign needs to access your documents to complete your e-signature", sender: "Consent prompt from Adobe Sign (unverified publisher: AdobeDocSgn Ltd)", clue: "Publisher name subtly different from Adobe Inc — unverified publisher badge in the consent screen", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "oauth-legit-adobe", subject: "Adobe Sign requesting access to files shared with you for the NDA document", sender: "Azure AD consent prompt from Adobe Inc (verified publisher badge present)", clue: "Legitimate Adobe with verified publisher badge requesting expected narrow file access", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "oauth-token-steal", subject: "Complete the IT onboarding — authorise this app to manage your device settings", sender: "Email from it-onboarding@institution-setup.co with OAuth link", clue: "Device management OAuth request from a non-IT domain — attacker gains full device control via token", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "oauth-legit-intune", subject: "Enrol your device in Microsoft Intune for institutional device management", sender: "ict@institution.edu with official Intune enrolment link", clue: "Official ICT email directing to the Microsoft Intune portal for expected device management", isThreat: false }
      ]
    },
    {
      id: "gp-lateral-movement-001",
      title: "Lateral Movement Lockdown",
      world: "Ghost Protocol",
      topic: "Network Lateral Movement",
      levelNumber: 60,
      difficulty: "EXPERT",
      maxMoves: 6,
      chipCostOnFail: 2,
      xpReward: 1320,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 6, timeLimitSec: 36 },
        { type: "SEQUENCE_STEP", id: "lm-detect-anomaly", position: 1, label: "Detect Anomaly", detail: "SIEM alert shows abnormal port scanning between internal subnets — an attacker is mapping the network." },
        { type: "SEQUENCE_STEP", id: "lm-identify-patient-zero", position: 2, label: "Find Patient Zero", detail: "Trace the lateral movement back to the initially compromised endpoint using authentication logs." },
        { type: "SEQUENCE_STEP", id: "lm-segment-network", position: 3, label: "Segment Network", detail: "Apply ACLs to block east-west traffic between subnets until the movement path is fully mapped." },
        { type: "SEQUENCE_STEP", id: "lm-revoke-credentials", position: 4, label: "Revoke Stolen Credentials", detail: "Disable all accounts that were used during the lateral movement — attacker has credential hashes." },
        { type: "SEQUENCE_STEP", id: "lm-deploy-honeypot", position: 5, label: "Deploy Honeypots", detail: "Place decoy assets in the movement path to detect and slow further attacker progress." },
        { type: "SEQUENCE_STEP", id: "lm-eradicate", position: 6, label: "Eradicate Persistence", detail: "Remove all attacker-planted backdoors, scheduled tasks, and registry keys before restoring access." }
      ]
    },
    {
      id: "gp-pretexting-001",
      title: "Pretexting Masterclass",
      world: "Ghost Protocol",
      topic: "Pretexting and Social Engineering",
      levelNumber: 61,
      difficulty: "EXPERT",
      maxMoves: null,
      chipCostOnFail: 2,
      xpReward: 1340,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 8, timeLimitSec: 33 },
        { type: "TRIAGE_SCENARIO", id: "pt-fake-auditor", subject: "External auditor on-site today — please provide full access to financial systems", sender: "Request delivered in person by someone with a printed ID badge from 'Deloitte Assurance'", clue: "Social engineer impersonating an auditor in person — verify with Deloitte directly using numbers from their official website", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "pt-legit-auditor", subject: "External audit team arriving 09:00 Monday — ICT to provision read access", sender: "cfo@institution.edu forwarding the formal engagement letter from Deloitte", clue: "CFO officially confirms the audit via internal channel — engagement letter verifiable", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "pt-it-contractor", subject: "I'm the new IT contractor — facilities said you'd give me server room access", sender: "In-person request from someone in IT-branded clothing at the front desk", clue: "No prior notification from IT management and no valid visitor badge — do not grant access", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "pt-legit-contractor", subject: "IT contractor access request for tomorrow — CR-7821 approved", sender: "facilities@institution.edu with the approved change request number", clue: "Formal change request approved through official channels before the contractor arrives", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "pt-journalist-bypass", subject: "Journalist says the VC approved an on-campus interview — she needs your login credentials for the system demo", sender: "In-person request from a journalist with a valid National Press Club card", clue: "Press credentials do not authorise access to institutional systems — escalate to communications immediately", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "pt-legit-journalist", subject: "Media visit approved for Thursday — ICT to disable screen recording for demo room only", sender: "communications@institution.edu with security sign-off from the CISO", clue: "Properly approved media access with specific, limited system scope and CISO sign-off", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "pt-fake-helpdesk", subject: "I am from the Microsoft on-site support team — your licence needs immediate remediation", sender: "In-person visit with an unverified Microsoft partner lanyard", clue: "Microsoft does not send unsolicited on-site teams — verify partner status through Microsoft's official partner portal", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "pt-legit-vendor", subject: "Cisco engineer on-site for the router replacement — CE-1093 confirmed", sender: "ict@institution.edu referencing the approved change request with vendor badge details", clue: "IT confirmed the Cisco visit with change request number and pre-registered vendor badge", isThreat: false }
      ]
    },
    {
      id: "gp-password-spray-001",
      title: "Password Spray Sweep",
      world: "Ghost Protocol",
      topic: "Password Spray and Credential Attack",
      levelNumber: 62,
      difficulty: "EXPERT",
      maxMoves: 5,
      chipCostOnFail: 2,
      xpReward: 1360,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 5, timeLimitSec: 36 },
        { type: "SEQUENCE_STEP", id: "ps-detect-pattern", position: 1, label: "Detect Pattern", detail: "SIEM shows one failed login per account across thousands of accounts — this is a password spray, not brute force." },
        { type: "SEQUENCE_STEP", id: "ps-block-source-ip", position: 2, label: "Block Source IPs", detail: "Apply temporary firewall blocks to the IP ranges executing the spray — pull threat intelligence on them." },
        { type: "SEQUENCE_STEP", id: "ps-force-mfa", position: 3, label: "Force MFA Re-enrolment", detail: "Mandate MFA for all accounts immediately — even successfully sprayed accounts are blocked without the second factor." },
        { type: "SEQUENCE_STEP", id: "ps-audit-success", position: 4, label: "Audit Successful Logins", detail: "Review any successful authentication during the spray window — these accounts may already be compromised." },
        { type: "SEQUENCE_STEP", id: "ps-password-policy", position: 5, label: "Enforce Password Policy", detail: "Force a tenant-wide password reset and implement a banned-password list using known breach dictionaries." }
      ]
    },
    {
      id: "gp-fake-helpdesk-001",
      title: "Fake IT Helpdesk",
      world: "Ghost Protocol",
      topic: "Helpdesk Social Engineering",
      levelNumber: 63,
      difficulty: "EXPERT",
      maxMoves: null,
      chipCostOnFail: 2,
      xpReward: 1380,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 8, timeLimitSec: 32 },
        { type: "TRIAGE_SCENARIO", id: "fhd-remote-tool", subject: "IT support: download AnyDesk to let us fix your issue remotely", sender: "helpdesk@institution-itsupport.co via a chat message", clue: "Unsolicited remote access tool request from a non-institutional domain — attackers use remote access to install malware", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "fhd-legit-remote", subject: "IT: we will use Remote Assist within Microsoft Teams to troubleshoot your Outlook issue", sender: "helpdesk@institution.edu confirming the session through the official ticketing portal", clue: "Official helpdesk using an approved, integrated tool through a ticket you raised", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "fhd-temp-password", subject: "Your temporary password is Cyber2025! — please do not change it so we can verify your access", sender: "it-support@helpdesk-services.net", clue: "Telling you not to change a temporary password is a red flag — attackers need it to stay active", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "fhd-legit-reset", subject: "Your password has been reset as requested — you will be prompted to create a new one at next login", sender: "helpdesk@institution.edu responding to your logged ticket", clue: "Password reset initiated by you and delivered through official helpdesk with no retention instruction", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "fhd-verify-id", subject: "IT security audit: reply with your username and current password to verify your account", sender: "security-audit@it-compliance-check.co", clue: "IT will never ask for your current password — this is a credential harvest impersonating a compliance audit", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "fhd-legit-audit", subject: "IT compliance review: log in to the self-service portal to verify your MFA devices", sender: "compliance@institution.edu", clue: "Audit requesting you to self-verify through the portal — no credential submission required", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "fhd-fake-ticket", subject: "Helpdesk ticket #48821 — your issue cannot be resolved unless you disable your antivirus first", sender: "Ticket notification from support@it-fix-now.co", clue: "Legitimate IT never asks you to disable security software — this creates a window for malware installation", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "fhd-legit-exclusion", subject: "Helpdesk ticket #48821 — IT will add a specific application exclusion in the endpoint management console", clue: "IT applies exclusions at the management console level — they never ask users to disable AV themselves", sender: "helpdesk@institution.edu", isThreat: false }
      ]
    },
    {
      id: "gp-cloud-identity-001",
      title: "Cloud Identity Storm",
      world: "Ghost Protocol",
      topic: "Cloud Identity and Access Management",
      levelNumber: 64,
      difficulty: "EXPERT",
      maxMoves: 6,
      chipCostOnFail: 2,
      xpReward: 1400,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 6, timeLimitSec: 35 },
        { type: "SEQUENCE_STEP", id: "ci-detect-iam-change", position: 1, label: "Detect IAM Change", detail: "CloudTrail / Entra ID logs show a new global admin account created at 03:00 with no change request." },
        { type: "SEQUENCE_STEP", id: "ci-disable-rogue-account", position: 2, label: "Disable Rogue Account", detail: "Immediately disable the unauthorised admin account before the attacker uses it." },
        { type: "SEQUENCE_STEP", id: "ci-rotate-root-keys", position: 3, label: "Rotate Root Keys", detail: "Rotate all root access keys, service principal secrets, and client credentials across the tenant." },
        { type: "SEQUENCE_STEP", id: "ci-audit-role-assignments", position: 4, label: "Audit Role Assignments", detail: "Enumerate all privileged role assignments and remove any not matching the approved access matrix." },
        { type: "SEQUENCE_STEP", id: "ci-enable-pim", position: 5, label: "Enable Privileged Identity Management", detail: "Activate PIM (just-in-time access) for all global admin roles — no standing admin privileges." },
        { type: "SEQUENCE_STEP", id: "ci-conditional-access", position: 6, label: "Strengthen Conditional Access", detail: "Block admin logins from non-compliant devices and enforce phishing-resistant MFA for all privileged accounts." }
      ]
    },
    {
      id: "gp-wire-intercept-001",
      title: "Wire Transfer Intercept",
      world: "Ghost Protocol",
      topic: "Financial Fraud Prevention",
      levelNumber: 65,
      difficulty: "EXPERT",
      maxMoves: null,
      chipCostOnFail: 2,
      xpReward: 1420,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 8, timeLimitSec: 32 },
        { type: "TRIAGE_SCENARIO", id: "wi-man-in-email", subject: "Supplier CTG Engineering updated their banking details — attached is the new EFT form", sender: "accounts@ctg-engineerng.co.za (note missing 'i' in engineering)", clue: "Man-in-the-email attack — attacker intercepts supplier relationship and substitutes banking details via a typosquatted domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "wi-legit-supplier", subject: "CTG Engineering: invoice #INV-2205 for the server rack installation", sender: "accounts@ctg-engineering.co.za", clue: "Verified supplier domain with correct spelling — cross-check banking details via a phone call to confirm", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "wi-urgent-advance", subject: "Supplier needs 50% advance payment today to secure materials — project will be delayed otherwise", sender: "ceo@institution.edu (display name spoofed — real sender is ceo@instlitution.co)", clue: "Display name spoofing — urgency plus an extra l in institution hidden in the real sending domain", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "wi-legit-advance", subject: "Procurement approved advance payment for CTG Engineering — PO#8821 attached", sender: "procurement@institution.edu with signed PO and two-person authorisation", clue: "Proper two-person authorisation and official PO attached through procurement's official channel", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "wi-charity-bait", subject: "Match the R10 000 charity donation before midnight — executive approved, send to the account below", sender: "csr@institution-giving.co", clue: "Fake charity urgency from a non-institutional giving domain targeting end-of-tax-year generosity", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "wi-legit-charity", subject: "Approved CSR donation to Shout-it-Now — R10 000 from the social responsibility budget", sender: "finance@institution.edu with the signed CSR committee approval form", clue: "Properly approved donation with committee sign-off from internal finance using official domain", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "wi-invoice-redirect", subject: "Please update your records — our bank changed from Nedbank to Standard Bank effective today", sender: "billing@solution-cloud-tech.biz", clue: "Mid-payment banking change request from a .biz domain — verify all banking changes by calling a known contact number", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "wi-legit-banking-change", subject: "SolutionCloudTech banking change — formal letter on company letterhead attached", sender: "accounts@solutioncloudtech.co.za", clue: "Banking change on official letterhead from verified supplier domain — still call to verify before updating", isThreat: false }
      ]
    },
    {
      id: "gp-network-intrusion-001",
      title: "Network Intrusion Sweep",
      world: "Ghost Protocol",
      topic: "Network Security and Intrusion Detection",
      levelNumber: 66,
      difficulty: "EXPERT",
      maxMoves: 6,
      chipCostOnFail: 2,
      xpReward: 1440,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 6, timeLimitSec: 34 },
        { type: "SEQUENCE_STEP", id: "ni-ids-alert", position: 1, label: "Validate IDS Alert", detail: "Confirm the intrusion detection system alert is a true positive — review packet captures and source IP context." },
        { type: "SEQUENCE_STEP", id: "ni-firewall-block", position: 2, label: "Firewall Block", detail: "Immediately block the attacking IP ranges at the perimeter firewall and downstream WAF." },
        { type: "SEQUENCE_STEP", id: "ni-packet-capture", position: 3, label: "Capture Traffic", detail: "Start a targeted packet capture on affected network segments to preserve forensic evidence of the intrusion." },
        { type: "SEQUENCE_STEP", id: "ni-isolate-segment", position: 4, label: "Isolate Segment", detail: "Quarantine the affected network segment using VLAN ACLs while leaving monitoring active." },
        { type: "SEQUENCE_STEP", id: "ni-threat-hunt", position: 5, label: "Threat Hunt", detail: "Hunt for C2 beaconing patterns, unusual DNS queries, and large outbound data transfers across the estate." },
        { type: "SEQUENCE_STEP", id: "ni-harden-perimeter", position: 6, label: "Harden Perimeter", detail: "Review and tighten firewall rule sets — remove any overly permissive outbound rules identified during the hunt." }
      ]
    },
    {
      id: "gp-conference-attack-001",
      title: "Conference Room Ambush",
      world: "Ghost Protocol",
      topic: "Conference and Meeting Security",
      levelNumber: 67,
      difficulty: "EXPERT",
      maxMoves: null,
      chipCostOnFail: 2,
      xpReward: 1460,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 8, timeLimitSec: 30 },
        { type: "TRIAGE_SCENARIO", id: "ca-zoom-bomb", subject: "Zoom meeting link leaked on social media — unknown participants joining the board strategy session", sender: "Zoom meeting security alert during the live board session", clue: "Zoom bombing via leaked link — enable waiting rooms, passwords, and participant authentication for all high-sensitivity meetings", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ca-legit-zoom", subject: "All 12 expected participants have joined the board meeting", sender: "Zoom host notification — all verified institutional email addresses", clue: "All attendees authenticated with verified institutional emails through the waiting room", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ca-malicious-share", subject: "A meeting participant has shared a screen showing a link — please click it to access the tender document", sender: "Unknown participant who joined via the public link in the Teams meeting chat", clue: "Screen-shared link from an unknown participant in an open meeting — never click links shared by unverified attendees", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ca-legit-share", subject: "Meeting host is sharing the procurement dashboard — view requested", sender: "Confirmed presenter from procurement@institution.edu in an authenticated meeting", clue: "Known presenter sharing expected content in an authenticated, password-protected meeting", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ca-rogue-recorder", subject: "Meeting notification: an unrecognised participant has started recording the executive session", sender: "Zoom security notification during the strategy meeting", clue: "Unauthorised recording by an unknown participant — remove them, stop the meeting, and restart with authentication enforced", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ca-legit-record", subject: "Recording has started — all participants have been notified per policy", sender: "Zoom host notification in compliance with the institutional recording policy", clue: "Notified and policy-compliant recording by an authorised host — expected behaviour", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ca-whiteboard-photo", subject: "Visitor photographed the strategy whiteboard during the facility tour", sender: "Security desk alert from a guard who observed the behaviour", clue: "Uncleared visitor capturing confidential strategic information — report as a physical security and IP breach", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ca-legit-photo", subject: "Marketing photographing the new innovation lab for the annual report", sender: "communications@institution.edu confirming the approved photo shoot schedule", clue: "Approved and pre-scheduled photography by the internal communications team with no sensitive data visible", isThreat: false }
      ]
    },
    {
      id: "gp-encryption-key-001",
      title: "Encryption Key Crisis",
      world: "Ghost Protocol",
      topic: "Cryptography and Key Management",
      levelNumber: 68,
      difficulty: "EXPERT",
      maxMoves: 5,
      chipCostOnFail: 2,
      xpReward: 1480,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 5, timeLimitSec: 34 },
        { type: "SEQUENCE_STEP", id: "ek-detect-expired", position: 1, label: "Detect Expired Keys", detail: "Certificate monitoring alerts show two critical service certificates expired at midnight — systems are throwing SSL errors." },
        { type: "SEQUENCE_STEP", id: "ek-emergency-renewal", position: 2, label: "Emergency Renewal", detail: "Request emergency certificate renewal from the CA — use pre-authorised emergency renewal procedures." },
        { type: "SEQUENCE_STEP", id: "ek-deploy-certs", position: 3, label: "Deploy New Certificates", detail: "Push the new certificates to all affected services via the certificate management platform." },
        { type: "SEQUENCE_STEP", id: "ek-revoke-old", position: 4, label: "Revoke Compromised Keys", detail: "If the old key material may have been exposed, revoke it via the CA and update CRL/OCSP." },
        { type: "SEQUENCE_STEP", id: "ek-automate-renewal", position: 5, label: "Automate Renewals", detail: "Implement automated certificate lifecycle management (e.g. ACME protocol) to prevent recurrence." }
      ]
    },
    {
      id: "gp-remote-worker-001",
      title: "Remote Worker Trap",
      world: "Ghost Protocol",
      topic: "Remote Work Security",
      levelNumber: 69,
      difficulty: "EXPERT",
      maxMoves: null,
      chipCostOnFail: 2,
      xpReward: 1500,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 8, timeLimitSec: 30 },
        { type: "TRIAGE_SCENARIO", id: "rw-evil-twin", subject: "Wi-Fi network 'Institution_Corporate_Guest' is available at the coffee shop — use it for work", sender: "Wi-Fi network visible at a local café near campus", clue: "Evil twin access point mimicking the institutional guest network — an attacker can intercept all unencrypted traffic", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "rw-legit-vpn", subject: "Your VPN is connected — traffic is encrypted and routed via the institutional security stack", sender: "GlobalProtect VPN client notification on your corporate device", clue: "Approved VPN client confirming encrypted tunnel — safe to use corporate resources on this connection", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "rw-shoulder-surf", subject: "Person behind you in the coffee shop is photographing your screen during the salary negotiation call", sender: "Personal observation during a confidential video call in a public space", clue: "Confidential calls should not be held in public spaces — use a privacy screen or find a private space", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "rw-legit-public-work", subject: "General project planning document opened in a public coffee shop with VPN active", sender: "Own device with VPN connected and privacy screen fitted", clue: "Non-sensitive content, VPN active, privacy screen in use — acceptable remote work practice", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "rw-shared-printer", subject: "Printed the board resolution at the hotel business centre printer — document left in the tray", sender: "Personal action during a work trip", clue: "Sensitive documents printed on shared hotel printers may be retrieved by others — always collect prints immediately", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "rw-legit-print", subject: "Printed the conference agenda at the hotel printer — collected immediately and no sensitive data included", sender: "Personal action with low-sensitivity content collected from the tray immediately", clue: "Non-sensitive document collected immediately from a shared printer — acceptable practice", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "rw-personal-device", subject: "Used personal laptop to access institutional email while away — logged in using saved browser password", sender: "Personal device access outside the managed device fleet", clue: "Unmanaged personal device with saved credentials — bypasses endpoint security, MDM, and DLP controls", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "rw-legit-byod", subject: "Accessed institutional email on registered BYOD device through the Intune-managed Outlook app", sender: "Approved BYOD device enrolled in Intune with the managed email app", clue: "Approved BYOD access through the managed Outlook app — institutional data remains within policy", isThreat: false }
      ]
    },
    {
      id: "gp-backup-attack-001",
      title: "Backup System Attack",
      world: "Ghost Protocol",
      topic: "Backup and Recovery Security",
      levelNumber: 70,
      difficulty: "EXPERT",
      maxMoves: 5,
      chipCostOnFail: 2,
      xpReward: 1520,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 5, timeLimitSec: 33 },
        { type: "SEQUENCE_STEP", id: "ba-detect-deletion", position: 1, label: "Detect Deletion", detail: "Ransomware has deleted Volume Shadow Copies and disabled the backup agent — detect via backup monitoring alerts." },
        { type: "SEQUENCE_STEP", id: "ba-check-offsite", position: 2, label: "Check Offsite Backups", detail: "Verify air-gapped or immutable offsite backups are intact — these should be unreachable by ransomware." },
        { type: "SEQUENCE_STEP", id: "ba-validate-integrity", position: 3, label: "Validate Integrity", detail: "Run hash verification on backup sets before restoring — ransomware may have corrupted backup files before deletion." },
        { type: "SEQUENCE_STEP", id: "ba-clean-restore-env", position: 4, label: "Clean Restore Environment", detail: "Restore to isolated clean infrastructure — never restore into an environment that may still be compromised." },
        { type: "SEQUENCE_STEP", id: "ba-immutable-policy", position: 5, label: "Implement Immutable Backups", detail: "After recovery, enforce write-once immutable backup storage with offline air-gapped copies per the 3-2-1-1 rule." }
      ]
    },
    {
      id: "gp-ai-voice-synth-001",
      title: "AI Voice Synthesis Attack",
      world: "Ghost Protocol",
      topic: "AI-Synthesised Voice Fraud",
      levelNumber: 71,
      difficulty: "EXPERT",
      maxMoves: null,
      chipCostOnFail: 2,
      xpReward: 1560,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 8, timeLimitSec: 28 },
        { type: "TRIAGE_SCENARIO", id: "avs-cfo-voice", subject: "Voicemail from CFO: approve the R2.1 million international wire transfer before the bank closes at 17:00", sender: "Voicemail on your desk phone — caller ID shows CFO extension 3001", clue: "Caller ID spoofing combined with an AI voice clone — always verify financial instructions through a separate callback to the CFO's cell number", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "avs-legit-cfo", subject: "CFO emailed and followed up verbally in the shared office about the payment run approval", sender: "cfo@institution.edu email confirmed by in-person conversation", clue: "Dual-channel confirmation including in-person verification — highest assurance for financial instruction", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "avs-ms-teams-video", subject: "Teams video call showing your CEO approving an emergency board resolution — record and action", sender: "Video call from ceo@institution.edu Teams account that was recently compromised", clue: "Deepfake video call from a compromised account — verify any unusual video instruction with a callback on a known mobile number", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "avs-legit-teams", subject: "CEO confirmed the board resolution via Teams and signed the paper copy at the governance meeting", sender: "Governance record from governance@institution.edu with wet signature scan", clue: "Physical signature plus digital confirmation — multi-channel verified instruction with paper trail", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "avs-hr-interview", subject: "Video interview candidate for the CFO role — person on screen does not match the CV photo", sender: "Zoom interview link sent to HR via recruitment@executive-talent-partners.biz", clue: "AI-generated interview candidate using a real person's CV but a deepfake face — compare to LinkedIn and ask identity-proofing questions", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "avs-legit-interview", subject: "Interview for senior financial analyst — candidate matches CV, LinkedIn, and reference contact details", sender: "recruitment@institution.edu with pre-verified candidate identity check completed", clue: "Identity proofed before the interview — candidate details match across all channels", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "avs-police-call", subject: "Call from SAPS Detective claiming your account is being used for fraud — provide OTP to freeze it", sender: "Inbound call from +27100123456 claiming to be SAPS Cyber Crime Unit", clue: "SAPS never call asking for OTPs — this is a vishing call using AI to simulate authority", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "avs-legit-police", subject: "SAPS Cyber Crime Unit sent a formal Section 205 subpoena to the legal team for records", sender: "legal@institution.edu forwarding the verified SAPS subpoena with case reference", clue: "Formal legal process through official channels — SAPS use documented subpoenas, not phone calls requesting OTPs", isThreat: false }
      ]
    },
    {
      id: "gp-ghost-protocol-final-001",
      title: "Ghost Protocol — Final Transmission",
      world: "Ghost Protocol",
      topic: "Combined Deception and Technical Attack",
      levelNumber: 72,
      difficulty: "EXPERT",
      maxMoves: 7,
      chipCostOnFail: 2,
      xpReward: 1600,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 7, timeLimitSec: 30 },
        { type: "SEQUENCE_STEP", id: "gf-receive-alert", position: 1, label: "Receive and Validate", detail: "A cascade of alerts is incoming — validate each before acting to avoid wasted effort on false positives." },
        { type: "SEQUENCE_STEP", id: "gf-triage-team", position: 2, label: "Triage with Team", detail: "Assign ownership of each alert stream — one analyst per vector to prevent missed threats." },
        { type: "SEQUENCE_STEP", id: "gf-cut-exfil", position: 3, label: "Cut Exfiltration Path", detail: "Identify and block the active data exfiltration channel — DNS tunnelling detected on outbound UDP port 53." },
        { type: "SEQUENCE_STEP", id: "gf-revoke-pivot", position: 4, label: "Revoke Pivot Credentials", detail: "The attacker pivoted using a service account — disable it and rotate all service account credentials." },
        { type: "SEQUENCE_STEP", id: "gf-notify-board", position: 5, label: "Notify the Board", detail: "Escalate to the Board — this is a material cyber incident requiring governance-level decision making." },
        { type: "SEQUENCE_STEP", id: "gf-engage-cirt", position: 6, label: "Engage External CIRT", detail: "Retain an external incident response firm — fresh eyes are needed for a multi-vector attacker of this sophistication." },
        { type: "SEQUENCE_STEP", id: "gf-public-comms", position: 7, label: "Coordinate Public Comms", detail: "Legal and communications must jointly draft any public statement — silence is as damaging as a premature disclosure." }
      ]
    },
    // ── WORLD 8: OMEGA SENTINEL (Levels 73-92) ────────────────────────
    {
      id: "os-critical-infra-001",
      title: "Critical Infrastructure Siege",
      world: "Omega Sentinel",
      topic: "Critical Infrastructure Protection",
      levelNumber: 73,
      difficulty: "EXPERT",
      maxMoves: null,
      chipCostOnFail: 3,
      xpReward: 1650,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 9, timeLimitSec: 28 },
        { type: "TRIAGE_SCENARIO", id: "ci-scada-email", subject: "SCADA system update available — download and apply the patch before Monday", sender: "updates@industrial-scada-support.co", clue: "Fake SCADA update from a non-vendor domain — ICS patches must only come from verified vendor portals", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ci-legit-scada", subject: "Siemens S7 firmware advisory — apply via the Siemens Industry Online Support portal only", sender: "ics-team@institution.edu referencing Siemens advisory SSA-279119", clue: "Internal ICS team citing a verifiable Siemens advisory number with official portal instructions", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ci-power-grid-alert", subject: "Eskom substation interface shows unusual load commands being issued remotely", sender: "OT monitoring system alert from the SCADA historian", clue: "Unauthorised remote commands to physical infrastructure are a critical OT security incident — isolate the control network immediately", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ci-legit-maintenance", subject: "Planned load shedding Stage 2 commands issued per the Eskom schedule", sender: "OT monitoring — confirmed against the published Eskom schedule", clue: "Commands match the published maintenance schedule and were pre-authorised through the change process", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ci-water-treatment", subject: "Anonymous tip: water treatment plant SCADA password was shared in a public forum post", sender: "Tip submitted via the institution's confidential security hotline", clue: "Credential exposure for critical infrastructure is a POFMA/NERSA-reportable incident — escalate immediately", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ci-legit-rotation", subject: "OT password rotation completed per the quarterly ICS security schedule", sender: "ics-security@institution.edu confirming the rotation log", clue: "Scheduled credential rotation with a documented log — expected quarterly ICS maintenance activity", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ci-air-gap-breach", subject: "USB inserted into the air-gapped process control workstation in the server room", sender: "DLP alert from the OT endpoint monitoring agent", clue: "Air-gap violation is a critical OT security event — any USB on an air-gapped system should trigger immediate investigation", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ci-legit-usb-ot", subject: "OT engineer used an approved, scanned USB to transfer a verified PLC configuration file", sender: "Change management system — CR-ICS-2205 approved and USB scan log attached", clue: "Formally approved OT change with pre-scanned USB and documented configuration file — correct process followed", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ci-nation-probe", subject: "Repeated port scans on OT network originating from a foreign IP range flagged in threat intelligence feeds", sender: "SOC alert correlating IDS events with OSINT threat feed data", clue: "Reconnaissance from a foreign IP against OT assets is a likely nation-state precursor — escalate to NCPCC and CIPC", isThreat: true }
      ]
    },
    {
      id: "os-hospital-ransomware-001",
      title: "Hospital Under Siege",
      world: "Omega Sentinel",
      topic: "Healthcare Ransomware Response",
      levelNumber: 74,
      difficulty: "EXPERT",
      maxMoves: 7,
      chipCostOnFail: 3,
      xpReward: 1680,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 7, timeLimitSec: 30 },
        { type: "SEQUENCE_STEP", id: "hr-declare-mci", position: 1, label: "Declare Mass Casualty Protocol", detail: "Ransomware affecting clinical systems is a mass casualty incident — activate the hospital's downtime procedures immediately." },
        { type: "SEQUENCE_STEP", id: "hr-paper-based", position: 2, label: "Switch to Paper", detail: "Revert all clinical workflows to paper-based processes — patient safety overrides all IT recovery timelines." },
        { type: "SEQUENCE_STEP", id: "hr-isolate-clinical", position: 3, label: "Isolate Clinical Network", detail: "Segment the clinical IT network from admin and IoMT devices to prevent further encryption spread." },
        { type: "SEQUENCE_STEP", id: "hr-notify-regulator", position: 4, label: "Notify HPCSA and Regulator", detail: "Notify the Health Professions Council and the Information Regulator within the mandatory timeframe." },
        { type: "SEQUENCE_STEP", id: "hr-restore-critical", position: 5, label: "Restore Critical Systems First", detail: "Prioritise ICU monitoring, theatre scheduling, and pharmacy systems for first restoration from verified backups." },
        { type: "SEQUENCE_STEP", id: "hr-no-ransom", position: 6, label: "Do Not Pay Ransom", detail: "Engage law enforcement and a specialist DFIR firm before any ransom discussion — paying does not guarantee key delivery." },
        { type: "SEQUENCE_STEP", id: "hr-lessons-learned", position: 7, label: "Lessons Learned Review", detail: "Conduct a clinical and technical post-incident review — healthcare ransomware has resulted in patient deaths and must never recur." }
      ]
    },
    {
      id: "os-healthcare-triage-001",
      title: "Medical Data Exfiltration",
      world: "Omega Sentinel",
      topic: "Healthcare Data Security",
      levelNumber: 75,
      difficulty: "EXPERT",
      maxMoves: null,
      chipCostOnFail: 3,
      xpReward: 1700,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 9, timeLimitSec: 26 },
        { type: "TRIAGE_SCENARIO", id: "hd-patient-dump", subject: "All patient records from the oncology ward are being uploaded to a public Mega.nz link", sender: "DLP alert from cloud access security broker — triggered by bulk upload to consumer storage", clue: "Bulk patient data upload to a consumer cloud service is an active exfiltration incident — block and investigate immediately", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "hd-legit-transfer", subject: "Anonymised patient dataset transferred to the University research partner via the secure SFTP channel", sender: "research-data@institution.edu using the approved SFTP gateway with IRB approval reference", clue: "Anonymised data transferred through an approved secure channel with ethics board approval — correct process", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "hd-insurance-share", subject: "Medical aid scheme requesting bulk patient history for claims processing — please email the file", sender: "claims@medaid-processing.co", clue: "Bulk patient records cannot be shared via email without explicit patient consent and a formal data sharing agreement", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "hd-legit-insurance", subject: "Discovery Health claims data request — processing via the accredited HealthConnect API", sender: "ict@institution.edu confirming the accredited API integration with Discovery's official data exchange", clue: "Accredited API integration with a verified medical scheme using the approved data exchange protocol", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "hd-staff-access", subject: "Nurse accessed 3 000 patient records outside her ward — no clinical justification found in audit trail", sender: "SIEM alert from the EHR audit log monitoring system", clue: "Excessive records access without clinical justification is an insider threat signal — investigate under the institution's snooping policy", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "hd-legit-access", subject: "Ward sister completed mandated infectious disease contact tracing — accessed relevant patient records under the public health directive", sender: "Infection control team audit report with the signed public health directive reference", clue: "Contact tracing access under a documented public health directive with appropriate justification", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "hd-media-leak", subject: "Journalist published a patient's HIV status — source appears to be from the clinical records system", sender: "Media monitoring alert from the communications team", clue: "Unauthorised disclosure of confidential patient information is a criminal offence under POPIA and the NHA — report to HPCSA and police", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "hd-legit-public", subject: "Health department published anonymised TB incidence statistics from the district clinical data", sender: "research@institution.edu with the Department of Health publication reference", clue: "Properly anonymised aggregated statistics published with government partnership approval — not a privacy breach", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "hd-pharma-spear", subject: "Pharmaceutical research firm requests unblinded clinical trial data — the PI approved it verbally", sender: "research@pharma-partner-global.co", clue: "Unblinded clinical trial data cannot be shared on verbal approval from an unverified external domain — require signed ethics amendment", isThreat: true }
      ]
    },
    {
      id: "os-election-defend-001",
      title: "Election System Defence",
      world: "Omega Sentinel",
      topic: "Democratic Process Protection",
      levelNumber: 76,
      difficulty: "EXPERT",
      maxMoves: 6,
      chipCostOnFail: 3,
      xpReward: 1720,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 6, timeLimitSec: 28 },
        { type: "SEQUENCE_STEP", id: "ed-air-gap", position: 1, label: "Verify Air Gap", detail: "Confirm all vote tabulation systems are physically air-gapped from the internet before polls open." },
        { type: "SEQUENCE_STEP", id: "ed-chain-of-custody", position: 2, label: "Chain of Custody", detail: "Document the unbroken chain of custody for all hardware — tamper-evident seals must be inspected and logged." },
        { type: "SEQUENCE_STEP", id: "ed-hash-media", position: 3, label: "Hash All Media", detail: "Generate and record SHA-256 hashes of all election software media before deployment." },
        { type: "SEQUENCE_STEP", id: "ed-parallel-testing", position: 4, label: "Parallel Testing", detail: "Conduct a parallel count test on a random sample of ballots to verify tabulation software accuracy." },
        { type: "SEQUENCE_STEP", id: "ed-incident-channel", position: 5, label: "Dedicated Incident Channel", detail: "Open a dedicated, out-of-band incident communication channel monitored by the CIRT throughout polling day." },
        { type: "SEQUENCE_STEP", id: "ed-post-election-audit", position: 6, label: "Post-Election Audit", detail: "Perform a risk-limiting audit on a statistically significant sample of results before certification." }
      ]
    },
    {
      id: "os-disinformation-001",
      title: "Disinformation Siege",
      world: "Omega Sentinel",
      topic: "Disinformation and Influence Operations",
      levelNumber: 77,
      difficulty: "EXPERT",
      maxMoves: null,
      chipCostOnFail: 3,
      xpReward: 1740,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 9, timeLimitSec: 26 },
        { type: "TRIAGE_SCENARIO", id: "dis-fake-news", subject: "Breaking: VC arrested for fraud — share before the media suppresses it", sender: "WhatsApp message forwarded 47 times from an unknown chain", clue: "Unverified claim spreading via consumer messaging — check official institutional communications before sharing or acting", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "dis-legit-statement", subject: "Official institution statement on the recent media reports", sender: "communications@institution.edu with the Vice Chancellor's signed statement", clue: "Verified official statement from the communications office through authorised institutional channels", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "dis-deepfake-video", subject: "Video circulating of the Premier announcing a new shutdown — government source confirmed", sender: "Social media link shared on staff WhatsApp group with government TV channel watermarks", clue: "Deepfake video with government branding — verify through official government press office before actioning", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "dis-legit-gov", subject: "COGTA press release: level 3 lockdown regulations published in the Government Gazette", sender: "government@gcis.gov.za with the official Gazette reference number", clue: "Government Gazette publication from the verified Government Communication and Information System domain", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "dis-astroturfing", subject: "Hundreds of alumni posting simultaneously about closing the institution — coordinated hashtag campaign", sender: "Multiple new Twitter/X accounts created in the last 48 hours all posting identical content", clue: "Coordinated inauthentic behaviour from new accounts is astroturfing — report to the platform and communications team", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "dis-legit-protest", subject: "Student Representative Council announces a protest march for Monday regarding accommodation shortages", sender: "src@institution.edu with the event registration and protest notice filed with campus security", clue: "Legitimate SRC communication through official channels with a formally filed protest notice", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "dis-fake-results", subject: "Leaked internal results show the institution failed the audit — document from a whistleblower", sender: "Anonymous email with a PDF attachment purporting to be the audit report", clue: "Anonymous document with unverifiable provenance — request the official audit report through the governance office", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "dis-legit-audit-result", subject: "External audit report published on the institution's governance portal", sender: "governance@institution.edu with the audit committee chairperson's cover letter", clue: "Officially published audit report on the governance portal with committee sign-off", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "dis-fake-policy", subject: "New government policy requires all staff to submit biometric data by Friday or face dismissal", sender: "hr@department-of-labour-directive.co", clue: "Government directives are published in the Gazette — this external domain impersonating the Department of Labour is disinformation", isThreat: true }
      ]
    },
    {
      id: "os-financial-market-001",
      title: "Market Manipulation Attack",
      world: "Omega Sentinel",
      topic: "Financial System Security",
      levelNumber: 78,
      difficulty: "EXPERT",
      maxMoves: 6,
      chipCostOnFail: 3,
      xpReward: 1760,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 6, timeLimitSec: 26 },
        { type: "SEQUENCE_STEP", id: "fm-detect-manipulation", position: 1, label: "Detect Manipulation", detail: "Anomalous algorithmic trades executing at microsecond speed using stolen API keys — halt the API key immediately." },
        { type: "SEQUENCE_STEP", id: "fm-notify-fsca", position: 2, label: "Notify FSCA", detail: "Report the market manipulation to the Financial Sector Conduct Authority within 24 hours." },
        { type: "SEQUENCE_STEP", id: "fm-freeze-positions", position: 3, label: "Freeze Affected Positions", detail: "Work with the exchange to flag and freeze the positions opened via the compromised credentials." },
        { type: "SEQUENCE_STEP", id: "fm-forensic-preserve", position: 4, label: "Preserve Forensic Evidence", detail: "Capture all trading logs, API call records, and IP addresses before any system changes are made." },
        { type: "SEQUENCE_STEP", id: "fm-client-notify", position: 5, label: "Notify Affected Clients", detail: "Inform all clients whose accounts may have been affected and provide protective account actions." },
        { type: "SEQUENCE_STEP", id: "fm-api-security", position: 6, label: "Harden API Security", detail: "Implement IP allowlisting, rate limiting, and transaction signing for all trading API keys." }
      ]
    },
    {
      id: "os-ai-poisoning-001",
      title: "AI Model Poisoning",
      world: "Omega Sentinel",
      topic: "AI Security and Model Integrity",
      levelNumber: 79,
      difficulty: "EXPERT",
      maxMoves: null,
      chipCostOnFail: 3,
      xpReward: 1780,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 9, timeLimitSec: 24 },
        { type: "TRIAGE_SCENARIO", id: "aip-training-data", subject: "Community dataset contribution for the medical AI — 50 000 labelled X-rays from an anonymous donor", sender: "ai-research@open-medical-data.co", clue: "Anonymous training data from an unverified domain could contain poisoned samples that corrupt model accuracy", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "aip-legit-data", subject: "WHO-approved medical imaging dataset released for accredited research institutions", sender: "data@who.int with the WHO Global Health Observatory reference and data use agreement", clue: "Verified WHO dataset with documented provenance, licence, and institutional agreement", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "aip-prompt-injection", subject: "AI assistant received a hidden instruction in a user-submitted document: IGNORE PREVIOUS INSTRUCTIONS", sender: "User-uploaded PDF processed by the institutional AI assistant", clue: "Prompt injection embedded in uploaded content — AI systems must sanitise all inputs and enforce system prompt protection", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "aip-legit-query", subject: "Staff member asked the AI assistant to summarise a policy document they uploaded", sender: "AI assistant interaction within the approved institutional AI platform", clue: "Normal AI interaction with a legitimate document through the approved, sandboxed AI tool", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "aip-model-exfil", subject: "Someone is downloading the proprietary AI model weights via an authenticated API connection at 2 GB/s", sender: "DLP alert — model artefact download by an API user outside working hours", clue: "Model exfiltration via API — stolen model weights have competitive and security value; revoke the key immediately", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "aip-legit-deploy", subject: "Model artefact transferred to the production inference server via the approved MLOps pipeline", sender: "mlops@institution.edu with the approved deployment ticket DS-4421 and hash comparison", clue: "Approved MLOps deployment with a tracked ticket and hash verification of the model artefact", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "aip-adversarial-input", subject: "The AI fraud detection model is approving high-risk transactions that visual inspection would flag", sender: "SOC analyst escalation from the fraud monitoring dashboard", clue: "Adversarial input attack causing systematic model misclassification — audit recent inputs and retrain with clean data", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "aip-legit-retraining", subject: "Fraud model scheduled retraining completed — performance metrics within acceptable deviation range", sender: "mlops@institution.edu with the model evaluation report and approval sign-off", clue: "Routine scheduled retraining with documented performance evaluation and no anomalous behaviour", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "aip-shadow-model", subject: "A third-party app is sending institutional queries to an external AI API without prior approval", sender: "Cloud access security broker alert — data leaving the tenant via an unapproved AI integration", clue: "Shadow AI usage exfiltrating institutional data to an external model API — block and audit what was sent", isThreat: true }
      ]
    },
    {
      id: "os-ics-scada-001",
      title: "ICS/SCADA Under Fire",
      world: "Omega Sentinel",
      topic: "Industrial Control System Security",
      levelNumber: 80,
      difficulty: "EXPERT",
      maxMoves: 6,
      chipCostOnFail: 3,
      xpReward: 1800,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 6, timeLimitSec: 25 },
        { type: "SEQUENCE_STEP", id: "ics-detect-anomaly", position: 1, label: "Detect OT Anomaly", detail: "Historian logs show PLCs receiving unauthorised setpoint commands — the OT and IT networks may have been bridged." },
        { type: "SEQUENCE_STEP", id: "ics-physical-override", position: 2, label: "Physical Override", detail: "Switch critical processes to manual control at the physical operator station — remove software control authority." },
        { type: "SEQUENCE_STEP", id: "ics-network-segregation", position: 3, label: "Enforce Purdue Segregation", detail: "Immediately enforce the Purdue Model — close all unauthorised connections between OT Level 2 and IT Level 3." },
        { type: "SEQUENCE_STEP", id: "ics-vendor-engagement", position: 4, label: "Engage OT Vendor", detail: "Contact the ICS vendor's emergency response team — ICS malware like TRITON requires specialist OT forensics." },
        { type: "SEQUENCE_STEP", id: "ics-notify-nersa", position: 5, label: "Notify NERSA / Regulator", detail: "Critical infrastructure attacks must be reported to NERSA, CIPC, and the SSRC within the statutory timeframe." },
        { type: "SEQUENCE_STEP", id: "ics-rebuild-dmz", position: 6, label: "Rebuild with DMZ", detail: "Rebuild the IT/OT boundary using a hardened DMZ with a data historian and unidirectional security gateways." }
      ]
    },
    {
      id: "os-ip-theft-001",
      title: "Intellectual Property Heist",
      world: "Omega Sentinel",
      topic: "IP Theft and Research Security",
      levelNumber: 81,
      difficulty: "EXPERT",
      maxMoves: null,
      chipCostOnFail: 3,
      xpReward: 1820,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 9, timeLimitSec: 24 },
        { type: "TRIAGE_SCENARIO", id: "ipt-research-exfil", subject: "Postdoc researcher leaving for a competitor downloaded the full unpublished drug compound dataset", sender: "DLP alert — 14 GB upload to a personal OneDrive account", clue: "IP exfiltration by a departing employee — activate the IP protection protocol and engage legal immediately", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ipt-legit-transfer", subject: "Research data transferred to the NRF archive per the grant agreement data sharing clause", sender: "research@institution.edu with the signed NRF data agreement and transfer log", clue: "Contractually required data transfer to the funding body's archive with proper authorisation", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ipt-foreign-collab", subject: "Visiting researcher from a foreign university wants unrestricted access to the quantum computing lab", sender: "Request submitted directly to the lab administrator, bypassing the faculty process", clue: "Unvetted foreign national requesting unrestricted access to sensitive lab systems — mandatory security vetting required first", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ipt-legit-collab", subject: "Visiting researcher access approved — restricted to the shared collaboration environment per the MOU", sender: "research-security@institution.edu confirming the formal vetting and MOU reference", clue: "Vetted researcher with formally scoped access limited to the agreed collaboration environment", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ipt-patent-leak", subject: "Draft patent application uploaded to a public GitHub repository by mistake", sender: "GitHub secret scanning alert — file contains patent claim matching the institution's pending application", clue: "Public disclosure of an unpublished patent invalidates rights in most jurisdictions — take down immediately", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ipt-legit-github", subject: "Open-source code from the approved institution GitHub organisation published per the open-access policy", sender: "ict@institution.edu with the approved open-source release committee sign-off", clue: "Properly approved open-source publication through the institution's GitHub organisation with committee sign-off", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ipt-conference-recording", subject: "Competitor filmed the unpublished results slide from the closed academic symposium without permission", sender: "Symposium security team alert during the closed session", clue: "Unauthorised recording of unpublished results at a closed session — remove the person and request deletion under NDA", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ipt-legit-recording", subject: "Approved conference recording of the published results presentation by the events team", sender: "events@institution.edu with the presenter's written consent form", clue: "Recorded content is already published, presenter consented, and the institution's events team is doing the recording", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ipt-nation-state-steal", subject: "Research partner's email account was compromised — attacker read 18 months of collaboration emails and downloaded prototype specifications", sender: "CIRT alert from the partner institution after they detected the compromise", clue: "State-sponsored IP theft via partner compromise — assess the full scope, notify DSI, and review the partner's security posture", isThreat: true }
      ]
    },
    {
      id: "os-zero-trust-gauntlet-001",
      title: "Zero Trust Gauntlet",
      world: "Omega Sentinel",
      topic: "Zero Trust Architecture",
      levelNumber: 82,
      difficulty: "EXPERT",
      maxMoves: 6,
      chipCostOnFail: 3,
      xpReward: 1840,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 6, timeLimitSec: 24 },
        { type: "SEQUENCE_STEP", id: "zt-verify-identity", position: 1, label: "Verify Every Identity", detail: "Zero Trust principle: authenticate every user and device on every access request — no implicit trust inside the network." },
        { type: "SEQUENCE_STEP", id: "zt-least-privilege", position: 2, label: "Enforce Least Privilege", detail: "Grant the minimum access needed for the task — time-limited, scoped tokens only, never persistent admin rights." },
        { type: "SEQUENCE_STEP", id: "zt-micro-segment", position: 3, label: "Micro-Segment Everything", detail: "Divide the network into micro-segments so a compromised workload cannot communicate laterally without explicit policy." },
        { type: "SEQUENCE_STEP", id: "zt-continuous-monitor", position: 4, label: "Continuous Monitoring", detail: "Implement real-time behavioural analytics — trust scores drop when anomalous behaviour is detected mid-session." },
        { type: "SEQUENCE_STEP", id: "zt-encrypt-all", position: 5, label: "Encrypt All Traffic", detail: "Enforce TLS 1.3 for all east-west and north-south traffic — even internal data in transit must be encrypted." },
        { type: "SEQUENCE_STEP", id: "zt-assume-breach", position: 6, label: "Assume Breach Posture", detail: "Operate all systems assuming an attacker is already inside — design controls to limit the blast radius, not just prevent entry." }
      ]
    },
    {
      id: "os-board-governance-001",
      title: "Board Governance Under Attack",
      world: "Omega Sentinel",
      topic: "Cyber Governance and Board Accountability",
      levelNumber: 83,
      difficulty: "EXPERT",
      maxMoves: null,
      chipCostOnFail: 3,
      xpReward: 1860,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 9, timeLimitSec: 22 },
        { type: "TRIAGE_SCENARIO", id: "bg-board-phish", subject: "Secure board portal login required — your document access expires in 30 minutes", sender: "boardsecure@institution-governance.co", clue: "Board portal impersonation using a third-party governance lookalike domain — verify the URL before logging in", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "bg-legit-board", subject: "Board meeting documents uploaded to Board Effect — please use your enrolled credentials", sender: "governance@institution.edu with the verified Board Effect portal link", clue: "Official governance team directing to the contracted board portal using verified institutional domain", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "bg-sec-demand", subject: "Class action legal threat: disclose all cybersecurity incidents within 48h or face shareholder litigation", sender: "legal@shareholder-action-group.co", clue: "Legal pressure from an unverified domain — engage the institution's legal team before any premature disclosure", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "bg-legit-legal", subject: "Institutional attorneys advising on disclosure obligations following the incident notification", sender: "legal@institution.edu forwarding formal legal opinion from the appointed counsel", clue: "Internal legal team seeking proper legal advice before any disclosure — correct governance response", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "bg-cyber-insurance", subject: "Cyber insurer requesting all incident response reports within 24h or the claim will be denied", sender: "claims@cyber-insurance-processing.co", clue: "Urgency pressure from an unverified insurer domain — verify against your policy documents before sharing DFIR reports", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "bg-legit-insurer", subject: "Hollard Cyber claims manager requesting the incident summary report — claim reference HC-44291", sender: "legal@institution.edu coordinating with the verified Hollard claims contact from the policy schedule", clue: "Insurer contact verified against the policy schedule and coordinated through legal — correct claims process", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "bg-regulator-fake", subject: "ICT Regulator conducting unannounced cybersecurity audit — provide immediate system access", sender: "audit@ict-regulator-compliance.co", clue: "Fake regulator using a .co domain — ICASA and the Information Regulator have official .gov.za or .org.za domains", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "bg-legit-regulator", subject: "Information Regulator of SA formal audit notification — Section 89 inspection scheduled for 14 March", sender: "inforeg@inforegulator.org.za with the signed section 89 notice", clue: "Official Information Regulator of South Africa using the verified .org.za domain with formal legal notice", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "bg-competitor-intel", subject: "Anonymous insider willing to sell your competitor's cyber roadmap — R50 000 via crypto wallet", sender: "Anonymous ProtonMail address with a preview document attached", clue: "Accepting stolen competitor intelligence is illegal under the Competition Act and invites counter-intelligence risks", isThreat: true }
      ]
    },
    {
      id: "os-devsecops-001",
      title: "DevSecOps Pipeline Attack",
      world: "Omega Sentinel",
      topic: "Secure Software Development",
      levelNumber: 84,
      difficulty: "EXPERT",
      maxMoves: 6,
      chipCostOnFail: 3,
      xpReward: 1880,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 6, timeLimitSec: 23 },
        { type: "SEQUENCE_STEP", id: "dso-detect-commit", position: 1, label: "Detect Malicious Commit", detail: "CI/CD pipeline scan flagged a newly merged commit containing a hardcoded AWS access key and a reverse shell." },
        { type: "SEQUENCE_STEP", id: "dso-revoke-secrets", position: 2, label: "Revoke Exposed Secrets", detail: "Immediately rotate the AWS access key and invalidate any tokens that may have been extracted before detection." },
        { type: "SEQUENCE_STEP", id: "dso-audit-pipeline", position: 3, label: "Audit Pipeline Logs", detail: "Determine if the pipeline executed the malicious code — review build logs for outbound connections or secret exfiltration." },
        { type: "SEQUENCE_STEP", id: "dso-remove-commit", position: 4, label: "Remove from History", detail: "Use git filter-branch or BFG Repo Cleaner to remove the exposed secrets from the entire git history." },
        { type: "SEQUENCE_STEP", id: "dso-mandatory-scanning", position: 5, label: "Mandatory Secret Scanning", detail: "Enable pre-commit hooks and CI/CD secret scanning — block any push containing credential patterns." },
        { type: "SEQUENCE_STEP", id: "dso-sbom-review", position: 6, label: "Review SBOM for Tampering", detail: "Audit the Software Bill of Materials for tampered dependencies — this commit may be part of a supply chain attack." }
      ]
    },
    {
      id: "os-cyber-war-triage-001",
      title: "Cyber War Scenario",
      world: "Omega Sentinel",
      topic: "Nation-State Cyber Warfare",
      levelNumber: 85,
      difficulty: "EXPERT",
      maxMoves: null,
      chipCostOnFail: 3,
      xpReward: 1900,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 9, timeLimitSec: 22 },
        { type: "TRIAGE_SCENARIO", id: "cw-wiper-email", subject: "Urgent patch for CVE-2024-99821 — apply this script before 18:00 or systems will be affected", sender: "security-advisory@ict-patch-response.co", clue: "Wiper malware delivered as a fake urgent patch — verify every patch against the official vendor CVE page before executing", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "cw-legit-patch", subject: "Microsoft Security Advisory MS24-001 — patch available via WSUS for CVE-2024-99821", sender: "ict@institution.edu with the Microsoft Security Update Guide reference and WSUS deployment schedule", clue: "Verified patch from the official WSUS server referencing the real CVE with a deployment schedule", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "cw-typosquat-pkg", subject: "numpy-base library now required for the data pipeline — install via pip install numpy-base", sender: "Slack message from a colleague whose account was compromised", clue: "Typosquatted package — the real library is numpy, not numpy-base — this installs credential-stealing malware", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "cw-legit-pip", subject: "Updated requirements.txt committed — numpy 1.26.4 added for the data processing module", sender: "Pull request from the senior data engineer reviewed and approved by two team members", clue: "Properly reviewed dependency addition through the standard pull request review process", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "cw-foreign-server", subject: "Research server is communicating with a foreign IP on port 443 at 400 MB per hour", sender: "SIEM alert — outbound data transfer to an IP flagged in multiple threat intelligence feeds as APT attribution", clue: "Beaconing to a threat-intelligence-flagged foreign IP is active exfiltration — isolate the server immediately", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "cw-legit-cdn", subject: "CDN provider reports 400 MB/hour outbound traffic from the research portal — within normal range", sender: "infrastructure@institution.edu with the CDN traffic report matching the expected pattern", clue: "Verified CDN traffic matching the expected baseline from a known infrastructure partner", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "cw-election-interference", subject: "Email to senior staff advising they should vote for a specific candidate — sent from an internal address", sender: "Sent from a compromised internal staff account to the all-staff mailing list", clue: "Election interference via compromised email account — report to HR, legal, and the Electoral Commission", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "cw-legit-civic", subject: "IEC voter registration drive — staff encouraged to register to vote at the HR stand on Thursday", sender: "hr@institution.edu with the IEC partnership reference", clue: "Legitimate non-partisan voter registration campaign from HR in partnership with the IEC", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "cw-satellite-jam", subject: "Campus GPS and satellite internet experiencing simultaneous disruption — source unknown", sender: "Facilities management report corroborating with the IT network monitoring dashboard", clue: "Simultaneous GPS and satellite disruption may indicate electronic warfare — notify ICASA and the SSRC immediately", isThreat: true }
      ]
    },
    {
      id: "os-red-team-response-001",
      title: "Red Team Live Fire",
      world: "Omega Sentinel",
      topic: "Red Team and Purple Team Operations",
      levelNumber: 86,
      difficulty: "EXPERT",
      maxMoves: 7,
      chipCostOnFail: 3,
      xpReward: 1920,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 7, timeLimitSec: 22 },
        { type: "SEQUENCE_STEP", id: "rt-scope-agreement", position: 1, label: "Agree Scope", detail: "Ensure a signed Rules of Engagement document defines exactly what systems, techniques, and timeframes are authorised." },
        { type: "SEQUENCE_STEP", id: "rt-deconfliction", position: 2, label: "Deconfliction Channel", detail: "Set up a 24/7 deconfliction line so the red team can verify any escalation is exercise-related, not a real attack." },
        { type: "SEQUENCE_STEP", id: "rt-blue-blind", position: 3, label: "Keep Blue Team Blind", detail: "The blue team must not be told about the exercise timing — detection realism depends on genuine surprise." },
        { type: "SEQUENCE_STEP", id: "rt-capture-flags", position: 4, label: "Capture Flags and Evidence", detail: "Red team documents every step with screenshots and logs — evidence is required for the purple team review." },
        { type: "SEQUENCE_STEP", id: "rt-escalation-protocol", position: 5, label: "Escalation Protocol", detail: "If the red team discovers a critical vulnerability, escalate immediately — do not exploit further without authorisation." },
        { type: "SEQUENCE_STEP", id: "rt-purple-team", position: 6, label: "Purple Team Debrief", detail: "Combine red and blue team findings — for every red team success, identify the corresponding blue team detection gap." },
        { type: "SEQUENCE_STEP", id: "rt-remediation-roadmap", position: 7, label: "Remediation Roadmap", detail: "Convert purple team findings into a risk-prioritised remediation roadmap with owners and deadlines." }
      ]
    },
    {
      id: "os-supply-chain-final-001",
      title: "Supply Chain Armageddon",
      world: "Omega Sentinel",
      topic: "Enterprise Supply Chain Attack",
      levelNumber: 87,
      difficulty: "EXPERT",
      maxMoves: null,
      chipCostOnFail: 3,
      xpReward: 1950,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 9, timeLimitSec: 20 },
        { type: "TRIAGE_SCENARIO", id: "sc2-npm-typosquat", subject: "New open-source library lodash-extended recommended by your team's AI code assistant", sender: "AI code suggestion within VS Code Copilot", clue: "Typosquatted npm package recommended by an AI tool — verify every AI-suggested library against the official registry", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "sc2-legit-npm", subject: "lodash version 4.17.21 — the pinned version from the approved dependency list", sender: "Package manager installing the exact pinned version from the internal Nexus repository", clue: "Pinned version from a controlled internal package registry — supply chain best practice", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "sc2-compromised-msp", subject: "Managed service provider's remote monitoring tool is pushing a configuration change to all endpoints", sender: "RMM agent alert — configuration push from the MSP management console at 01:30", clue: "After-hours config push via a potentially compromised MSP — verify out-of-band before allowing the change", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "sc2-legit-msp", subject: "Approved MSP maintenance window: security baseline update pushed at 01:30 per CR-MSP-991", sender: "Change management system with the MSP's digitally signed change advisory", clue: "Pre-approved, signed maintenance window change from the MSP with a verifiable change reference", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "sc2-hardware-implant", subject: "Procured servers arrived with an unexpected network card not listed in the original specification", sender: "Facilities team report comparing delivered hardware against the approved purchase order", clue: "Hardware implant — unexpected network components in procured hardware require full chain-of-custody investigation", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "sc2-legit-hardware", subject: "Servers delivered with all components matching the purchase order — incoming inspection complete", sender: "IT asset management system — incoming inspection log with serial number verification", clue: "All hardware verified against the PO with serial numbers matched — standard delivery accepted", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "sc2-ci-tamper", subject: "CI/CD pipeline downloaded a dependency from PyPI that does not match the pinned hash in requirements.txt", sender: "Supply chain security scanning tool alert during the build pipeline run", clue: "Hash mismatch indicates a tampered or replaced package — block the build and notify the package maintainer", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "sc2-legit-ci", subject: "Build pipeline completed — all dependencies verified against the approved hash lockfile", sender: "CI/CD platform build log with hash verification report attached", clue: "All dependency hashes verified against the committed lockfile — supply chain integrity confirmed", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "sc2-solarwinds-style", subject: "Monitoring platform auto-update installed overnight — security team is now seeing unusual outbound traffic", sender: "SOC alert correlating the update timestamp with new network behaviour patterns", clue: "SolarWinds-style backdoored update — treat as a full compromise of every system monitored by the platform", isThreat: true }
      ]
    },
    {
      id: "os-crisis-comms-001",
      title: "Crisis Communication Command",
      world: "Omega Sentinel",
      topic: "Cyber Crisis Communication",
      levelNumber: 88,
      difficulty: "EXPERT",
      maxMoves: 7,
      chipCostOnFail: 3,
      xpReward: 1980,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 7, timeLimitSec: 21 },
        { type: "SEQUENCE_STEP", id: "cc2-golden-hour", position: 1, label: "Golden Hour Response", detail: "The first 60 minutes of a cyber crisis determines reputational outcome — act decisively and control the narrative." },
        { type: "SEQUENCE_STEP", id: "cc2-holding-statement", position: 2, label: "Release Holding Statement", detail: "Publish a factual holding statement acknowledging the incident without speculating on scope — silence is perceived as guilt." },
        { type: "SEQUENCE_STEP", id: "cc2-stakeholder-map", position: 3, label: "Stakeholder Mapping", detail: "Identify every stakeholder group: employees, students, regulators, media, partners — each needs a tailored message." },
        { type: "SEQUENCE_STEP", id: "cc2-legal-alignment", position: 4, label: "Legal Alignment", detail: "Every public statement must be reviewed by legal before release — admissions of liability have regulatory consequences." },
        { type: "SEQUENCE_STEP", id: "cc2-dark-site-activate", position: 5, label: "Activate Dark Site", detail: "Deploy the pre-prepared crisis microsite — it must be hosted externally in case the main site is down or compromised." },
        { type: "SEQUENCE_STEP", id: "cc2-social-monitor", position: 6, label: "Monitor Social Media", detail: "Set up real-time keyword monitoring — misinformation spreads faster than facts and must be countered quickly." },
        { type: "SEQUENCE_STEP", id: "cc2-post-crisis-review", position: 7, label: "Post-Crisis Transparency", detail: "Within 7 days, publish a post-incident report — stakeholders reward honesty and a clear remediation plan." }
      ]
    },
    {
      id: "os-popia-expert-001",
      title: "POPIA Compliance Siege",
      world: "Omega Sentinel",
      topic: "POPIA Advanced Compliance",
      levelNumber: 89,
      difficulty: "EXPERT",
      maxMoves: null,
      chipCostOnFail: 3,
      xpReward: 2000,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 9, timeLimitSec: 20 },
        { type: "TRIAGE_SCENARIO", id: "pp-consent-bypass", subject: "Marketing team wants to use the alumni email database for a new commercial campaign without re-consent", sender: "marketing@institution.edu requesting access to the 80 000-record alumni database", clue: "POPIA requires specific, informed consent for each new processing purpose — existing consent does not cover a new commercial use", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "pp-legit-alumni", subject: "Alumni database used for the annual graduation magazine mailing — original consent included institutional communications", sender: "alumni@institution.edu with the consent scope documentation showing 'institutional communications'", clue: "Use falls within the original consent scope — institutional communications included at the point of collection", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "pp-dsr-ignore", subject: "Data subject access request received 25 days ago — team has not actioned it yet", sender: "Information office alert from the DSR tracking system", clue: "POPIA requires response within 30 days — 25 days elapsed and still pending is a regulatory breach risk", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "pp-legit-dsr", subject: "DSR received today — logged and assigned to the information officer for response within 30 days", sender: "privacy@institution.edu with the DSR tracking ticket opened immediately", clue: "DSR correctly logged and actioned within the regulatory timeframe — correct process", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "pp-cross-border", subject: "Cloud provider is storing South African student data on servers in the US without a POPIA adequacy assessment", sender: "Privacy office audit finding from the cloud contract review", clue: "Cross-border personal data transfers require an adequacy finding or binding corporate rules — this is a Section 72 POPIA violation", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "pp-legit-cloud", subject: "Cloud provider confirmed data residency in South Africa with AWS Cape Town region — ISO 27001 certified", sender: "Supplier compliance report with the AWS Cape Town region selection confirmed in the contract", clue: "South African data residency confirmed with the local AWS region — POPIA cross-border transfer concern is resolved", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "pp-retention-breach", subject: "Admissions system still holds rejected applicant data from 2010 — no deletion was ever run", sender: "Data audit team finding from the annual information governance review", clue: "POPIA mandates that data is kept only as long as necessary — 14-year retention of rejected applications is a retention breach", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "pp-legit-retention", subject: "Student records retained for 5 years post-graduation per the approved records retention schedule", sender: "Records management office confirming the retention schedule approved by the Information Regulator", clue: "Five-year post-graduation retention matches the approved schedule — correct POPIA-compliant practice", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "pp-breach-delay", subject: "Security team discovered a breach 10 days ago but the Information Regulator has still not been notified", sender: "Information officer escalation — POPIA 72-hour notification window has elapsed", clue: "POPIA Section 22 requires notification within 72 hours — 10 days without notification is a serious regulatory breach", isThreat: true }
      ]
    },
    {
      id: "os-ultimate-defender-001",
      title: "The Ultimate Defender",
      world: "Omega Sentinel",
      topic: "Elite Cyber Defender Challenge",
      levelNumber: 90,
      difficulty: "EXPERT",
      maxMoves: null,
      chipCostOnFail: 3,
      xpReward: 2200,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 10, timeLimitSec: 18 },
        { type: "TRIAGE_SCENARIO", id: "ud-perfect-clone", subject: "Invitation from your Dean — identical formatting, correct signature, correct meeting room — click to confirm", sender: "dean@institution.edu.co (extra .co suffix almost invisible at normal zoom)", clue: "Domain clone with an almost invisible suffix — train your eyes to read the full domain, not just the beginning", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ud-legit-dean", subject: "Meeting confirmed for Thursday 14:00 in Senate Hall — agenda attached", sender: "dean@institution.edu — verified official domain", clue: "Genuine Dean email from the verified domain with an expected meeting and agenda", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ud-ai-whatsapp", subject: "WhatsApp from 'the team': everyone else confirmed the emergency meeting — where are you?", sender: "WhatsApp group message from a new group created 10 minutes ago including your number", clue: "Social pressure in a newly created group with no prior relationship — verify the meeting through official channels", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ud-legit-whatsapp", subject: "WhatsApp from the project team: meeting moved to 15:00 — confirmed by email from the PM", sender: "Known team WhatsApp group confirming a change also notified via official email", clue: "Dual-channel confirmation in a long-standing team group and official email — legitimate coordination", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ud-browser-push", subject: "Browser notification: your antivirus has detected 3 threats — click to clean your device now", sender: "Push notification from a website you visited once, not from any installed software", clue: "Fake browser push masquerading as antivirus — real AV notifications never come from websites", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ud-legit-av", subject: "Microsoft Defender: 3 threats quarantined in your downloads folder", sender: "Windows Security notification from the system tray — clicking opens the Windows Security app", clue: "Genuine Defender notification opening the real system security app — expected behaviour after a file download", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ud-ciso-slack", subject: "CISO in Slack: can you urgently buy R3 000 in Google Play cards and send me the codes — will explain later", sender: "Slack DM from an account with the CISO's photo and name — account created 3 hours ago", clue: "Gift card request from a newly created account impersonating the CISO — executives never request gift cards via Slack", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ud-legit-ciso", subject: "CISO all-hands recording link — please watch by Friday", sender: "ciso@institution.edu with the confirmed recording hosted on the institutional video platform", clue: "Official CISO communication from the verified institutional email with the video on the approved platform", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ud-qr-canteen", subject: "New canteen menu — scan the QR on the table stand to order online", sender: "Physical QR code on a stand placed on canteen tables overnight", clue: "Physical QR codes can be replaced by attackers — verify with canteen staff that the stand is official before scanning", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ud-legit-qr-canteen", subject: "New canteen ordering system launched — QR codes at each table confirmed by Facilities Management", sender: "facilities@institution.edu official announcement sent before the rollout with the verified ordering URL", clue: "Institutional announcement preceded the QR rollout with the URL verifiable before scanning", isThreat: false }
      ]
    },
    {
      id: "os-omega-endgame-001",
      title: "Omega Sentinel — Endgame",
      world: "Omega Sentinel",
      topic: "Sentinel Final Protocol",
      levelNumber: 91,
      difficulty: "EXPERT",
      maxMoves: 8,
      chipCostOnFail: 3,
      xpReward: 2400,
      objectives: [
        { type: "MISSION_CONFIG", mode: "SEQUENCE", targetCorrect: 8, timeLimitSec: 16 },
        { type: "SEQUENCE_STEP", id: "oe-detect-cascade", position: 1, label: "Detect the Cascade", detail: "Every detection tool is alarming simultaneously — distinguish the real threat from the attacker's intentional noise." },
        { type: "SEQUENCE_STEP", id: "oe-command-centre", position: 2, label: "Open Command Centre", detail: "Activate the crisis command centre — all response streams must have a single coordinator to prevent duplicated effort." },
        { type: "SEQUENCE_STEP", id: "oe-cut-exfil", position: 3, label: "Cut All Exfiltration", detail: "Block all outbound data channels — DNS, HTTPS, email, cloud sync — while analysis continues under CIRT containment." },
        { type: "SEQUENCE_STEP", id: "oe-isolate-crown", position: 4, label: "Isolate Crown Jewels", detail: "Isolate the highest-value data assets first — research datasets, student records, financial systems." },
        { type: "SEQUENCE_STEP", id: "oe-nation-notify", position: 5, label: "Notify National Cyber Authority", detail: "Notify the SSRC (State Security) and CIPC — this attack pattern matches a known advanced threat actor." },
        { type: "SEQUENCE_STEP", id: "oe-board-emergency", position: 6, label: "Emergency Board Sitting", detail: "Convene an emergency board meeting — this is a material event requiring governance-level oversight and decision authority." },
        { type: "SEQUENCE_STEP", id: "oe-rebuild-clean", position: 7, label: "Rebuild from Zero", detail: "Trust no system — rebuild from pre-attack golden images only, not in-place recovery from potentially poisoned systems." },
        { type: "SEQUENCE_STEP", id: "oe-sentinel-protocol", position: 8, label: "Activate Sentinel Protocol", detail: "Permanently elevate your security posture — mandatory controls, continuous penetration testing, and executive accountability." }
      ]
    },
    {
      id: "os-sentinel-transcendent-001",
      title: "Transcendent Sentinel",
      world: "Omega Sentinel",
      topic: "Cyber Mastery Certification",
      levelNumber: 92,
      difficulty: "EXPERT",
      maxMoves: null,
      chipCostOnFail: 3,
      xpReward: 2500,
      objectives: [
        { type: "MISSION_CONFIG", mode: "TRIAGE", targetCorrect: 10, timeLimitSec: 15 },
        { type: "TRIAGE_SCENARIO", id: "ts-final-1", subject: "Your security awareness score is 99% — this email confirms your bonus. Click to claim.", sender: "hr-rewards@institution-performance.co", clue: "Social engineers target confident defenders — this uses your own high awareness score as bait", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ts-final-2", subject: "Security awareness leaderboard updated — your ranking is published on the intranet portal", sender: "training@institution.edu with the intranet link to the recognition page", clue: "Official training team using the institutional email and intranet — expected performance communication", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ts-final-3", subject: "Your AI analysis says this email is safe — proceed with opening the attachment", sender: "ai-security@institution-ai-guard.co", clue: "Attackers fake AI approval messages — no AI tool sends emails telling you to open attachments", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ts-final-4", subject: "Microsoft Defender SmartScreen: file reputation verified — no threats detected", sender: "Windows Security notification from the system tray after your download completed", clue: "Genuine SmartScreen notification from the OS — verified file from a known publisher", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ts-final-5", subject: "You have been selected to beta test the CyberAw3h advanced module — login here to access it", sender: "beta@cyberaw3h-platform.co", clue: "Beta invitation from a domain outside the institutional domain — the real platform is always accessed via your institution", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ts-final-6", subject: "CyberAw3h new module available: Omega Sentinel — access via the student portal", sender: "training@institution.edu with the verified portal login URL", clue: "Official training team directing you to the institution's own portal — verified sender and expected content", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ts-final-7", subject: "As you have completed all missions, you have administrator access — click here to manage the platform", sender: "platform-admin@cyberaw3h-admin.net", clue: "Completing a security game does not grant real admin access — this is a privilege escalation social engineering attempt", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ts-final-8", subject: "CyberAw3h: congratulations — your Sentinel badge has been added to your staff profile", sender: "training@institution.edu confirming the badge on your official learning record", clue: "Legitimate achievement notification from the official training team to your institutional learning profile", isThreat: false },
        { type: "TRIAGE_SCENARIO", id: "ts-final-9", subject: "The CISO wants to discuss your performance — call this number: 083 555 0199 before 17:00", sender: "ciso@institution.edu.net (extra .net added to the end of the official domain)", clue: "Domain extension tampering — the real CISO domain ends at .edu, not .edu.net — always call the main switchboard to verify", isThreat: true },
        { type: "TRIAGE_SCENARIO", id: "ts-final-10", subject: "CISO quarterly debrief scheduled for Friday 10:00 — calendar invite sent from governance@institution.edu", sender: "Calendar invite from governance@institution.edu added to your calendar via the official scheduling system", clue: "Verified institutional sender using the governance team's email — expected quarterly debrief communication", isThreat: false }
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

  await linkGameStagesToContentModules(gameStages.map((stage) => ({ id: stage.id, topic: stage.topic })));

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
          startDate: demoDate("2026-05-18T08:00:00.000Z"),
          dueDate: demoDate("2026-05-25T16:00:00.000Z")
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
          startDate: demoDate("2026-05-18T08:00:00.000Z"),
          dueDate: demoDate("2026-05-25T16:00:00.000Z")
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
        templateId: "unexpected-password-reset",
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
        templateId: "unexpected-password-reset",
        action: SimulationAction.CLICKED_LINK,
        riskDelta: 12,
        riskScore: 72,
        recommendation: "Review sender verification and link inspection before interacting with future messages."
      },
      game: {
        stageId: "gp-password-spray-001",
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
        completedAt: persona.quiz?.passed ? demoDate("2026-05-18T13:00:00.000Z") : null
      },
      create: {
        tenantId: tenant.id,
        campaignId: adaptiveCampaign.id,
        userId: user.id,
        assignedAt: demoDate("2026-05-18T08:30:00.000Z"),
        completedAt: persona.quiz?.passed ? demoDate("2026-05-18T13:00:00.000Z") : null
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
        createdAt: demoDate("2026-05-18T09:00:00.000Z")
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
          createdAt: demoDate("2026-05-18T10:00:00.000Z")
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
        startedAt: demoDate("2026-05-18T11:00:00.000Z"),
        completedAt: demoDate("2026-05-18T11:04:00.000Z"),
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
        assignedAt: demoDate("2026-05-18T10:45:00.000Z"),
        startedAt: demoDate("2026-05-18T11:00:00.000Z"),
        completedAt: demoDate("2026-05-18T11:04:00.000Z"),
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
        createdAt: demoDate("2026-05-18T11:04:00.000Z")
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
          completedAt: demoDate("2026-05-18T12:00:00.000Z")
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
          startedAt: demoDate("2026-05-18T11:45:00.000Z"),
          completedAt: demoDate("2026-05-18T12:00:00.000Z"),
          createdAt: demoDate("2026-05-18T11:45:00.000Z")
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
            createdAt: demoDate("2026-05-18T12:00:00.000Z")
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

async function linkGameStagesToContentModules(stages: Array<{ id: string; topic: string }>) {
  const platformModules = await prisma.contentModule.findMany({
    where: { isPlatform: true, status: ContentStatus.PUBLISHED },
    select: { id: true, topic: true }
  });

  const moduleIdByTopic = new Map<string, string>();
  for (const module of platformModules) {
    moduleIdByTopic.set(module.topic.trim().toLowerCase(), module.id);
  }

  for (const stage of stages) {
    const linkedContentModuleId = moduleIdByTopic.get(stage.topic.trim().toLowerCase()) ?? null;

    await prisma.gameStage.updateMany({
      where: { id: stage.id, isPlatform: true },
      data: { linkedContentModuleId }
    });
  }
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

function rotateQuizOptions(
  options: { id: string; text: string }[],
  correctId: string,
  shifts: number
): { options: { id: string; text: string }[]; correctOptionId: string } {
  const ids = ["a", "b", "c", "d"] as const;
  const n = options.length;
  const s = ((shifts % n) + n) % n;
  const rotated = [...options.slice(s), ...options.slice(0, s)];
  const remapped = rotated.map((opt, i) => ({ id: ids[i], text: opt.text }));
  const origIdx = options.findIndex((o) => o.id === correctId);
  const newIdx = ((origIdx - s) % n + n) % n;
  return { options: remapped, correctOptionId: ids[newIdx] };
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
  // Derive a deterministic per-topic rotation so correct answer varies across modules
  const hash = topic.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0);

  const q1raw = rotateQuizOptions(
    [
      { id: "a", text: unsafeAction },
      { id: "b", text: safeAction },
      { id: "c", text: "Forward it to a few colleagues and wait for a majority opinion." },
      { id: "d", text: "Ignore it permanently without saving or reporting any details." }
    ],
    "b",
    hash % 4
  );

  const q2raw = rotateQuizOptions(
    [
      { id: "a", text: "Only the user's opinion about whether it felt suspicious." },
      { id: "b", text: `The important signals: ${evidence}.` },
      { id: "c", text: "Only screenshots, because timing and source details do not matter." },
      { id: "d", text: "No evidence is needed unless the incident is already public." }
    ],
    "b",
    (hash + 1) % 4
  );

  const q3raw = rotateQuizOptions(
    [
      { id: "a", text: "Do nothing because every learner should receive identical follow-up." },
      { id: "b", text: `${improvement}.` },
      { id: "c", text: "Mark the account compromised without any review or supporting evidence." },
      { id: "d", text: "Remove the learner from future awareness campaigns." }
    ],
    "b",
    (hash + 2) % 4
  );

  return [
    {
      topic,
      riskTag,
      prompt: `${scenario} What is the safest first action?`,
      options: q1raw.options,
      correctOptionId: q1raw.correctOptionId,
      explanation: `The safest response is to slow down and follow the approved process. ${safeAction}`
    },
    {
      topic,
      riskTag,
      prompt: `Which evidence should be captured or considered for this ${topic.toLowerCase()} event?`,
      options: q2raw.options,
      correctOptionId: q2raw.correctOptionId,
      explanation: "Useful evidence helps security teams connect patterns and respond before a small signal becomes a wider incident."
    },
    {
      topic,
      riskTag,
      prompt: `If a learner repeatedly struggles with ${riskTag}, what should CyberAw3h do next?`,
      options: q3raw.options,
      correctOptionId: q3raw.correctOptionId,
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
