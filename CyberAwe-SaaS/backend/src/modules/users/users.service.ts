import bcrypt from "bcryptjs";
import { InstitutionCategory, Role, UserStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { buildPaginationMeta, getPagination, type PaginationInput } from "../shared/pagination.js";
import { type AuthContext, canAssignTenantRole } from "../security/authorization.js";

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

const importUserRowSchema = z.object({
  email: z.string().email(),
  displayName: z.string().min(2).max(120),
  departmentName: z.string().min(2).max(80).optional().or(z.literal("")),
  institutionCategory: z.nativeEnum(InstitutionCategory).default(InstitutionCategory.STUDENT),
  role: z.nativeEnum(Role).default(Role.LEARNER),
  password: z.string().min(8).default("CyberAw3hUser!2026")
});

export const importUsersSchema = z.object({
  fileName: z.string().min(3).max(160).default("user-import.csv"),
  rows: z.array(importUserRowSchema).min(1).max(1000)
});

export async function getTenantPeople(
  tenantId: string,
  departmentScopeId?: string | null,
  paginationInput: PaginationInput = { page: 1, pageSize: 100 }
) {
  const scopedDepartmentWhere = departmentScopeId ? { id: departmentScopeId } : {};
  const userWhere = {
    tenantId,
    ...(departmentScopeId ? { departmentId: departmentScopeId } : {})
  };
  const pagination = getPagination(paginationInput);
  const [departments, users, totalUsers] = await Promise.all([
    prisma.department.findMany({
      where: { tenantId, ...scopedDepartmentWhere },
      orderBy: { name: "asc" },
      include: { _count: { select: { users: true } } }
    }),
    prisma.user.findMany({
      where: userWhere,
      orderBy: { createdAt: "desc" },
      skip: pagination.skip,
      take: pagination.take,
      include: {
        department: true,
        roleAssignments: true,
        riskScores: true
      }
    }),
    prisma.user.count({ where: userWhere })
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
    })),
    pagination: buildPaginationMeta(totalUsers, paginationInput)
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

export async function createUser({
  tenantId,
  actor,
  input
}: {
  tenantId: string;
  actor: AuthContext;
  input: z.infer<typeof createUserSchema>;
}) {
  if (!canAssignTenantRole(actor, input.role)) {
    return {
      ok: false as const,
      status: 403,
      reason: `You cannot assign the ${input.role} role from this workspace.`
    };
  }

  if (input.departmentId) {
    const department = await prisma.department.findFirst({
      where: {
        id: input.departmentId,
        tenantId
      }
    });

    if (!department) {
      return { ok: false as const, status: 400, reason: "Department does not belong to this workspace." };
    }
  }

  const passwordHash = await bcrypt.hash(input.password, 12);

  const user = await prisma.user.create({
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

  return { ok: true as const, user };
}

export async function importUsers({
  tenantId,
  createdById,
  actor,
  input
}: {
  tenantId: string;
  createdById?: string;
  actor: AuthContext;
  input: z.infer<typeof importUsersSchema>;
}) {
  const importRecord = await prisma.userImport.create({
    data: {
      tenantId,
      createdById,
      fileName: input.fileName,
      totalRows: input.rows.length
    }
  });
  const errors: Array<{ row: number; email?: string; reason: string }> = [];
  let importedRows = 0;

  for (const [index, row] of input.rows.entries()) {
    const rowNumber = index + 1;
    const email = row.email.toLowerCase();

    if (!canAssignTenantRole(actor, row.role)) {
      errors.push({
        row: rowNumber,
        email,
        reason: `Role ${row.role} cannot be assigned by this actor.`
      });
      continue;
    }

    const existingUser = await prisma.user.findUnique({
      where: {
        tenantId_email: {
          tenantId,
          email
        }
      }
    });

    if (existingUser) {
      errors.push({ row: rowNumber, email, reason: "User already exists." });
      continue;
    }

    try {
      const departmentName = row.departmentName?.trim();
      const department = departmentName
        ? await prisma.department.upsert({
            where: {
              tenantId_name: {
                tenantId,
                name: departmentName
              }
            },
            create: {
              tenantId,
              name: departmentName
            },
            update: {}
          })
        : null;
      const passwordHash = await bcrypt.hash(row.password, 12);

      await prisma.user.create({
        data: {
          tenantId,
          email,
          displayName: row.displayName,
          departmentId: department?.id ?? null,
          institutionCategory: row.institutionCategory,
          passwordHash,
          status: UserStatus.ACTIVE,
          roleAssignments: {
            create: {
              tenantId,
              role: row.role
            }
          }
        }
      });

      importedRows += 1;
    } catch (error) {
      errors.push({
        row: rowNumber,
        email,
        reason: error instanceof Error ? error.message : "Import failed."
      });
    }
  }

  const updatedImport = await prisma.userImport.update({
    where: { id: importRecord.id },
    data: {
      importedRows,
      failedRows: errors.length,
      validationErrors: errors
    }
  });

  return {
    import: updatedImport,
    errors
  };
}
