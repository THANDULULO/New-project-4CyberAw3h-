import bcrypt from "bcryptjs";
import { InstitutionCategory, Role, TenantSector, UserStatus } from "@prisma/client";
import { Router } from "express";
import multer from "multer";
import { z, ZodError } from "zod";
import { prisma } from "../../config/prisma.js";
import { requireAuth } from "../../middleware/auth.js";
import {
  countAuditEvents,
  countAuditEventsByTenant,
  listAuditEvents,
  writeAuditLog
} from "../audit/audit.service.js";
import { requirePermission } from "../security/authorization.js";
import { resetUserPassword, resetUserPasswordSchema } from "../users/users.service.js";
import { MAX_LOGO_BYTES, UnsupportedLogoTypeError, saveTenantLogo } from "./logoUpload.service.js";
import { eraseTenant } from "./tenants.service.js";

export const tenantsRouter = Router();

const logoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_LOGO_BYTES, files: 1 }
});

const operationsWorkspaceSlug = "cyberaw3h";

const tenantSettingsSchema = z.object({
  name: z.string().min(2).max(140).optional(),
  sector: z.nativeEnum(TenantSector).optional(),
  productName: z.string().min(2).max(80).optional(),
  logoUrl: z.string().url().max(500).optional().or(z.literal("")),
  primaryColor: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
  accentColor: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
  maxCyberChips: z.coerce.number().int().min(1).max(20).optional(),
  cyberChipRegenMinutes: z.coerce.number().int().min(5).max(240).optional(),
  signerName: z.string().trim().min(2).max(120).optional().or(z.literal("")),
  signerTitle: z.string().trim().min(2).max(120).optional().or(z.literal("")),
  cosignerName: z.string().trim().min(2).max(120).optional().or(z.literal("")),
  cosignerTitle: z.string().trim().min(2).max(120).optional().or(z.literal(""))
});

