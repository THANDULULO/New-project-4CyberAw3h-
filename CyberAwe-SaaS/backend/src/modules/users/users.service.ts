import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { AuthProvider, InstitutionCategory, Prisma, Role, UserStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { buildPaginationMeta, getPagination, type PaginationInput } from "../shared/pagination.js";
import { type AuthContext, canAssignTenantRole } from "../security/authorization.js";

export const createDepartmentSchema = z.object({
  name: z.string().min(2).max(80)
});

export const createUserSchema = z.object({
  email: z.string().trim().email().max(180),
  displayName: z.string().trim().min(2).max(120),
  departmentId: z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? null : value),
    z.string().optional().nullable()
  ),
  institutionCategory: z.nativeEnum(InstitutionCategory).default(InstitutionCategory.STUDENT),
  role: z.nativeEnum(Role).default(Role.LEARNER),
  password: z.string().min(8).optional()
});

function generateTemporaryPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$";
  const bytes = randomBytes(16);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

const nullableDepartmentId = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? null : value),
  z.string().optional().nullable()
);

export const updateUserSchema = z.object({
  email: z.string().trim().email().max(180).optional(),
  displayName: z.string().trim().min(2).max(120).optional(),
  departmentId: nullableDepartmentId,
  institutionCategory: z.nativeEnum(InstitutionCategory).optional(),
  role: z.nativeEnum(Role).optional(),
  status: z.nativeEnum(UserStatus).optional()
});

export const resetUserPasswordSchema = z.object({
  password: z.string().min(8)
});

const importUserRowSchema = z
  .object({
    email: z.string().trim().min(1).max(180),
    displayName: z.string().trim().min(1).max(120),
    departmentName: z.string().trim().max(80).optional().or(z.literal("")),
    institutionCategory: z.string().trim().max(60).optional().or(z.literal("")),
    role: z.string().trim().max(80).optional().or(z.literal("")),
    roles: z.union([z.string().trim().max(240), z.array(z.string().trim().max(80))]).optional(),
    authProvider: z.string().trim().max(80).optional().or(z.literal("")),
    externalId: z.string().trim().max(160).optional().or(z.literal("")),
    status: z.string().trim().max(40).optional().or(z.literal("")),
    password: z.string().optional()
  })
  .passthrough();

export const importUsersSchema = z.object({
  fileName: z.string().min(3).max(160).default("user-import.csv"),
  rows: z.array(importUserRowSchema).min(1).max(1000)
});

type ImportUserRowInput = z.infer<typeof importUserRowSchema>;

type ImportUserRow = {
  email: string;
  displayName: string;
  departmentName?: string;
  institutionCategory: InstitutionCategory;
  roles: Role[];
  authProvider: AuthProvider;
  externalId?: string;
  status: UserStatus;
};

type ImportUserRowError = {
  row: number;
  email?: string;
  field?: string;
  reason: string;
};

const roleAliases: Record<string, Role> = {
  ADMIN: Role.TENANT_ADMIN,
  AUDITOR: Role.AUDITOR,
  CONTENT_AUTHOR: Role.CONTENT_AUTHOR,
  DEPARTMENT_MANAGER: Role.DEPARTMENT_MANAGER,
  LEARNER: Role.LEARNER,
  MANAGER: Role.DEPARTMENT_MANAGER,
  MEMBER: Role.LEARNER,
  PLATFORM_OWNER: Role.PLATFORM_OWNER,
  TENANT_ADMIN: Role.TENANT_ADMIN,
  WORKSPACE_MANAGER: Role.TENANT_ADMIN
};

