import { env } from "../../config/env.js";

type EmailNotificationInput = {
  to: string;
  displayName: string;
  title: string;
  message: string;
  targetUrl?: string | null;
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
    ].join("")
  });

  return {
    messageId: result.messageId
  };
}

type BaitEmailInput = {
  to: string;
  displayName: string;
  senderName: string;
  senderDomain: string;
  subject: string;
  bodyHtml: string;
  clickUrl: string;
};

export async function sendBaitSimulationEmail(input: BaitEmailInput) {
  if (!isBrevoConfigured() || !env.emailFrom) return false;

  const deliveryRecipient = getDeliveryRecipient(input.to);
  const devBanner = deliveryRecipient.isOverridden
    ? `<div style="background:#fff3cd;border:1px solid #ffc107;border-radius:6px;font-size:12px;margin-bottom:16px;padding:10px 14px;"><strong>DEV REDIRECT</strong> — Originally addressed to ${escapeHtml(input.to)}</div>`
    : "";

  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width" /></head>
<body style="background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;margin:0;padding:24px 0;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;">
    <tr><td>
      ${devBanner}
      <div style="background:#ffffff;border:1px solid #e4e4e7;border-radius:8px;overflow:hidden;">
        <div style="background:#1e40af;padding:16px 24px;">
          <p style="color:#bfdbfe;font-size:11px;font-weight:600;letter-spacing:0.08em;margin:0;text-transform:uppercase;">${escapeHtml(input.senderName)}</p>
        </div>
        <div style="padding:24px 28px;">
          ${input.bodyHtml}
          <p style="margin:24px 0 8px;">
            <a href="${escapeHtml(input.clickUrl)}"
               style="background:#1e40af;border-radius:6px;color:#ffffff;display:inline-block;font-size:14px;font-weight:600;padding:12px 24px;text-decoration:none;">
              Continue →
            </a>
          </p>
          <p style="color:#71717a;font-size:11px;margin-top:16px;">
            ${escapeHtml(input.senderName)} · ${escapeHtml(input.senderDomain)}
          </p>
        </div>
      </div>
    </td></tr>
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
