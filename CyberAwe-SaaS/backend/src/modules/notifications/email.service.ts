import nodemailer from "nodemailer";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { prisma } from "../../config/prisma.js";

export type EmailPayload = {
  to: string;
  subject: string;
  html: string;
  text: string;
  tenantId?: string | null;
  template?: string;
};

export type EmailDeliveryStatus = "SENT" | "FAILED" | "SKIPPED_DISABLED" | "SKIPPED_NOT_CONFIGURED";

function createTransport() {
  if (!env.smtpHost) return null;

  return nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpPort === 465,
    auth: env.smtpUser && env.smtpPassword
      ? { user: env.smtpUser, pass: env.smtpPassword }
      : undefined
  });
}

async function recordDelivery(input: {
  tenantId: string | null;
  toEmail: string;
  subject: string;
  template: string;
  status: EmailDeliveryStatus;
  sentAt?: Date | null;
  errorDetail?: string | null;
}) {
  try {
    await prisma.emailDelivery.create({
      data: {
        tenantId: input.tenantId,
        toEmail: input.toEmail,
        subject: input.subject,
        template: input.template,
        status: input.status,
        sentAt: input.sentAt ?? null,
        errorDetail: input.errorDetail ?? null
      }
    });
  } catch (error) {
    logger.error({ err: error }, "Failed to record email delivery log entry");
  }
}

export async function sendEmail(payload: EmailPayload): Promise<boolean> {
  const tenantId = payload.tenantId ?? null;
  const template = payload.template ?? "generic";

  if (!env.emailDeliveryEnabled) {
    logger.debug({ to: payload.to, subject: payload.subject }, "Email skipped — EMAIL_DELIVERY_ENABLED is false");
    await recordDelivery({ tenantId, toEmail: payload.to, subject: payload.subject, template, status: "SKIPPED_DISABLED" });
    return false;
  }

  const transport = createTransport();

  if (!transport) {
    logger.debug({ to: payload.to, subject: payload.subject }, "Email skipped — SMTP not configured");
    await recordDelivery({ tenantId, toEmail: payload.to, subject: payload.subject, template, status: "SKIPPED_NOT_CONFIGURED" });
    return false;
  }

  try {
    await transport.sendMail({
      from: env.smtpFrom,
      to: payload.to,
      subject: payload.subject,
      html: payload.html,
      text: payload.text
    });

    logger.info({ to: payload.to, subject: payload.subject }, "Email sent");
    await recordDelivery({
      tenantId,
      toEmail: payload.to,
      subject: payload.subject,
      template,
      status: "SENT",
      sentAt: new Date()
    });
    return true;
  } catch (error) {
    logger.error({ err: error, to: payload.to }, "Email delivery failed");
    await recordDelivery({
      tenantId,
      toEmail: payload.to,
      subject: payload.subject,
      template,
      status: "FAILED",
      errorDetail: error instanceof Error ? error.message : String(error)
    });
    return false;
  }
}

export async function getEmailDeliveries(tenantId: string, pagination: { page: number; pageSize: number }) {
  const where = { tenantId };
  const [total, deliveries] = await Promise.all([
    prisma.emailDelivery.count({ where }),
    prisma.emailDelivery.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (pagination.page - 1) * pagination.pageSize,
      take: pagination.pageSize
    })
  ]);

  return { total, deliveries };
}

export function buildNotificationEmail(opts: {
  recipientName: string;
  subject: string;
  heading: string;
  body: string;
  ctaLabel?: string;
  ctaUrl?: string;
  productName?: string;
}): Pick<EmailPayload, "html" | "text"> {
  const { recipientName, heading, body, ctaLabel, ctaUrl, productName = "CyberAw3h" } = opts;

  const cta =
    ctaLabel && ctaUrl
      ? `<p style="margin:24px 0 0"><a href="${ctaUrl}" style="background:#105c6e;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;font-weight:600">${ctaLabel}</a></p>`
      : "";

  const html = `<!DOCTYPE html><html><body style="font-family:system-ui,sans-serif;background:#f4f7f9;margin:0;padding:32px">
<div style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden">
  <div style="background:#105c6e;padding:24px 32px">
    <h1 style="color:#fff;margin:0;font-size:22px">${productName}</h1>
  </div>
  <div style="padding:32px">
    <p style="color:#555;margin:0 0 8px">Hi ${recipientName},</p>
    <h2 style="color:#0f172a;margin:0 0 16px">${heading}</h2>
    <p style="color:#374151;line-height:1.6;margin:0">${body}</p>
    ${cta}
  </div>
  <div style="background:#f8fafc;padding:16px 32px;border-top:1px solid #e5e7eb">
    <p style="color:#9ca3af;font-size:12px;margin:0">This email was sent by ${productName} on behalf of your organization. Do not reply to this email.</p>
  </div>
</div>
</body></html>`;

  const text = `Hi ${recipientName},\n\n${heading}\n\n${body}${ctaLabel && ctaUrl ? `\n\n${ctaLabel}: ${ctaUrl}` : ""}\n\n${productName}`;

  return { html, text };
}
