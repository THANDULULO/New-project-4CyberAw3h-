import { env } from "../../config/env.js";

type EmailAttachment = {
  name: string;
  content: Buffer;
};

type EmailNotificationInput = {
  to: string;
  displayName: string;
  title: string;
  message: string;
  targetUrl?: string | null;
  attachments?: EmailAttachment[];
};

const BREVO_SEND_URL = "https://api.brevo.com/v3/smtp/email";

function isBrevoConfigured() {
  return env.emailDelivery === "brevo" && Boolean(env.brevoApiKey && env.emailFrom);
}

async function sendViaBrevo(payload: {
  to: { email: string }[];
  subject: string;
  htmlContent: string;
  textContent?: string;
  sender?: { email: string; name?: string };
  attachment?: { name: string; content: string }[];
}) {
  if (!env.brevoApiKey || !env.emailFrom) {
    throw new Error("Brevo email delivery is enabled but Brevo settings are incomplete.");
  }

  const response = await fetch(BREVO_SEND_URL, {
    method: "POST",
    headers: {
      "api-key": env.brevoApiKey,
      "content-type": "application/json",
      accept: "application/json"
    },
    body: JSON.stringify({
      sender: payload.sender ?? { email: env.emailFrom, name: env.emailFromName },
      ...payload
    })
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Brevo email delivery failed (${response.status}): ${body}`);
  }

  const result = (await response.json()) as { messageId?: string };
  return { messageId: result.messageId ?? "" };
}

export function isEmailDeliveryEnabled() {
  return env.emailDelivery === "brevo";
}

export async function sendNotificationEmail(input: EmailNotificationInput) {
  if (!isBrevoConfigured() || !env.emailFrom) return false;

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

  const result = await sendViaBrevo({
    to: [{ email: deliveryRecipient.to }],
    subject: deliveryRecipient.isOverridden ? `[DEV REDIRECT] ${input.title}` : input.title,
    textContent: text,
    htmlContent: [
      `<p>Hi ${escapeHtml(input.displayName)},</p>`,
      deliveryRecipient.isOverridden
        ? `<p><strong>Local dev redirect:</strong> this message was originally addressed to ${escapeHtml(input.to)}.</p>`
        : "",
      `<p>${escapeHtml(input.message).replaceAll("\n", "<br>")}</p>`,
      `<p><a href="${escapeHtml(actionUrl)}">Open CyberAw3h</a></p>`,
      "<p>You are receiving this because email notifications are enabled in your CyberAw3h settings.</p>"
    ].join(""),
    ...(input.attachments?.length
      ? { attachment: input.attachments.map((file) => ({ name: file.name, content: file.content.toString("base64") })) }
      : {})
  });

  return {
    messageId: result.messageId
  };
}

// bodyHtml must be a self-contained HTML body — the tracking URL is embedded
// naturally inside it by buildBaitEmailBody. No buttons or report links here.
type BaitEmailInput = {
  to: string;
  displayName: string;
  senderName: string;
  senderDomain: string;
  subject: string;
  bodyHtml: string;
};

export async function sendBaitSimulationEmail(input: BaitEmailInput) {
  if (!isBrevoConfigured() || !env.emailFrom) return false;

  const deliveryRecipient = getDeliveryRecipient(input.to);
  const devBanner = deliveryRecipient.isOverridden
    ? `<p style="background:#fff3cd;border:1px solid #ffc107;font-size:12px;margin:0 0 16px;padding:10px 14px;"><strong>DEV REDIRECT</strong> — Originally addressed to ${escapeHtml(input.to)}</p>`
    : "";

  // Deliberately plain — looks like a real business email, no CyberAw3h branding
  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width" /></head>
<body style="background:#f9fafb;font-family:Calibri,Arial,Helvetica,sans-serif;margin:0;padding:32px 0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;">
    <tr>
      <td style="background:#ffffff;border:1px solid #e5e7eb;padding:36px 40px;">
        ${devBanner}
        ${input.bodyHtml}
      </td>
    </tr>
  </table>
</body>
</html>`;

  const result = await sendViaBrevo({
    sender: { email: env.emailFrom, name: input.senderName },
    to: [{ email: deliveryRecipient.to }],
    subject: deliveryRecipient.isOverridden ? `[SIM BAIT] ${input.subject}` : input.subject,
    htmlContent: html
  });

  return { messageId: result.messageId };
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
