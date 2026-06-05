import { env } from "../../config/env.js";
import { prisma } from "../../config/prisma.js";
import { isEmailDeliveryEnabled, sendNotificationEmail } from "./email.service.js";

const recipient = (process.argv[2] ?? env.smtpUser)?.trim().toLowerCase();

if (!recipient) {
  throw new Error("Provide a recipient email address, for example: npm run email:test --workspace backend -- you@gmail.com");
}

if (!isEmailDeliveryEnabled()) {
  throw new Error("Set EMAIL_DELIVERY=smtp before sending a test email.");
}

const user = await prisma.user.findFirst({
  where: {
    email: recipient
  },
  select: {
    displayName: true
  }
});

await sendNotificationEmail({
  to: recipient,
  displayName: user?.displayName ?? recipient.split("@")[0] ?? "CyberAw3h user",
  title: "CyberAw3h email test",
  message: "Email notifications are ready. Upcoming quizzes and content changes can now reach users outside the app.",
  targetUrl: "/app/notifications"
});

await prisma.$disconnect();

console.log(
  `CyberAw3h test email sent to ${recipient}${user ? ` for ${user.displayName}` : ""}.`
);