const createInstitutionSchema = z.object({
  name: z.string().min(2).max(140),
  institutionId: z
    .string()
    .min(2)
    .max(40)
    .regex(/^[a-z0-9-]+$/i)
    .transform((value) => value.trim().toLowerCase()),
  sector: z.nativeEnum(TenantSector).default("HIGHER_EDUCATION"),
  productName: z.string().min(2).max(80).default("CyberAw3h"),
  logoUrl: z.string().url().max(500).optional().or(z.literal("")),
  primaryColor: z.string().regex(/^#[0-9a-f]{6}$/i).default("#2563eb"),
  accentColor: z.string().regex(/^#[0-9a-f]{6}$/i).default("#7c3aed"),
  maxCyberChips: z.coerce.number().int().min(1).max(20).default(5),
  cyberChipRegenMinutes: z.coerce.number().int().min(5).max(240).default(30)
});

const updateInstitutionSchema = createInstitutionSchema
  .omit({ institutionId: true })
  .partial()
  .extend({
    institutionId: z
      .string()
      .min(2)
      .max(40)
      .regex(/^[a-z0-9-]+$/i)
      .transform((value) => value.trim().toLowerCase())
      .optional()
  });

const createInstitutionAdminSchema = z.object({
  email: z.string().email(),
  displayName: z.string().min(2).max(120),
  password: z.string().min(8).default("CyberAw3hAdmin!2026"),
  departmentName: z.string().min(2).max(80).default("Administration")
});

const platformAdminPasswordResetSchema = resetUserPasswordSchema.extend({
  email: z.string().email().optional(),
  userId: z.string().uuid().optional()
}).refine((input) => input.email || input.userId, {
  message: "Provide either an admin email or user ID.",
  path: ["email"]
});

const eraseInstitutionSchema = z.object({
  reason: z.string().min(3).max(500)
});

tenantsRouter.get("/resolve/:institutionId", async (request, response, next) => {
  try {
    const institutionId = request.params.institutionId.trim().toLowerCase();
    const tenant = await prisma.tenant.findUnique({
      where: { slug: institutionId },
      include: { branding: true }
    });

    if (!tenant || tenant.erasedAt) {
      response.status(404).json({ message: "Workspace ID not found." });
      return;
    }

    response.json({
      institution: {
        id: tenant.id,
        name: tenant.name,
        institutionId: tenant.slug,
        branding: tenant.branding
      }
    });
  } catch (error) {
    next(error);
  }
});

tenantsRouter.get(
  "/",
  requireAuth,
  requirePermission("platform.tenants.read"),
  async (_request, response, next) => {
    try {
      const institutions = await prisma.tenant.findMany({
        where: {
          slug: {
            not: operationsWorkspaceSlug
          }
        },
        orderBy: { createdAt: "desc" },
        include: {
          branding: true,
          _count: {
            select: {
              users: true,
              departments: true,
              campaigns: true,
              modules: true
            }
          }
        }
      });
      const auditCounts = await countAuditEventsByTenant(institutions.map((tenant) => tenant.id));

      response.json({
        institutions: institutions.map((tenant) => ({
          id: tenant.id,
          name: tenant.name,
          institutionId: tenant.slug,
          sector: tenant.sector,
          isPilot: tenant.isPilot,
          maxCyberChips: tenant.maxCyberChips,
          cyberChipRegenMinutes: tenant.cyberChipRegenMinutes,
          branding: tenant.branding,
          erasedAt: tenant.erasedAt,
          erasedReason: tenant.erasedReason,
          counts: {
            ...tenant._count,
            auditLogs: auditCounts.get(tenant.id) ?? 0
          }
        }))
      });
    } catch (error) {
      next(error);
    }
  }
);

tenantsRouter.post(
  "/",
  requireAuth,
  requirePermission("platform.tenants.create"),
  async (request, response, next) => {
    try {
      const input = createInstitutionSchema.parse(request.body);

      const institution = await prisma.tenant.create({
        data: {
          name: input.name,
          slug: input.institutionId,
          sector: input.sector,
          maxCyberChips: input.maxCyberChips,
          cyberChipRegenMinutes: input.cyberChipRegenMinutes,
          branding: {
            create: {
              productName: input.productName,
              logoUrl: input.logoUrl || null,
              primaryColor: input.primaryColor,
              accentColor: input.accentColor
            }
          }
        },
        include: {
          branding: true,
          _count: {
            select: {
              users: true,
              departments: true,
              campaigns: true,
              modules: true
            }
          }
        }
      });
      await writeAuditLog({
        request,
        tenantId: institution.id,
        actorUserId: request.auth?.userId,
        actorEmail: request.auth?.email,
        actorRoles: request.auth?.roles,
        action: "INSTITUTION_CREATED",
        targetType: "Tenant",
        targetId: institution.id,
        metadata: {
          institutionId: input.institutionId,
          name: input.name
        }
      });

      response.status(201).json({
        institution: {
          id: institution.id,
          name: institution.name,
          institutionId: institution.slug,
          sector: institution.sector,
          isPilot: institution.isPilot,
          maxCyberChips: institution.maxCyberChips,
          cyberChipRegenMinutes: institution.cyberChipRegenMinutes,
          branding: institution.branding,
          erasedAt: institution.erasedAt,
          erasedReason: institution.erasedReason,
          counts: {
            ...institution._count,
            auditLogs: 1
          }
        }
      });
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({ message: "Invalid institution payload.", issues: error.issues });
        return;
      }

      next(error);
    }
  }
);

tenantsRouter.patch(
  "/:tenantId",
  requireAuth,
  requirePermission("platform.tenants.create"),
  async (request, response, next) => {
    try {
      const input = updateInstitutionSchema.parse(request.body);
      const tenant = await prisma.tenant.findUnique({
        where: { id: request.params.tenantId }
      });

      if (!tenant || tenant.slug === operationsWorkspaceSlug) {
        response.status(404).json({ message: "Organization not found." });
        return;
      }

      if (tenant.erasedAt) {
        response.status(409).json({ message: "This organization has been erased and can no longer be edited." });
        return;
      }

      const institution = await prisma.tenant.update({
        where: { id: tenant.id },
        data: {
          ...(input.name ? { name: input.name } : {}),
          ...(input.institutionId ? { slug: input.institutionId } : {}),
          ...(input.sector ? { sector: input.sector } : {}),
          ...(input.maxCyberChips ? { maxCyberChips: input.maxCyberChips } : {}),
          ...(input.cyberChipRegenMinutes ? { cyberChipRegenMinutes: input.cyberChipRegenMinutes } : {}),
          ...(input.productName || input.logoUrl !== undefined || input.primaryColor || input.accentColor
            ? {
                branding: {
                  upsert: {
                    create: {
                      productName: input.productName ?? "CyberAw3h",
                      logoUrl: input.logoUrl || null,
                      primaryColor: input.primaryColor ?? "#2563eb",
                      accentColor: input.accentColor ?? "#7c3aed"
                    },
                    update: {
                      ...(input.productName ? { productName: input.productName } : {}),
                      ...(input.logoUrl !== undefined ? { logoUrl: input.logoUrl || null } : {}),
                      ...(input.primaryColor ? { primaryColor: input.primaryColor } : {}),
                      ...(input.accentColor ? { accentColor: input.accentColor } : {})
                    }
                  }
                }
              }
            : {})
        },
        include: {
          branding: true,
          _count: {
            select: {
              users: true,
              departments: true,
              campaigns: true,
              modules: true
            }
          }
        }
      });

      await writeAuditLog({
        request,
        tenantId: institution.id,
        actorUserId: request.auth?.userId,
        actorEmail: request.auth?.email,
        actorRoles: request.auth?.roles,
        action: "INSTITUTION_UPDATED",
        targetType: "Tenant",
        targetId: institution.id,
        metadata: input
      });

      response.json({
        institution: {
          id: institution.id,
          name: institution.name,
          institutionId: institution.slug,
          sector: institution.sector,
          isPilot: institution.isPilot,
          maxCyberChips: institution.maxCyberChips,
          cyberChipRegenMinutes: institution.cyberChipRegenMinutes,
          branding: institution.branding,
          erasedAt: institution.erasedAt,
          erasedReason: institution.erasedReason,
          counts: {
            ...institution._count,
            auditLogs: await countAuditEvents(institution.id)
          }
        }
      });
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({ message: "Invalid organization update payload.", issues: error.issues });
        return;
      }

      next(error);
    }
  }
);

