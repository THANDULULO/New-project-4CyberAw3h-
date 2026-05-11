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
