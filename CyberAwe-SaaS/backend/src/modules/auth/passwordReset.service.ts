import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../../config/prisma.js";
import { logger } from "../../config/logger.js";
import { sendEmail, buildNotificationEmail } from "../notifications/email.service.js";
import { env } from "../../config/env.js";

const RESET_TOKEN_EXPIRY_MS = 60 * 60 * 1000; // 1 hour

export const forgotPasswordSchema = z.object({
  institutionId: z.string().min(1),
  email: z.string().email()
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1),
  newPassword: z
    .string()
    .min(10, "Password must be at least 10 characters.")
    .regex(/[A-Z]/, "Password must contain at least one uppercase letter.")
    .regex(/[0-9]/, "Password must contain at least one number.")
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

  const emailPayload = buildNotificationEmail({
    recipientName: user.displayName.split(" ")[0] ?? user.displayName,
    subject: "Reset your CyberAw3h password",
    heading: "Password reset request",
    body: "We received a request to reset your CyberAw3h password. Click the button below to set a new password. This link expires in 1 hour.",
    ctaLabel: "Reset Password",
    ctaUrl: resetUrl
  });

  await sendEmail({
    to: user.email,
    subject: "Reset your CyberAw3h password",
    tenantId: tenant.id,
    template: "password_reset",
    ...emailPayload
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
        select: { id: true, authProvider: true, status: true }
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
        status: "ACTIVE"
      }
    }),
    prisma.passwordResetToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() }
    })
  ]);

  logger.info({ userId: record.userId }, "Password reset completed");

  return { ok: true };
}