// GDPR/POPIA-style erasure request for an entire institution - see
// eraseTenant() in tenants.service.ts for the full rationale (mirrors
// eraseUser() one level up: anonymize, never hard-delete, so evidence tables
// and the append-only audit chain keep resolving).
tenantsRouter.post(
  "/:tenantId/erase",
  requireAuth,
  requirePermission("platform.tenants.erase"),
  async (request, response, next) => {
    try {
      const input = eraseInstitutionSchema.parse(request.body);
      const tenant = await prisma.tenant.findUnique({ where: { id: request.params.tenantId } });

      if (!tenant || tenant.slug === operationsWorkspaceSlug) {
        response.status(404).json({ message: "Organization not found." });
        return;
      }

      const result = await eraseTenant({ tenantId: tenant.id, reason: input.reason });

      if (!result.ok) {
        response.status(result.status).json({ message: result.reason });
        return;
      }

      await writeAuditLog({
        request,
        tenantId: tenant.id,
        actorUserId: request.auth?.userId,
        actorEmail: request.auth?.email,
        actorRoles: request.auth?.roles,
        action: "INSTITUTION_ERASED",
        targetType: "Tenant",
        targetId: tenant.id,
        metadata: {
          reason: input.reason,
          institutionId: tenant.slug,
          institutionName: tenant.name,
          erasedUserCount: result.erasedUserCount
        }
      });

      response.json({
        institution: {
          id: result.tenant.id,
          erasedAt: result.tenant.erasedAt,
          erasedReason: result.tenant.erasedReason,
          erasedUserCount: result.erasedUserCount
        }
      });
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({ message: "A reason is required to erase an organization.", issues: error.issues });
        return;
      }

      next(error);
    }
  }
);

