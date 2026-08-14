import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { logger } from "../../config/logger.js";
import { sendNotificationEmail } from "../notifications/email.service.js";
import { env } from "../../config/env.js";

const RESET_TOKEN_EXPIRY_MS = 60 * 60 * 1000; // 1 hour

export const forgotPasswordSchema = z.object({
  institutionId: z.string().min(1),
  email: z.string().email()
});

export const newPasswordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters.")
  .regex(/[A-Z]/, "Password must contain at least one uppercase letter.")
  .regex(/[0-9]/, "Password must contain at least one number.")
  .regex(/[^A-Za-z0-9]/, "Password must contain at least one special character.");

export const resetPasswordSchema = z.object({
  token: z.string().min(1),
  newPassword: newPasswordSchema
});

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function requestPasswordReset(institutionId: string, email: string) {
  const tenant = await prisma.tenant.findFirst({
    where: { slug: institutionId.trim().toLowerCase() },
    select: { id: true, name: true }
  });

  if (!tenant) {
    // Return success regardless to avoid email enumeration
    return { ok: true };
  }

  const user = await prisma.user.findFirst({
    where: {
      tenantId: tenant.id,
      email: email.trim().toLowerCase(),
      authProvider: "PASSWORD"
    },
    select: { id: true, email: true, displayName: true }
  });

  if (!user) {
    return { ok: true };
  }

  // Invalidate existing unexpired tokens for this user
  await prisma.passwordResetToken.updateMany({
    where: {
      userId: user.id,
      usedAt: null,
      expiresAt: { gt: new Date() }
    },
    data: { usedAt: new Date() }
  });

  const rawToken = randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + RESET_TOKEN_EXPIRY_MS);

  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt
    }
  });

  const resetUrl = `${env.frontendUrl}/reset-password?token=${rawToken}`;

  await sendNotificationEmail({
    to: user.email,
    displayName: user.displayName,
    title: "Reset your CyberAw3h password",
    message: "We received a request to reset your CyberAw3h password. Click the link below to set a new password. This link expires in 1 hour.",
    targetUrl: resetUrl
  });

  logger.info({ userId: user.id }, "Password reset email dispatched");

  return { ok: true };
}

export async function resetPassword(rawToken: string, newPassword: string) {
  const tokenHash = hashToken(rawToken);

  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: { id: true, email: true, displayName: true, authProvider: true, status: true }
      }
    }
  });

  if (!record || record.usedAt || record.expiresAt < new Date()) {
    return { ok: false, reason: "This reset link is invalid or has expired. Please request a new one." };
  }

  if (record.user.authProvider !== "PASSWORD") {
    return { ok: false, reason: "This account uses Microsoft sign-in and does not have a CyberAw3h password." };
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: record.userId },
      data: {
        passwordHash,
        status: "ACTIVE",
        mustChangePassword: false
      }
    }),
    prisma.passwordResetToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() }
    })
  ]);

  logger.info({ userId: record.userId }, "Password reset completed");

  // Best-effort: the reset already succeeded regardless of this notification.
  sendNotificationEmail({
    to: record.user.email,
    displayName: record.user.displayName,
    title: "Your CyberAw3h password was changed",
    message:
      "Your CyberAw3h password was just changed. If this was you, no action is needed. If you didn't make this change, contact your institution's administrator right away."
  }).catch((error: unknown) => {
    logger.warn({ err: error, userId: record.userId }, "Failed to send password-changed confirmation email");
  });

  return { ok: true };
}
