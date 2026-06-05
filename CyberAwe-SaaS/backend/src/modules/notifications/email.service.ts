import nodemailer from "nodemailer";
import { env } from "../../config/env.js";

type EmailNotificationInput = {
  to: string;
  displayName: string;
  title: string;
  message: string;
  targetUrl?: string | null;
};

let cachedTransport: nodemailer.Transporter | null = null;

function getTransport() {
  if (env.emailDelivery !== "smtp") return null;

  if (!env.smtpHost || !env.smtpUser || !env.smtpPassword || !env.emailFrom) {
    throw new Error("SMTP email delivery is enabled but SMTP settings are incomplete.");
  }

  cachedTransport ??= nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpSecure,
    auth: {
      user: env.smtpUser,
      pass: env.smtpPassword
    }
  });

  return cachedTransport;
}

export function isEmailDeliveryEnabled() {
  return env.emailDelivery === "smtp";
}

export async function sendNotificationEmail(input: EmailNotificationInput) {
  const transport = getTransport();
  if (!transport || !env.emailFrom) return false;

  const actionUrl = input.targetUrl ? new URL(input.targetUrl, env.frontendUrl).toString() : env.frontendUrl;
  const deliveryRecipient = getDeliveryRecipient(input.to);
  const devOverrideLine = deliveryRecipient.isOverridden
    ? [`Local dev redirect: this message was originally addressed to ${input.to}.`, ""]
    : [];
  const text = [
    `Hi ${input.displayName},`,
    "",
    ...devOverrideLine,
    input.message,
    "",
    `Open CyberAw3h: ${actionUrl}`,
    "",
    "You are receiving this because email notifications are enabled in your CyberAw3h settings."
  ].join("\n");

  const result = await transport.sendMail({
    from: env.emailFrom,
    to: deliveryRecipient.to,
    subject: deliveryRecipient.isOverridden ? `[DEV REDIRECT] ${input.title}` : input.title,
    text,
    html: [
      `<p>Hi ${escapeHtml(input.displayName)},</p>`,
      deliveryRecipient.isOverridden
        ? `<p><strong>Local dev redirect:</strong> this message was originally addressed to ${escapeHtml(input.to)}.</p>`
        : "",
      `<p>${escapeHtml(input.message)}</p>`,
      `<p><a href="${escapeHtml(actionUrl)}">Open CyberAw3h</a></p>`,
      "<p>You are receiving this because email notifications are enabled in your CyberAw3h settings.</p>"
    ].join("")
  });

  return {
    messageId: result.messageId
  };
}

function getDeliveryRecipient(originalRecipient: string) {
  if (!env.isProduction && env.emailDevRecipientOverride) {
    return {
      to: env.emailDevRecipientOverride,
      isOverridden: true
    };
  }

  return {
    to: originalRecipient,
    isOverridden: false
  };
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\"", "&quot;")
    .replaceAll("'", "&#039;");
}
