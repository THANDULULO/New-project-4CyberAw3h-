import bcrypt from "bcryptjs";
import {
  CampaignStatus,
  ContentStatus,
  ContentType,
  InstitutionCategory,
  PrismaClient,
  Role,
  UserStatus
} from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const tenant = await prisma.tenant.upsert({
    where: { slug: "ump" },
    update: {},
    create: {
      name: "UMP Pilot",
      slug: "ump",
      domain: "ump.example.edu",
      isPilot: true,
      branding: {
        create: {
          productName: "CyberAw3h",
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
      primaryColor: "#105c6e",
      accentColor: "#f0b429"
    },
    create: {
      tenantId: tenant.id,
      productName: "CyberAw3h",
      primaryColor: "#105c6e",
      accentColor: "#f0b429"
    }
  });

  const adminPasswordHash = await bcrypt.hash("CyberAw3hAdmin!2026", 12);

  const admin = await prisma.user.upsert({
    where: {
      tenantId_email: {
        tenantId: tenant.id,
        email: "admin@ump.example.edu"
      }
    },
    update: {
      passwordHash: adminPasswordHash,
      status: UserStatus.ACTIVE,
      institutionCategory: InstitutionCategory.MANAGEMENT
    },
    create: {
      tenantId: tenant.id,
      email: "admin@ump.example.edu",
      displayName: "UMP Pilot Admin",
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
        tenantId: tenant.id,
        email: "owner@cyberaw3h.example"
      }
    },
    update: {
      passwordHash: ownerPasswordHash,
      status: UserStatus.ACTIVE,
      institutionCategory: InstitutionCategory.EXECUTIVE
    },
    create: {
      tenantId: tenant.id,
      email: "owner@cyberaw3h.example",
      displayName: "CyberAw3h Platform Owner",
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
        tenantId: tenant.id
      }
    },
    update: {},
    create: {
      tenantId: tenant.id,
      userId: platformOwner.id,
      role: Role.PLATFORM_OWNER
    }
  });

  const departmentNames = ["ICT", "Finance", "Human Resources", "Student Support"];
  const departments = new Map<string, string>();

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

    departments.set(name, department.id);
  }

  const demoUsers = [
    {
      email: "student1@ump.example.edu",
      displayName: "Lerato Mokoena",
      department: "Student Support",
      institutionCategory: InstitutionCategory.STUDENT,
      role: Role.LEARNER,
      password: "CyberAw3hUser!2026",
      risks: {
        "Phishing Awareness": 68,
        "Password Security": 44,
        "Data Handling": 37,
        "Incident Reporting": 52,
        "Device Security": 28
      }
    },
    {
      email: "lecturer1@ump.example.edu",
      displayName: "Dr. Naledi Khumalo",
      department: "Human Resources",
      institutionCategory: InstitutionCategory.LECTURER,
      role: Role.LEARNER,
      password: "CyberAw3hUser!2026",
      risks: {
        "Phishing Awareness": 31,
        "Password Security": 26,
        "Data Handling": 58,
        "Incident Reporting": 35,
        "Device Security": 22
      }
    },
    {
      email: "manager@ump.example.edu",
      displayName: "Thabo Dlamini",
      department: "Finance",
      institutionCategory: InstitutionCategory.MANAGEMENT,
      role: Role.DEPARTMENT_MANAGER,
      password: "CyberAw3hManager!2026",
      risks: {
        "Phishing Awareness": 48,
        "Password Security": 34,
        "Data Handling": 64,
        "Incident Reporting": 41,
        "Device Security": 30
      }
    },
    {
      email: "it.support@ump.example.edu",
      displayName: "Ayesha Patel",
      department: "ICT",
      institutionCategory: InstitutionCategory.IT_STAFF,
      role: Role.CONTENT_AUTHOR,
      password: "CyberAw3hAuthor!2026",
      risks: {
        "Phishing Awareness": 19,
        "Password Security": 18,
        "Data Handling": 24,
        "Incident Reporting": 20,
        "Device Security": 16
      }
    }
  ];

  const seededUsers = [admin, platformOwner];

  for (const demoUser of demoUsers) {
    const passwordHash = await bcrypt.hash(demoUser.password, 12);
    const user = await prisma.user.upsert({
      where: {
        tenantId_email: {
          tenantId: tenant.id,
          email: demoUser.email
        }
      },
      update: {
        displayName: demoUser.displayName,
        departmentId: departments.get(demoUser.department),
        passwordHash,
        status: UserStatus.ACTIVE,
        institutionCategory: demoUser.institutionCategory
      },
      create: {
        tenantId: tenant.id,
        email: demoUser.email,
        displayName: demoUser.displayName,
        departmentId: departments.get(demoUser.department),
        passwordHash,
        status: UserStatus.ACTIVE,
        institutionCategory: demoUser.institutionCategory
      }
    });

    seededUsers.push(user);

    await prisma.roleAssignment.upsert({
      where: {
        userId_role_tenantId: {
          userId: user.id,
          role: demoUser.role,
          tenantId: tenant.id
        }
      },
      update: {},
      create: {
        tenantId: tenant.id,
        userId: user.id,
        role: demoUser.role
      }
    });

    for (const [topic, score] of Object.entries(demoUser.risks)) {
      await prisma.riskScore.upsert({
        where: {
          tenantId_userId_topic: {
            tenantId: tenant.id,
            userId: user.id,
            topic
          }
        },
        update: {
          score,
          reason:
            score >= 60
              ? "Seeded demo risk indicates targeted intervention is required."
              : "Seeded demo risk indicates routine awareness reinforcement."
        },
        create: {
          tenantId: tenant.id,
          userId: user.id,
          topic,
          score,
          reason:
            score >= 60
              ? "Seeded demo risk indicates targeted intervention is required."
              : "Seeded demo risk indicates routine awareness reinforcement."
        }
      });
    }
  }

  await prisma.assessment.updateMany({
    where: { title: "CyberAwe Baseline Cybersecurity Assessment" },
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

  const existingCampaign = await prisma.campaign.findFirst({
    where: {
      tenantId: tenant.id,
      name: "May Awareness Sprint"
    }
  });

  const campaign = existingCampaign
    ? await prisma.campaign.update({
        where: { id: existingCampaign.id },
        data: {
          status: CampaignStatus.ACTIVE,
          startDate: new Date("2026-05-01T08:00:00.000Z"),
          dueDate: new Date("2026-05-31T15:00:00.000Z")
        }
      })
    : await prisma.campaign.create({
        data: {
          tenantId: tenant.id,
          name: "May Awareness Sprint",
          status: CampaignStatus.ACTIVE,
          startDate: new Date("2026-05-01T08:00:00.000Z"),
          dueDate: new Date("2026-05-31T15:00:00.000Z")
        }
      });

  for (const [index, user] of seededUsers.entries()) {
    await prisma.campaignAssignment.upsert({
      where: {
        campaignId_userId: {
          campaignId: campaign.id,
          userId: user.id
        }
      },
      update: {
        completedAt: index % 2 === 0 ? new Date("2026-05-10T10:30:00.000Z") : null
      },
      create: {
        tenantId: tenant.id,
        campaignId: campaign.id,
        userId: user.id,
        completedAt: index % 2 === 0 ? new Date("2026-05-10T10:30:00.000Z") : null
      }
    });
  }

  console.log("Seeded CyberAw3h UMP pilot tenant.");
  console.log("Login: admin@ump.example.edu / CyberAw3hAdmin!2026 / tenant slug: ump");
  console.log("Platform owner: owner@cyberaw3h.example / CyberAw3hOwner!2026 / tenant slug: ump");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