const institutionCategoryAliases: Record<string, InstitutionCategory> = {
  ADMIN: InstitutionCategory.ADMIN_STAFF,
  ADMIN_STAFF: InstitutionCategory.ADMIN_STAFF,
  ADMINISTRATIVE_STAFF: InstitutionCategory.ADMIN_STAFF,
  EXECUTIVE: InstitutionCategory.EXECUTIVE,
  EXTERNAL_AUDITOR: InstitutionCategory.EXTERNAL_AUDITOR,
  IT: InstitutionCategory.IT_STAFF,
  IT_STAFF: InstitutionCategory.IT_STAFF,
  LECTURER: InstitutionCategory.LECTURER,
  MANAGEMENT: InstitutionCategory.MANAGEMENT,
  STAFF: InstitutionCategory.ADMIN_STAFF,
  STUDENT: InstitutionCategory.STUDENT
};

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
    users: users.map(serializeTenantUser),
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

  const temporaryPassword = input.password ?? generateTemporaryPassword();
  const passwordHash = await bcrypt.hash(temporaryPassword, 12);

  try {
    const user = await prisma.user.create({
      data: {
        tenantId,
        email: input.email.toLowerCase(),
        displayName: input.displayName,
        departmentId: input.departmentId || null,
        institutionCategory: input.institutionCategory,
        authProvider: AuthProvider.PASSWORD,
        passwordHash,
        status: UserStatus.INVITED,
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

    return { ok: true as const, user, temporaryPassword };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return {
        ok: false as const,
        status: 409,
        reason: "A user with this email already exists in this workspace."
      };
    }

    throw error;
  }
}

export async function updateUser({
  tenantId,
  userId,
  actor,
  input
}: {
  tenantId: string;
  userId: string;
  actor: AuthContext;
  input: z.infer<typeof updateUserSchema>;
}) {
  const existingUser = await prisma.user.findFirst({
    where: { id: userId, tenantId },
    include: { roleAssignments: true }
  });

  if (!existingUser) {
    return { ok: false as const, status: 404, reason: "User not found in this workspace." };
  }

  if (input.role && !canAssignTenantRole(actor, input.role)) {
    return {
      ok: false as const,
      status: 403,
      reason: `You cannot assign the ${input.role} role from this workspace.`
    };
  }

  if (input.departmentId) {
    const department = await prisma.department.findFirst({
      where: { id: input.departmentId, tenantId }
    });

    if (!department) {
      return { ok: false as const, status: 400, reason: "Department does not belong to this workspace." };
    }
  }

  try {
    const user = await prisma.$transaction(async (transaction) => {
      const updatedUser = await transaction.user.update({
        where: { id: userId },
        data: {
          ...(input.email ? { email: input.email.toLowerCase() } : {}),
          ...(input.displayName ? { displayName: input.displayName } : {}),
          ...(input.departmentId !== undefined ? { departmentId: input.departmentId || null } : {}),
          ...(input.institutionCategory ? { institutionCategory: input.institutionCategory } : {}),
          ...(input.status ? { status: input.status } : {})
        }
      });

      if (input.role) {
        await transaction.roleAssignment.deleteMany({
          where: { userId, tenantId }
        });
        await transaction.roleAssignment.create({
          data: { userId, tenantId, role: input.role }
        });
      }

      return transaction.user.findUniqueOrThrow({
        where: { id: updatedUser.id },
        include: {
          department: true,
          roleAssignments: true,
          riskScores: true
        }
      });
    });

    return { ok: true as const, user: serializeTenantUser(user) };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return {
        ok: false as const,
        status: 409,
        reason: "A user with this email already exists in this workspace."
      };
    }

    throw error;
  }
}

export async function resetUserPassword({
  tenantId,
  userId,
  password
}: {
  tenantId: string;
  userId: string;
  password: string;
}) {
  const user = await prisma.user.findFirst({
    where: { id: userId, tenantId },
    include: { roleAssignments: true }
  });

  if (!user) {
    return { ok: false as const, status: 404, reason: "User not found in this workspace." };
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const now = new Date();

  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash,
        authProvider: AuthProvider.PASSWORD,
        status: UserStatus.ACTIVE
      }
    }),
    prisma.refreshToken.updateMany({
      where: {
        revokedAt: null,
        session: {
          is: {
            tenantId,
            userId
          }
        }
      },
      data: { revokedAt: now }
    }),
    prisma.userSession.updateMany({
      where: { tenantId, userId, revokedAt: null },
      data: {
        revokedAt: now,
        revokedReason: "password_reset_by_admin"
      }
    })
  ]);

  return { ok: true as const, user };
}

export async function deactivateUser({
  tenantId,
  userId,
  actorUserId
}: {
  tenantId: string;
  userId: string;
  actorUserId?: string;
}) {
  if (actorUserId === userId) {
    return { ok: false as const, status: 400, reason: "You cannot deactivate your own active session account." };
  }

  const user = await prisma.user.findFirst({
    where: { id: userId, tenantId }
  });

  if (!user) {
    return { ok: false as const, status: 404, reason: "User not found in this workspace." };
  }

  const now = new Date();
  const updatedUser = await prisma.$transaction(async (transaction) => {
    const deactivated = await transaction.user.update({
      where: { id: userId },
      data: { status: UserStatus.DEACTIVATED }
    });

    await transaction.refreshToken.updateMany({
      where: {
        revokedAt: null,
        session: {
          is: {
            tenantId,
            userId
          }
        }
      },
      data: { revokedAt: now }
    });
    await transaction.userSession.updateMany({
      where: { tenantId, userId, revokedAt: null },
      data: {
        revokedAt: now,
        revokedReason: "user_deactivated_by_admin"
      }
    });

    return transaction.user.findUniqueOrThrow({
      where: { id: deactivated.id },
      include: {
        department: true,
        roleAssignments: true,
        riskScores: true
      }
    });
  });

  return { ok: true as const, user: serializeTenantUser(updatedUser) };
}