tenantsRouter.post(
  "/:tenantId/logo",
  requireAuth,
  requirePermission("platform.tenants.create"),
  logoUpload.single("logo"),
  async (request, response, next) => {
    try {
      const tenant = await prisma.tenant.findUnique({ where: { id: request.params.tenantId } });

      if (!tenant || tenant.slug === operationsWorkspaceSlug) {
        response.status(404).json({ message: "Organization not found." });
        return;
      }

      if (tenant.erasedAt) {
        response.status(409).json({ message: "This organization has been erased and can no longer be edited." });
        return;
      }

      if (!request.file) {
        response.status(400).json({ message: "No logo file provided." });
        return;
      }

      const { url } = await saveTenantLogo(request.file.buffer, request.file.mimetype, tenant.id);
      const branding = await prisma.tenantBranding.upsert({
        where: { tenantId: tenant.id },
        create: { tenantId: tenant.id, logoUrl: url },
        update: { logoUrl: url }
      });

      await writeAuditLog({
        request,
        tenantId: tenant.id,
        actorUserId: request.auth?.userId,
        actorEmail: request.auth?.email,
        actorRoles: request.auth?.roles,
        action: "INSTITUTION_LOGO_UPLOADED",
        targetType: "Tenant",
        targetId: tenant.id,
        metadata: { fileSize: request.file.size, mimeType: request.file.mimetype }
      });

      response.status(201).json({ branding });
    } catch (error) {
      if (error instanceof UnsupportedLogoTypeError) {
        response.status(400).json({ message: error.message });
        return;
      }

      next(error);
    }
  }
);

tenantsRouter.post(
  "/:tenantId/admins",
  requireAuth,
  requirePermission("platform.tenants.admin.create"),
  async (request, response, next) => {
    try {
      const input = createInstitutionAdminSchema.parse(request.body);
      const tenant = await prisma.tenant.findUnique({
        where: { id: request.params.tenantId }
      });

      if (!tenant) {
        response.status(404).json({ message: "Institution not found." });
        return;
      }

      if (tenant.erasedAt) {
        response.status(409).json({ message: "This organization has been erased and can no longer be administered." });
        return;
      }

      const existingAdmin = await prisma.user.findUnique({
        where: {
          tenantId_email: {
            tenantId: tenant.id,
            email: input.email.toLowerCase()
          }
        }
      });

      if (existingAdmin) {
        response.status(409).json({ message: "A user with this email already exists for this institution." });
        return;
      }

      const department = await prisma.department.upsert({
        where: {
          tenantId_name: {
            tenantId: tenant.id,
            name: input.departmentName
          }
        },
        create: {
          tenantId: tenant.id,
          name: input.departmentName
        },
        update: {}
      });
      const passwordHash = await bcrypt.hash(input.password, 12);
      const user = await prisma.user.create({
        data: {
          tenantId: tenant.id,
          departmentId: department.id,
          email: input.email.toLowerCase(),
          displayName: input.displayName,
          institutionCategory: InstitutionCategory.ADMIN_STAFF,
          passwordHash,
          status: UserStatus.ACTIVE,
          roleAssignments: {
            create: {
              tenantId: tenant.id,
              role: Role.TENANT_ADMIN
            }
          }
        },
        include: {
          department: true,
          roleAssignments: true
        }
      });

      await writeAuditLog({
        request,
        tenantId: tenant.id,
        actorUserId: request.auth?.userId,
        actorEmail: request.auth?.email,
        actorRoles: request.auth?.roles,
        action: "INSTITUTION_ADMIN_CREATED",
        targetType: "User",
        targetId: user.id,
        metadata: {
          email: user.email,
          institutionId: tenant.slug
        }
      });

      response.status(201).json({
        admin: {
          id: user.id,
          email: user.email,
          displayName: user.displayName,
          department: user.department,
          roles: user.roleAssignments.map((assignment) => assignment.role)
        }
      });
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({ message: "Invalid workspace manager payload.", issues: error.issues });
        return;
      }

      next(error);
    }
  }
);

