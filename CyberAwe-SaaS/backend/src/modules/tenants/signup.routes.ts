import bcrypt from "bcryptjs";
import { InstitutionCategory, PlanTier, Prisma, Role, SubscriptionStatus, UserStatus } from "@prisma/client";
import { Router } from "express";
import { z, ZodError } from "zod";
import { logger } from "../../config/logger.js";
import { prisma } from "../../config/prisma.js";
import { createRateLimiter } from "../../middleware/rateLimit.js";
import { writeAuditLog } from "../audit/audit.service.js";
import { isEmailDeliveryEnabled, sendNotificationEmail } from "../notifications/email.service.js";
import { incrementThrottleBucket } from "../security/throttleStore.js";
import { generateTemporaryPassword } from "../users/users.service.js";

export const signupRouter = Router();

const DAY_MS = 24 * 60 * 60 * 1000;
const TRIAL_DAYS = 14;
const TRIAL_SEATS = 25;
const MAX_SIGNUPS_PER_DAY = 25;
const MAX_SIGNUPS_PER_EMAIL_PER_DAY = 2;

export const RESERVED_WORKSPACE_IDS = new Set([
  "admin", "api", "app", "assets", "auth", "billing", "cyberaw3h", "demo", "help", "login", "mail",
  "platform", "root", "signup", "static", "status", "support", "system", "test", "www"
]);

export const signupSchema = z.object({
  organizationName: z.string().trim().min(2, "Enter your organization's name.").max(140),
  workspaceId: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "Workspace ID needs at least 3 characters.")
    .max(40)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single hyphens only."),
  adminName: z.string().trim().min(2, "Enter your full name.").max(120),
  adminEmail: z.string().trim().toLowerCase().email("Enter a valid work email.").max(180),
  confirmedAuthority: z.literal(true, {
    errorMap: () => ({ message: "Please confirm you are authorised to set this workspace up." })
  })
});

const signupIpLimiter = createRateLimiter({
  name: "signup-ip",
  windowMs: 60 * 60 * 1000,
  maxRequests: 10,
  auditAction: "SIGNUP_RATE_LIMITED",
  reason: "Too many workspace sign-ups from this address.",
  message: "Too many sign-up attempts. Please try again later."
});

signupRouter.post("/", signupIpLimiter, async (request, response, next) => {
  try {
    // The temporary password only ever travels by email, so signing up proves the applicant
    // owns the address. Without working email delivery there is no safe way to hand it over.
    if (!isEmailDeliveryEnabled()) {
      response.status(503).json({ message: "Sign-up is temporarily unavailable. Please try again later." });
      return;
    }

    const input = signupSchema.parse(request.body);

    if (RESERVED_WORKSPACE_IDS.has(input.workspaceId)) {
      response.status(409).json({ message: "That workspace ID is reserved. Please choose another." });
      return;
    }

    const globalBucket = await incrementThrottleBucket("signup-global-daily", DAY_MS);
    if (globalBucket.count > MAX_SIGNUPS_PER_DAY) {
      response.status(429).json({ message: "New sign-ups are paused for today. Please try again tomorrow." });
      return;
    }

    const emailBucket = await incrementThrottleBucket(`signup-email:${input.adminEmail}`, DAY_MS);
    if (emailBucket.count > MAX_SIGNUPS_PER_EMAIL_PER_DAY) {
      response.status(429).json({ message: "This email has already been used to sign up today." });
      return;
    }

    const taken = await prisma.tenant.findUnique({ where: { slug: input.workspaceId }, select: { id: true } });
    if (taken) {
      response.status(409).json({ message: "That workspace ID is already taken. Please choose another." });
      return;
    }

    const temporaryPassword = generateTemporaryPassword();
    const passwordHash = await bcrypt.hash(temporaryPassword, 12);
    const trialEndsAt = new Date(Date.now() + TRIAL_DAYS * DAY_MS);

    const { tenant, admin } = await prisma.$transaction(async (tx) => {
      const createdTenant = await tx.tenant.create({
        data: {
          name: input.organizationName,
          slug: input.workspaceId,
          planTier: PlanTier.TRIAL,
          subscriptionStatus: SubscriptionStatus.TRIAL,
          seatsTotal: TRIAL_SEATS,
          trialEndsAt,
          branding: { create: {} },
          departments: { create: { name: "Administration" } }
        },
        include: { departments: true }
      });

      const createdAdmin = await tx.user.create({
        data: {
          tenantId: createdTenant.id,
          departmentId: createdTenant.departments[0]?.id ?? null,
          email: input.adminEmail,
          displayName: input.adminName,
          institutionCategory: InstitutionCategory.MANAGEMENT,
          passwordHash,
          mustChangePassword: true,
          status: UserStatus.ACTIVE,
          roleAssignments: { create: { tenantId: createdTenant.id, role: Role.TENANT_ADMIN } }
        }
      });

      return { tenant: createdTenant, admin: createdAdmin };
    });

    await writeAuditLog({
      request,
      tenantId: tenant.id,
      actorUserId: admin.id,
      actorEmail: admin.email,
      actorRoles: [Role.TENANT_ADMIN],
      action: "INSTITUTION_SELF_SIGNUP",
      targetType: "Tenant",
      targetId: tenant.id,
      metadata: { institutionId: tenant.slug, name: tenant.name, trialEndsAt: trialEndsAt.toISOString() }
    });

    let emailSent = true;
    try {
      const result = await sendNotificationEmail({
        to: admin.email,
        displayName: admin.displayName,
        title: `Your CyberAw3h workspace "${tenant.name}" is ready`,
        message:
          `Welcome to CyberAw3h. Your workspace for ${tenant.name} has been created with a ${TRIAL_DAYS}-day ` +
          `free trial for up to ${TRIAL_SEATS} people.\n\n` +
          `Workspace ID: ${tenant.slug}\nEmail: ${admin.email}\nTemporary password: ${temporaryPassword}\n\n` +
          `Sign in with these details. You'll be asked to choose your own password straight away.`,
        targetUrl: "/login"
      });
      emailSent = Boolean(result);
    } catch (error) {
      emailSent = false;
      logger.error({ err: error, tenantId: tenant.id }, "Failed to send self-signup welcome email");
    }

    response.status(201).json({
      workspaceId: tenant.slug,
      organizationName: tenant.name,
      adminEmail: admin.email,
      trialEndsAt: trialEndsAt.toISOString(),
      emailSent
    });
  } catch (error) {
    if (error instanceof ZodError) {
      response.status(400).json({ message: error.issues[0]?.message ?? "Please check the form and try again.", issues: error.issues });
      return;
    }

    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      response.status(409).json({ message: "That workspace ID is already taken. Please choose another." });
      return;
    }

    next(error);
  }
});
