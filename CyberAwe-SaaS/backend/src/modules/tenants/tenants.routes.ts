import { Router } from "express";
import { ZodError } from "zod";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { requireAuth, requireRoles } from "../../middleware/auth.js";

export const tenantsRouter = Router();

const updateTenantSettingsSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  productName: z.string().min(2).max(80).optional(),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  maxCyberChips: z.coerce.number().int().min(1).max(20).optional(),
  cyberChipRegenMinutes: z.coerce.number().int().min(5).max(1440).optional()
});

tenantsRouter.use(requireAuth);

tenantsRouter.get("/", requireRoles("PLATFORM_OWNER"), async (_request, response, next) => {
  try {
    const tenants = await prisma.tenant.findMany({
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

    response.json({ tenants });
  } catch (error) {
    next(error);
  }
});

tenantsRouter.get("/current/settings", async (request, response, next) => {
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
      response.status(404).json({ message: "Tenant not found." });
      return;
    }

    response.json({ tenant });
  } catch (error) {
    next(error);
  }
});

tenantsRouter.patch(
  "/current/settings",
  requireRoles("TENANT_ADMIN", "PLATFORM_OWNER"),
  async (request, response, next) => {
    try {
      const tenantId = request.auth?.tenantId;

      if (!tenantId) {
        response.status(401).json({ message: "Authentication required." });
        return;
      }

      const input = updateTenantSettingsSchema.parse(request.body);
      const tenant = await prisma.tenant.update({
        where: { id: tenantId },
        data: {
          name: input.name,
          maxCyberChips: input.maxCyberChips,
          cyberChipRegenMinutes: input.cyberChipRegenMinutes,
          branding:
            input.productName || input.primaryColor || input.accentColor
              ? {
                  upsert: {
                    update: {
                      productName: input.productName,
                      primaryColor: input.primaryColor,
                      accentColor: input.accentColor
                    },
                    create: {
                      productName: input.productName ?? "CyberAw3h",
                      primaryColor: input.primaryColor ?? "#105c6e",
                      accentColor: input.accentColor ?? "#f0b429"
                    }
                  }
                }
              : undefined
        },
        include: { branding: true }
      });

      response.json({ tenant });
    } catch (error) {
      if (error instanceof ZodError) {
        response.status(400).json({ message: "Invalid tenant settings.", issues: error.issues });
        return;
      }

      next(error);
    }
  }
);

tenantsRouter.get("/:slug/branding", async (request, response, next) => {
  try {
    const tenant = await prisma.tenant.findUnique({
      where: { slug: request.params.slug },
      include: { branding: true }
    });

    if (!tenant) {
      response.status(404).json({ message: "Tenant not found." });
      return;
    }

    response.json({
      tenant: tenant.slug,
      branding: tenant.branding
    });
  } catch (error) {
    next(error);
  }
});