tenantsRouter.post(
  "/:tenantId/admins/password-reset",
  requireAuth,
  requirePermission("platform.tenants.admin.create"),
  async (request, response, next) => {
    try {
      const input = platformAdminPasswordResetSchema.parse(request.body);
      const tenant = await prisma.tenant.findUnique({
        where: { id: request.params.tenantId }
      });

      if (!tenant || tenant.slug === operationsWorkspaceSlug) {
        response.status(404).json({ message: "Organization not found." });
        return;
      }

      const admin = await prisma.user.findFirst({
        where: {
          tenantId: tenant.id,
          ...(input.userId ? { id: input.userId } : { email: input.email?.toLowerCase() }),
          roleAssignments: {
            some: {
              tenantId: tenant.id,
              role: Role.TENANT_ADMIN
            }
          }
        }
      });

      if (!admin) {
        response.status(404).json({ message: "Workspace manager not found for this organization." });
        return;
      }

      const result = await resetUserPassword({
        tenantId: tenant.id,
        userId: admin.id,
        password: input.password
      });

      if (!result.ok) {
        response.status(result.status).json({ message: result.reason });
        return;
      }

      await writeAuditLog({
        request,
        tenantId: tenant.id,
        actorUserId: request.auth?.userId,
        actorEmail: request.auth?.email,
        actorRoles: request.auth?.roles,
        action: "INSTITUTION_ADMIN_PASSWORD_RESET",
        targetType: "User",
        targetId: admin.id,
        metadata: {
          email: admin.email,
          institutionId: tenant.slug
        }
      });

      response.json({
        message: "Workspace manager password reset and active sessions revoked.",
        admin: {
          id: admin.id,
          email: admin.email,
          displayName: admin.displayName
        }
      });
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({ message: "Invalid manager password reset payload.", issues: error.issues });
        return;
      }

      next(error);
    }
  }
);

tenantsRouter.get(
  "/platform/audit-log",
  requireAuth,
  requirePermission("platform.audit.read"),
  async (_request, response, next) => {
    try {
      const [auditLogs, institutions, users, auditEventCount] = await Promise.all([
        listAuditEvents({ limit: 40 }),
        prisma.tenant.count({
          where: {
            slug: {
              not: operationsWorkspaceSlug
            }
          }
        }),
        prisma.user.count(),
        countAuditEvents()
      ]);

      response.json({
        summary: {
          institutions,
          users,
          auditEvents: auditEventCount
        },
        events: auditLogs
      });
    } catch (error) {
      next(error);
    }
  }
);

tenantsRouter.get("/current/settings", requireAuth, requirePermission("tenant.settings.read"), async (request, response, next) => {
  try {
    const tenantId = request.auth?.tenantId;

    if (!tenantId) {
      response.status(401).json({ message: "Authentication required." });
      return;
    }

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      include: { branding: true }
    });

    if (!tenant) {
      response.status(404).json({ message: "Institution not found." });
      return;
    }

    response.json({ institution: tenant });
  } catch (error) {
    next(error);
  }
});

tenantsRouter.patch(
  "/current/settings",
  requireAuth,
  requirePermission("tenant.settings.update"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const input = tenantSettingsSchema.parse(request.body);

      const tenant = await prisma.tenant.update({
        where: { id: tenantId },
        data: {
          ...(input.name ? { name: input.name } : {}),
          ...(input.sector ? { sector: input.sector } : {}),
          ...(input.maxCyberChips ? { maxCyberChips: input.maxCyberChips } : {}),
          ...(input.cyberChipRegenMinutes
            ? { cyberChipRegenMinutes: input.cyberChipRegenMinutes }
            : {}),
          ...(input.productName ||
          input.logoUrl !== undefined ||
          input.primaryColor ||
          input.accentColor ||
          input.signerName !== undefined ||
          input.signerTitle !== undefined ||
          input.cosignerName !== undefined ||
          input.cosignerTitle !== undefined
            ? {
                branding: {
                  upsert: {
                    create: {
                      productName: input.productName ?? "CyberAw3h",
                      logoUrl: input.logoUrl || null,
                      primaryColor: input.primaryColor ?? "#2563eb",
                      accentColor: input.accentColor ?? "#7c3aed",
                      signerName: input.signerName || null,
                      signerTitle: input.signerTitle || null,
                      cosignerName: input.cosignerName || null,
                      cosignerTitle: input.cosignerTitle || null
                    },
                    update: {
                      ...(input.productName ? { productName: input.productName } : {}),
                      ...(input.logoUrl !== undefined ? { logoUrl: input.logoUrl || null } : {}),
                      ...(input.primaryColor ? { primaryColor: input.primaryColor } : {}),
                      ...(input.accentColor ? { accentColor: input.accentColor } : {}),
                      ...(input.signerName !== undefined ? { signerName: input.signerName || null } : {}),
                      ...(input.signerTitle !== undefined ? { signerTitle: input.signerTitle || null } : {}),
                      ...(input.cosignerName !== undefined ? { cosignerName: input.cosignerName || null } : {}),
                      ...(input.cosignerTitle !== undefined ? { cosignerTitle: input.cosignerTitle || null } : {})
                    }
                  }
                }
              }
            : {})
        },
        include: { branding: true }
      });

      await writeAuditLog({
        request,
        tenantId,
        actorUserId: request.auth?.userId,
        actorEmail: request.auth?.email,
        actorRoles: request.auth?.roles,
        action: "INSTITUTION_SETTINGS_UPDATED",
        targetType: "Tenant",
        targetId: tenantId,
        metadata: input
      });

      response.json({ institution: tenant });
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({ message: "Invalid institution settings.", issues: error.issues });
        return;
      }

      next(error);
    }
  }
);