export async function listUserImports(
  tenantId: string,
  paginationInput: PaginationInput = { page: 1, pageSize: 10 }
) {
  const pagination = getPagination(paginationInput);
  const [imports, totalImports] = await Promise.all([
    prisma.userImport.findMany({
      where: { tenantId },
      orderBy: { createdAt: "desc" },
      skip: pagination.skip,
      take: pagination.take,
      include: {
        createdBy: {
          select: {
            id: true,
            displayName: true,
            email: true
          }
        }
      }
    }),
    prisma.userImport.count({ where: { tenantId } })
  ]);

  return {
    imports,
    pagination: buildPaginationMeta(totalImports, paginationInput)
  };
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
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { domain: true }
  });
  const importRecord = await prisma.userImport.create({
    data: {
      tenantId,
      createdById,
      fileName: input.fileName,
      totalRows: input.rows.length
    }
  });
  const errors: ImportUserRowError[] = [];
  const seenEmails = new Set<string>();
  let importedRows = 0;

  for (const [index, row] of input.rows.entries()) {
    const rowNumber = index + 1;
    const normalizedResult = normalizeImportUserRow(row, rowNumber, tenant?.domain ?? null);

    if (!normalizedResult.ok) {
      errors.push(...normalizedResult.errors);
      continue;
    }

    const normalized = normalizedResult.row;
    const email = normalized.email;

    if (seenEmails.has(email)) {
      errors.push({
        row: rowNumber,
        email,
        field: "email",
        reason: "Duplicate email in this import file."
      });
      continue;
    }

    seenEmails.add(email);

    const restrictedRole = normalized.roles.find((role) => !canAssignTenantRole(actor, role));
    if (restrictedRole) {
      errors.push({
        row: rowNumber,
        email,
        field: "roles",
        reason: `Role ${restrictedRole} cannot be assigned by this actor.`
      });
      continue;
    }

    if (normalized.externalId) {
      const externalIdentityOwner = await prisma.user.findFirst({
        where: {
          tenantId,
          authProvider: normalized.authProvider,
          externalId: normalized.externalId,
          NOT: { email }
        }
      });

      if (externalIdentityOwner) {
        errors.push({
          row: rowNumber,
          email,
          field: "externalId",
          reason: "This identity provider ID is already linked to another user."
        });
        continue;
      }
    }

    try {
      const departmentName = normalized.departmentName?.trim();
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

      await prisma.$transaction(async (transaction) => {
        const now = new Date();
        const user = await transaction.user.upsert({
          where: {
            tenantId_email: {
              tenantId,
              email
            }
          },
          create: {
            tenantId,
            email,
            displayName: normalized.displayName,
            departmentId: department?.id ?? null,
            institutionCategory: normalized.institutionCategory,
            authProvider: normalized.authProvider,
            externalId: normalized.externalId ?? null,
            status: normalized.status,
            invitedAt: normalized.status === UserStatus.INVITED ? now : null
          },
          update: {
            displayName: normalized.displayName,
            departmentId: department?.id ?? null,
            institutionCategory: normalized.institutionCategory,
            authProvider: normalized.authProvider,
            status: normalized.status,
            ...(normalized.externalId ? { externalId: normalized.externalId } : {}),
            ...(normalized.status === UserStatus.INVITED ? { invitedAt: now } : {})
          }
        });

        for (const role of normalized.roles) {
          await transaction.roleAssignment.upsert({
            where: {
              userId_role_tenantId: {
                userId: user.id,
                role,
                tenantId
              }
            },
            update: {},
            create: {
              tenantId,
              userId: user.id,
              role
            }
          });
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

export function normalizeImportUserRow(
  row: ImportUserRowInput,
  rowNumber: number,
  tenantDomain?: string | null
): { ok: true; row: ImportUserRow } | { ok: false; errors: ImportUserRowError[] } {
  const errors: ImportUserRowError[] = [];
  const email = row.email.trim().toLowerCase();
  const emailParse = z.string().email().safeParse(email);

  if (!emailParse.success) {
    errors.push({
      row: rowNumber,
      email: email || undefined,
      field: "email",
      reason: "A valid email address is required."
    });
  } else if (!emailMatchesTenantDomain(email, tenantDomain)) {
    errors.push({
      row: rowNumber,
      email,
      field: "email",
      reason: `Email must belong to ${normalizeDomain(tenantDomain)}.`
    });
  }

  const displayName = row.displayName.trim();
  if (displayName.length < 2) {
    errors.push({
      row: rowNumber,
      email: email || undefined,
      field: "displayName",
      reason: "Display name must be at least 2 characters."
    });
  }

  if (row.password && row.password.trim()) {
    errors.push({
      row: rowNumber,
      email: email || undefined,
      field: "password",
      reason: "Password columns are not accepted in bulk imports. Use Microsoft Entra SSO or manually provision non-SSO users."
    });
  }

  const institutionCategory = normalizeInstitutionCategory(row.institutionCategory);
  if (!institutionCategory) {
    errors.push({
      row: rowNumber,
      email: email || undefined,
      field: "institutionCategory",
      reason: "Institution category is not recognized."
    });
  }

  const authProvider = normalizeAuthProvider(row.authProvider);
  if (!authProvider) {
    errors.push({
      row: rowNumber,
      email: email || undefined,
      field: "authProvider",
      reason: "Auth provider must be MICROSOFT_ENTRA or PASSWORD."
    });
  }

  const status = normalizeUserStatus(row.status);
  if (!status) {
    errors.push({
      row: rowNumber,
      email: email || undefined,
      field: "status",
      reason: "Status must be ACTIVE, INVITED, or DEACTIVATED."
    });
  }

  if (authProvider === AuthProvider.PASSWORD && status === UserStatus.ACTIVE) {
    errors.push({
      row: rowNumber,
      email: email || undefined,
      field: "authProvider",
      reason: "Password-backed CSV imports cannot create active users because shared import passwords are disabled."
    });
  }

  const roles = normalizeRoles(row.roles ?? row.role);
  if (!roles.length) {
    errors.push({
      row: rowNumber,
      email: email || undefined,
      field: "roles",
      reason: "At least one valid role is required."
    });
  }

  const departmentName = row.departmentName?.trim() || undefined;
  const externalId = row.externalId?.trim() || undefined;

  if (errors.length) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    row: {
      email,
      displayName,
      departmentName,
      institutionCategory: institutionCategory ?? InstitutionCategory.STUDENT,
      roles,
      authProvider: authProvider ?? AuthProvider.MICROSOFT_ENTRA,
      externalId,
      status: status ?? UserStatus.ACTIVE
    }
  };
}

function normalizeRoles(value?: string | string[]) {
  const roleValues = Array.isArray(value)
    ? value
    : (value || Role.LEARNER).split(/[;,|]/);
  const roles = roleValues
    .map((role) => role.trim())
    .filter(Boolean)
    .map((role) => roleAliases[normalizeToken(role)])
    .filter((role): role is Role => Boolean(role));

  return [...new Set(roles)];
}

function normalizeInstitutionCategory(value?: string) {
  const token = normalizeToken(value || InstitutionCategory.STUDENT);
  return institutionCategoryAliases[token];
}

function normalizeAuthProvider(value?: string) {
  const token = normalizeToken(value || AuthProvider.MICROSOFT_ENTRA);

  if (["AZURE_AD", "ENTRA", "MICROSOFT", "MICROSOFT_ENTRA", "OIDC", "SSO"].includes(token)) {
    return AuthProvider.MICROSOFT_ENTRA;
  }

  if (["CYBERAW3H", "LOCAL", "PASSWORD"].includes(token)) {
    return AuthProvider.PASSWORD;
  }

  return null;
}

function normalizeUserStatus(value?: string) {
  const token = normalizeToken(value || UserStatus.ACTIVE);

  if (token in UserStatus) {
    return UserStatus[token as keyof typeof UserStatus];
  }

  return null;
}

function emailMatchesTenantDomain(email: string, tenantDomain?: string | null) {
  const domain = normalizeDomain(tenantDomain);
  if (!domain) return true;

  return email.endsWith(`@${domain}`);
}

function normalizeDomain(domain?: string | null) {
  return domain?.trim().toLowerCase().replace(/^@/, "") ?? "";
}

function normalizeToken(value: string) {
  return value.trim().toUpperCase().replace(/[\s-]+/g, "_");
}

function serializeTenantUser(user: {
  id: string;
  email: string;
  displayName: string;
  status: UserStatus;
  institutionCategory: InstitutionCategory;
  authProvider: AuthProvider;
  externalId: string | null;
  lastLoginAt: Date | null;
  department: { id: string; name: string; tenantId: string; createdAt: Date; updatedAt: Date } | null;
  roleAssignments: Array<{ role: Role }>;
  riskScores: Array<{ score: number }>;
  createdAt: Date;
}) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    status: user.status,
    institutionCategory: user.institutionCategory,
    authProvider: user.authProvider,
    externalId: user.externalId,
    lastLoginAt: user.lastLoginAt,
    department: user.department,
    roles: user.roleAssignments.map((assignment) => assignment.role),
    averageRisk:
      user.riskScores.length === 0
        ? null
        : Math.round(user.riskScores.reduce((total, risk) => total + risk.score, 0) / user.riskScores.length),
    createdAt: user.createdAt
  };
}
