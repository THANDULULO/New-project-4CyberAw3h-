import { randomInt } from "node:crypto";
import bcrypt from "bcryptjs";
import { AuthProvider, CampaignStatus, InstitutionCategory, Prisma, Role, UserStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { logger } from "../../config/logger.js";
import { sendNotificationEmail } from "../notifications/email.service.js";
import { buildPaginationMeta, getPagination, type PaginationInput } from "../shared/pagination.js";
import { type AuthContext, canAssignTenantRole } from "../security/authorization.js";

// Excludes visually ambiguous characters (I/l/O/0/1) since a human has to
// read and type this once from an email.
const TEMP_PASSWORD_UPPER = "ABCDEFGHJKMNPQRSTUVWXYZ";
const TEMP_PASSWORD_LOWER = "abcdefghjkmnpqrstuvwxyz";
const TEMP_PASSWORD_DIGITS = "23456789";
const TEMP_PASSWORD_SYMBOLS = "!@#$%*?";

function shuffle<T>(items: T[]): T[] {
  const array = [...items];
  for (let i = array.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

export function generateTemporaryPassword(): string {
  const pools = [TEMP_PASSWORD_UPPER, TEMP_PASSWORD_LOWER, TEMP_PASSWORD_DIGITS, TEMP_PASSWORD_SYMBOLS];
  const required = pools.map((pool) => pool[randomInt(pool.length)]);
  const all = pools.join("");
  const filler = Array.from({ length: 8 }, () => all[randomInt(all.length)]);
  return shuffle([...required, ...filler]).join("");
}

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

export type ImportUserCredential = {
  row: number;
  email: string;
  temporaryPassword: string;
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

// New users otherwise sit idle until an admin manually assigns them something --
// this mirrors the audience match campaign launch already does, just run in
// reverse for a single freshly-created user against campaigns already running.
async function autoAssignActiveCampaigns(
  tenantId: string,
  user: { id: string; departmentId: string | null; institutionCategory: InstitutionCategory },
  role: Role
) {
  const activeCampaigns = await prisma.campaign.findMany({
    where: { tenantId, status: CampaignStatus.ACTIVE },
    select: { id: true, audienceDepartmentId: true, audienceRole: true, audienceCategory: true }
  });

  const matchingCampaignIds = activeCampaigns
    .filter((campaign) => {
      if (campaign.audienceDepartmentId && campaign.audienceDepartmentId !== user.departmentId) return false;
      if (campaign.audienceCategory && campaign.audienceCategory !== user.institutionCategory) return false;
      if (campaign.audienceRole && campaign.audienceRole !== role) return false;
      return true;
    })
    .map((campaign) => campaign.id);

  if (matchingCampaignIds.length === 0) {
    return 0;
  }

  const result = await prisma.campaignAssignment.createMany({
    data: matchingCampaignIds.map((campaignId) => ({ tenantId, campaignId, userId: user.id })),
    skipDuplicates: true
  });

  return result.count;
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
        mustChangePassword: true,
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
        roleAssignments: true,
        tenant: { select: { name: true } }
      }
    });

    // Best-effort: the account is already created regardless of whether this
    // auto-assignment succeeds -- a fresh user should never be stuck staring
    // at an empty dashboard when there's already relevant training running.
    autoAssignActiveCampaigns(
      tenantId,
      { id: user.id, departmentId: user.departmentId, institutionCategory: user.institutionCategory },
      input.role
    ).catch((error: unknown) => {
      logger.warn({ err: error, userId: user.id }, "Failed to auto-assign active campaigns to new user");
    });

    // Best-effort: the account is already created regardless of whether this
    // welcome email succeeds.
    sendNotificationEmail({
      to: user.email,
      displayName: user.displayName,
      title: `Welcome to CyberAw3h — your ${user.tenant.name} account is ready`,
      message:
        `An administrator has created a CyberAw3h account for you at ${user.tenant.name}. ` +
        `Sign in with this email and the temporary password below. You'll be asked to set your own ` +
        `password immediately after signing in.\n\nTemporary password: ${temporaryPassword}`,
      targetUrl: "/login"
    }).catch((error: unknown) => {
      logger.warn({ err: error, userId: user.id }, "Failed to send welcome email to newly created user");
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
    where: { id: userId, tenantId },
    include: { tenant: { select: { name: true } } }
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

  // Best-effort: the account is already deactivated regardless of whether this
  // notification succeeds, so a delivery failure here must not fail the request.
  if (!isErasedEmail(user.email)) {
    sendNotificationEmail({
      to: user.email,
      displayName: user.displayName,
      title: `Your access to ${user.tenant.name} on CyberAw3h has been removed`,
      message: `An administrator has removed your account from ${user.tenant.name}. You will no longer be able to sign in with this workspace's ID. If you believe this was a mistake, please contact your institution's administrator.`
    }).catch((error: unknown) => {
      logger.warn({ err: error, userId }, "Failed to send account-removed notification email");
    });
  }

  return { ok: true as const, user: serializeTenantUser(updatedUser) };
}

const ERASED_EMAIL_DOMAIN = "@erased.cyberaw3h.invalid";

export function buildErasedEmail(userId: string): string {
  return `erased-${userId}${ERASED_EMAIL_DOMAIN}`;
}

export function isErasedEmail(email: string): boolean {
  return email.startsWith("erased-") && email.endsWith(ERASED_EMAIL_DOMAIN);
}

// GDPR/POPIA-style erasure request. This anonymizes the identifying fields on
// the User row (name, email, external identity) and locks the account out
// rather than hard-deleting the row, because the row's id is referenced by
// RiskScore, QuizAttempt, GameSession, CampaignAssignment, and other evidence
// tables that a real compliance/audit trail needs to keep resolvable in
// aggregate reports. What actually identifies the person (name, email) is
// removed; the behavioral evidence rows themselves are not personal contact
// data and are left in place, linked to the now-anonymized account.
//
// One real limitation, disclosed rather than hidden: `audit.security_events`
// stores the actor's email directly at the time of each historical action, and
// that table is append-only by design (database triggers block UPDATE/DELETE
// on it for tamper-evidence). Erasure cannot retroactively scrub the actor
// email out of past audit entries - only new entries after erasure will show
// the anonymized identity. This mirrors how most real systems handle the
// tension between "right to erasure" and "immutable security audit log":
// the historical record is treated as a legitimate retention exception, not
// silently worked around.
export async function eraseUser({
  tenantId,
  userId,
  actorUserId
}: {
  tenantId: string;
  userId: string;
  actorUserId?: string;
}) {
  if (actorUserId === userId) {
    return { ok: false as const, status: 400, reason: "You cannot erase your own active session account." };
  }

  const user = await prisma.user.findFirst({
    where: { id: userId, tenantId }
  });

  if (!user) {
    return { ok: false as const, status: 404, reason: "User not found in this workspace." };
  }

  if (isErasedEmail(user.email)) {
    return { ok: false as const, status: 409, reason: "This account has already been erased." };
  }

  const now = new Date();
  const anonymizedEmail = buildErasedEmail(userId);

  const updatedUser = await prisma.$transaction(async (transaction) => {
    const erased = await transaction.user.update({
      where: { id: userId },
      data: {
        displayName: "Erased user",
        email: anonymizedEmail,
        externalId: null,
        passwordHash: null,
        status: UserStatus.DEACTIVATED
      }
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
        revokedReason: "user_data_erased"
      }
    });

    return transaction.user.findUniqueOrThrow({
      where: { id: erased.id },
      include: {
        department: true,
        roleAssignments: true,
        riskScores: true
      }
    });
  });

  return { ok: true as const, user: serializeTenantUser(updatedUser), previousEmail: user.email };
}

// GDPR/POPIA right of access / data portability - a self-service export of
// everything CyberAw3h holds about the requesting user. Covers the primary
// personal and behavioral categories (profile, risk, learning evidence,
// notifications); each list is capped at 2000 rows, which in practice means
// "everything" for any real individual account rather than a meaningful
// truncation.
export async function exportMyData({ tenantId, userId }: { tenantId: string; userId: string }) {
  const user = await prisma.user.findFirst({
    where: { id: userId, tenantId },
    include: {
      department: true,
      roleAssignments: true,
      preferences: true
    }
  });

  if (!user) return null;

  const EXPORT_ROW_CAP = 2000;

  const [
    riskScores,
    assessmentResults,
    quizAttempts,
    campaignAssignments,
    simulationAttempts,
    simulationEvents,
    gameSessions,
    learningEvents,
    notifications,
    cyberChipLedger
  ] = await Promise.all([
    prisma.riskScore.findMany({ where: { tenantId, userId } }),
    prisma.assessmentResult.findMany({ where: { tenantId, userId }, orderBy: { createdAt: "desc" }, take: EXPORT_ROW_CAP }),
    prisma.quizAttempt.findMany({ where: { tenantId, userId }, orderBy: { createdAt: "desc" }, take: EXPORT_ROW_CAP }),
    prisma.campaignAssignment.findMany({
      where: { tenantId, userId },
      include: { campaign: { select: { name: true } } },
      orderBy: { assignedAt: "desc" },
      take: EXPORT_ROW_CAP
    }),
    prisma.simulationAttempt.findMany({ where: { tenantId, userId }, orderBy: { assignedAt: "desc" }, take: EXPORT_ROW_CAP }),
    prisma.simulationEvent.findMany({ where: { tenantId, userId }, orderBy: { createdAt: "desc" }, take: EXPORT_ROW_CAP }),
    prisma.gameSession.findMany({ where: { tenantId, userId }, orderBy: { startedAt: "desc" }, take: EXPORT_ROW_CAP }),
    prisma.learningEvent.findMany({ where: { tenantId, userId }, orderBy: { createdAt: "desc" }, take: EXPORT_ROW_CAP }),
    prisma.notification.findMany({ where: { tenantId, userId }, orderBy: { createdAt: "desc" }, take: EXPORT_ROW_CAP }),
    prisma.cyberChipLedger.findMany({ where: { tenantId, userId }, orderBy: { createdAt: "desc" }, take: EXPORT_ROW_CAP })
  ]);

  return {
    exportedAt: new Date().toISOString(),
    schemaVersion: 1,
    profile: {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      department: user.department?.name ?? null,
      institutionCategory: user.institutionCategory,
      roles: user.roleAssignments.map((role) => role.role),
      status: user.status,
      xp: user.xp,
      cyberChips: user.cyberChips,
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt,
      notificationPreferences: user.preferences
        ? {
            notificationsEmail: user.preferences.notificationsEmail,
            notificationsInApp: user.preferences.notificationsInApp
          }
        : null
    },
    riskScores,
    assessmentResults,
    quizAttempts,
    campaignAssignments,
    simulationAttempts,
    simulationEvents,
    gameSessions,
    learningEvents,
    notifications,
    cyberChipLedger
  };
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

// How many rows' worth of DB work (department resolution aside) run concurrently
// during a bulk import. Each row is still its own transaction - a failure in one
// row can't corrupt another - but up to this many are in flight at once instead
// of exactly one, which is what made a 500-1000 row import take tens of seconds:
// every row previously had to fully round-trip to the database before the next
// one started.
const CONCURRENT_IMPORT_ROWS = 10;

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
    select: { domain: true, name: true }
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
  const credentials: ImportUserCredential[] = [];
  const seenEmails = new Set<string>();
  const validRows: Array<{ rowNumber: number; normalized: ImportUserRow }> = [];

  // Pass 1: normalize, validate, and in-file-dedupe every row. This is all
  // in-memory (no DB), so it stays a simple sequential loop - the row ordering
  // here also determines which of two same-file duplicate emails is treated as
  // the "original" vs the "duplicate", so it must stay sequential and in file order.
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

    validRows.push({ rowNumber, normalized });
  }

  // Batch step 1: resolve every distinct department name once instead of
  // upserting it again for every row that happens to share it (a 500-row import
  // for 5 departments previously issued 500 near-identical upserts).
  const departmentNames = Array.from(
    new Set(
      validRows
        .map(({ normalized }) => normalized.departmentName?.trim())
        .filter((name): name is string => Boolean(name))
    )
  );
  const departmentEntries = await Promise.all(
    departmentNames.map((name) =>
      prisma.department.upsert({
        where: { tenantId_name: { tenantId, name } },
        create: { tenantId, name },
        update: {}
      })
    )
  );
  const departmentByName = new Map(departmentEntries.map((department) => [department.name, department]));

  // Batch step 2: one query for every external-identity collision instead of one
  // findFirst per row that has an externalId.
  const externalIds = Array.from(
    new Set(validRows.map(({ normalized }) => normalized.externalId).filter((id): id is string => Boolean(id)))
  );
  const externalIdentityOwners = externalIds.length
    ? await prisma.user.findMany({
        where: { tenantId, externalId: { in: externalIds } },
        select: { email: true, authProvider: true, externalId: true }
      })
    : [];
  const externalIdentityOwnerByKey = new Map(
    externalIdentityOwners.map((owner) => [`${owner.authProvider}:${owner.externalId}`, owner])
  );

  let importedRows = 0;

  // Batch step 3: upsert users + role assignments with bounded concurrency.
  await runWithConcurrency(validRows, CONCURRENT_IMPORT_ROWS, async ({ rowNumber, normalized }) => {
    const email = normalized.email;

    if (normalized.externalId) {
      const owner = externalIdentityOwnerByKey.get(`${normalized.authProvider}:${normalized.externalId}`);
      if (owner && owner.email !== email) {
        errors.push({
          row: rowNumber,
          email,
          field: "externalId",
          reason: "This identity provider ID is already linked to another user."
        });
        return;
      }
    }

    try {
      const departmentName = normalized.departmentName?.trim();
      const department = departmentName ? (departmentByName.get(departmentName) ?? null) : null;

      // Only a brand-new PASSWORD-backed account gets a generated temporary
      // password - an existing account's password must never be reset by a
      // re-import (e.g. an admin re-uploading the same file to fix other rows).
      let temporaryPassword: string | null = null;
      let passwordHash: string | undefined;
      const isNewUser = !(await prisma.user.findUnique({
        where: { tenantId_email: { tenantId, email } },
        select: { id: true }
      }));
      if (isNewUser && normalized.authProvider === AuthProvider.PASSWORD) {
        temporaryPassword = generateTemporaryPassword();
        passwordHash = await bcrypt.hash(temporaryPassword, 12);
      }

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
            invitedAt: normalized.status === UserStatus.INVITED ? now : null,
            ...(passwordHash ? { passwordHash, mustChangePassword: true } : {})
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

      if (temporaryPassword) {
        credentials.push({ row: rowNumber, email, temporaryPassword });

        // Best-effort, same as the single-user-creation welcome email - the
        // account and its credentials-table entry already exist regardless
        // of whether this particular send succeeds.
        sendNotificationEmail({
          to: email,
          displayName: normalized.displayName,
          title: `Welcome to CyberAw3h — your ${tenant?.name ?? "CyberAw3h"} account is ready`,
          message:
            `An administrator has bulk-provisioned a CyberAw3h account for you at ${tenant?.name ?? "CyberAw3h"}. ` +
            `Sign in with this email and the temporary password below. You'll be asked to set your own ` +
            `password immediately after signing in.\n\nTemporary password: ${temporaryPassword}`,
          targetUrl: "/login"
        }).catch((error: unknown) => {
          logger.warn({ err: error, email }, "Failed to send welcome email to bulk-imported user");
        });
      }

      importedRows += 1;
    } catch (error) {
      errors.push({
        row: rowNumber,
        email,
        reason: error instanceof Error ? error.message : "Import failed."
      });
    }
  });

  // Concurrent rows can finish out of order; sort so error messages still read
  // top-to-bottom by row number the way a sequential import would have produced.
  errors.sort((left, right) => left.row - right.row);
  credentials.sort((left, right) => left.row - right.row);

  const updatedImport = await prisma.userImport.update({
    where: { id: importRecord.id },
    data: {
      importedRows,
      failedRows: errors.length,
      validationErrors: errors
    }
  });

  // Temporary passwords are never persisted anywhere (not on UserImport, not
  // in any log) - this returned array is the only place they ever exist after
  // this request, exactly like the single-user-creation flow.
  return {
    import: updatedImport,
    errors,
    credentials
  };
}

async function runWithConcurrency<T>(items: T[], limit: number, worker: (item: T) => Promise<void>): Promise<void> {
  let nextIndex = 0;

  async function runNext(): Promise<void> {
    const currentIndex = nextIndex++;
    if (currentIndex >= items.length) return;
    await worker(items[currentIndex]);
    await runNext();
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, runNext));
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

// Shared with certificates.service.ts - the "average risk" number shown to
// admins and the one certificate eligibility is checked against must always
// be the same calculation, or a learner could see "18%" on their dashboard
// while a certificate run judges them against a differently-rounded number.
export function computeAverageRisk(riskScores: Array<{ score: number }>): number | null {
  if (riskScores.length === 0) return null;
  return Math.round(riskScores.reduce((total, risk) => total + risk.score, 0) / riskScores.length);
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
    averageRisk: computeAverageRisk(user.riskScores),
    createdAt: user.createdAt
  };
}