tenantsRouter.post(
  "/current/logo",
  requireAuth,
  requirePermission("tenant.settings.update"),
  logoUpload.single("logo"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      if (!request.file) {
        response.status(400).json({ message: "No logo file provided." });
        return;
      }

      const { url } = await saveTenantLogo(request.file.buffer, request.file.mimetype, tenantId);
      const branding = await prisma.tenantBranding.upsert({
        where: { tenantId },
        create: { tenantId, logoUrl: url },
        update: { logoUrl: url }
      });

      await writeAuditLog({
        request,
        tenantId,
        actorUserId: request.auth?.userId,
        actorEmail: request.auth?.email,
        actorRoles: request.auth?.roles,
        action: "INSTITUTION_LOGO_UPLOADED",
        targetType: "Tenant",
        targetId: tenantId,
        metadata: { fileSize: request.file.size, mimeType: request.file.mimetype }
      });

      response.status(201).json({ branding });
    } catch (error) {
      if (error instanceof UnsupportedLogoTypeError) {
        response.status(400).json({ message: error.message });
        return;
      }

      next(error);
    }
  }
);

tenantsRouter.post(
  "/current/certificate-signature",
  requireAuth,
  requirePermission("tenant.settings.update"),
  logoUpload.single("signature"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      if (!request.file) {
        response.status(400).json({ message: "No signature file provided." });
        return;
      }

      // Reuses the same tenant-logo storage - it's just an image file under
      // this tenant's uploads, the same way a logo is; it's only the
      // branding.signatureUrl field that marks it as the certificate
      // signature rather than the org logo.
      const { url } = await saveTenantLogo(request.file.buffer, request.file.mimetype, tenantId);
      const branding = await prisma.tenantBranding.upsert({
        where: { tenantId },
        create: { tenantId, signatureUrl: url },
        update: { signatureUrl: url }
      });

      await writeAuditLog({
        request,
        tenantId,
        actorUserId: request.auth?.userId,
        actorEmail: request.auth?.email,
        actorRoles: request.auth?.roles,
        action: "CERTIFICATE_SIGNATURE_UPLOADED",
        targetType: "Tenant",
        targetId: tenantId,
        metadata: { fileSize: request.file.size, mimeType: request.file.mimetype }
      });

      response.status(201).json({ branding });
    } catch (error) {
      if (error instanceof UnsupportedLogoTypeError) {
        response.status(400).json({ message: error.message });
        return;
      }

      next(error);
    }
  }
);

tenantsRouter.get("/:institutionId/branding", async (request, response, next) => {
  try {
    const tenant = await prisma.tenant.findUnique({
      where: { slug: request.params.institutionId.trim().toLowerCase() },
      include: { branding: true }
    });

    if (!tenant || tenant.erasedAt) {
      response.status(404).json({ message: "Workspace ID not found." });
      return;
    }

    response.json({
      institution: tenant.slug,
      branding: tenant.branding ?? {
        productName: "CyberAw3h",
        logoUrl: null,
        primaryColor: "#2563eb",
        accentColor: "#7c3aed"
      }
    });
  } catch (error) {
    next(error);
  }
});
