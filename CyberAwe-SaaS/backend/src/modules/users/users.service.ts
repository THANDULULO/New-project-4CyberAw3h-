import bcrypt from "bcryptjs";
import { InstitutionCategory, Role, UserStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";

export const createDepartmentSchema = z.object({
  name: z.string().min(2).max(80)
});

export const createUserSchema = z.object({
  email: z.string().email(),
  displayName: z.string().min(2).max(120),
  departmentId: z.string().optional().nullable(),
  institutionCategory: z.nativeEnum(InstitutionCategory).default(InstitutionCategory.STUDENT),
  role: z.nativeEnum(Role).default(Role.LEARNER),
  password: z.string().min(8).default("CyberAweUser!2026")
});

export async function getTenantPeople(tenantId: string) {
  const [departments, users] = await Promise.all([
    prisma.department.findMany({
      where: { tenantId },
      orderBy: { name: "asc" },
      include: { _count: { select: { users: true } } }
    }),
    prisma.user.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
      include: {
        department: true,
        roleAssignments: true,
        riskScores: true
      }
    })
  ]);

  return {
    departments,
    users: users.map((user) => ({
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      status: user.status,
      institutionCategory: user.institutionCategory,
      department: user.department,
      roles: user.roleAssignments.map((assignment) => assignment.role),
      averageRisk:
        user.riskScores.length === 0
          ? null
          : Math.round(
              user.riskScores.reduce((total, risk) => total + risk.score, 0) /
                user.riskScores.length
            ),
      createdAt: user.createdAt
    }))
  };
}

export async function createDepartment(tenantId: string, input: z.infer<typeof createDepartmentSchema>) {
  return prisma.department.create({
    data: {
      tenantId,
      name: input.name
    }
  });
}

export async function createUser(tenantId: string, input: z.infer<typeof createUserSchema>) {
  const passwordHash = await bcrypt.hash(input.password, 12);

  return prisma.user.create({
    data: {
      tenantId,
      email: input.email.toLowerCase(),
      displayName: input.displayName,
      departmentId: input.departmentId || null,
      institutionCategory: input.institutionCategory,
      passwordHash,
      status: UserStatus.ACTIVE,
      roleAssignments: {
        create: {
          tenantId,
          role: input.role
        }
      }
    },
    include: {
      department: true,
      roleAssignments: true
    }
  });
}
