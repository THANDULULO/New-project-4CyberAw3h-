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

export const updateUserSchema = z.object({
  displayName: z.string().min(2).max(120).optional(),
  departmentId: z.string().optional().nullable(),
  institutionCategory: z.nativeEnum(InstitutionCategory).optional(),
  role: z.nativeEnum(Role).optional(),
  status: z.nativeEnum(UserStatus).optional()
});

export const resetPasswordSchema = z.object({
  password: z.string().min(8)
});

export const importUsersSchema = z.object({
  fileName: z.string().min(1).max(160).default("manual-import.csv"),
  rows: z.array(
    z.object({
      email: z.string().email(),
      displayName: z.string().min(2).max(120),
      departmentName: z.string().min(2).max(80).optional(),
      institutionCategory: z.nativeEnum(InstitutionCategory).default(InstitutionCategory.STUDENT),
      role: z.nativeEnum(Role).default(Role.LEARNER),
      password: z.string().min(8).default("CyberAw3hUser!2026")
    })
  )
});

export async function getTenantPeople(tenantId: string, scopeDepartmentId?: string | null) {
  const userWhere = {
    tenantId,
    ...(scopeDepartmentId ? { departmentId: scopeDepartmentId } : {})
  };

  const [departments, users] = await Promise.all([
    prisma.department.findMany({
      where: { tenantId },
      orderBy: { name: "asc" },
      include: { _count: { select: { users: true } } }
    }),
    prisma.user.findMany({
      where: userWhere,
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

export async function updateUser(tenantId: string, userId: string, input: z.infer<typeof updateUserSchema>) {
  const user = await prisma.user.update({
    where: { id: userId, tenantId },
    data: {
      displayName: input.displayName,
      departmentId: input.departmentId === undefined ? undefined : input.departmentId || null,
      institutionCategory: input.institutionCategory,
      status: input.status
    },
    include: {
      department: true,
      roleAssignments: true,
      riskScores: true
    }
  });

  if (input.role) {
    await prisma.roleAssignment.deleteMany({ where: { tenantId, userId } });
    await prisma.roleAssignment.create({
      data: {
        tenantId,
        userId,
        role: input.role
      }
    });
  }

  return user;
}

export async function resetUserPassword(
  tenantId: string,
  userId: string,
  input: z.infer<typeof resetPasswordSchema>
) {
  const passwordHash = await bcrypt.hash(input.password, 12);

  return prisma.user.update({
    where: { id: userId, tenantId },
    data: { passwordHash, status: UserStatus.ACTIVE },
    select: { id: true, email: true, status: true }
  });
}

export async function importUsers(
  tenantId: string,
  createdById: string | undefined,
  input: z.infer<typeof importUsersSchema>
) {
  const errors: Array<{ email: string; reason: string }> = [];
  let importedRows = 0;

  for (const row of input.rows) {
    try {
      const department = row.departmentName
        ? await prisma.department.upsert({
            where: { tenantId_name: { tenantId, name: row.departmentName } },
            update: {},
            create: { tenantId, name: row.departmentName }
          })
        : null;

      const passwordHash = await bcrypt.hash(row.password, 12);
      const user = await prisma.user.upsert({
        where: {
          tenantId_email: {
            tenantId,
            email: row.email.toLowerCase()
          }
        },
        update: {
          displayName: row.displayName,
          departmentId: department?.id ?? null,
          institutionCategory: row.institutionCategory,
          passwordHash,
          status: UserStatus.ACTIVE
        },
        create: {
          tenantId,
          email: row.email.toLowerCase(),
          displayName: row.displayName,
          departmentId: department?.id ?? null,
          institutionCategory: row.institutionCategory,
          passwordHash,
          status: UserStatus.ACTIVE
        }
      });

      await prisma.roleAssignment.upsert({
        where: {
          userId_role_tenantId: {
            userId: user.id,
            role: row.role,
            tenantId
          }
        },
        update: {},
        create: { tenantId, userId: user.id, role: row.role }
      });

      importedRows += 1;
    } catch (error) {
      errors.push({ email: row.email, reason: error instanceof Error ? error.message : "Import failed." });
    }
  }

  const record = await prisma.userImport.create({
    data: {
      tenantId,
      createdById,
      fileName: input.fileName,
      totalRows: input.rows.length,
      importedRows,
      failedRows: errors.length,
      validationErrors: errors
    }
  });

  return { import: record, errors };
}
