// Turns a phishing-simulation template into a believable email.
//
// The seeded `scenario` text is a third-person description of the exercise ("A
// supplier emails new banking details and asks Finance to pay urgently"), not an
// email - showing it as the message body made every simulation read like a
// teaching note. This builds what the attacker would actually have sent, in the
// same voice the real bait emails use (see buildBaitEmailBody in the backend
// campaigns service).
//
// Pure and deterministic: everything variable (reference numbers, amounts,
// locations, tokens) is derived from the simulation id, so an email never
// changes between renders and can be unit-tested.

export type EmailCategory =
  | "mfa"
  | "passwordReset"
  | "executive"
  | "invoice"
  | "payroll"
  | "delivery"
  | "student"
  | "dataRequest"
  | "sharedDocument"
  | "itSupport"
  | "securityAlert";

export type SimulationLike = {
  id: string;
  title: string;
  topic: string;
  reason: string;
  scenario?: string;
  riskTags?: string[];
};

export type SimSender = { name: string; address: string; domain: string; color: string };
export type SimFact = { label: string; value: string };
export type SimAttachment = { name: string; sizeLabel: string; kind: "pdf" | "xls" | "zip" | "doc" };
export type SimCta = { label: string; color: string; hoverUrl: string };

export type SimEmail = {
  category: EmailCategory;
  sender: SimSender;
  subject: string;
  importance: "high" | null;
  greeting: string;
  paragraphs: string[];
  facts: SimFact[];
  cta: SimCta | null;
  afterCta: string[];
  attachment: SimAttachment | null;
  signature: { name: string; title?: string; org?: string } | null;
  trailingNote: string | null;
  footer: string;
  preview: string;
  dateLabel: string;
  timeLabel: string;
  recipientEmail: string;
};

// Order matters: the first rule that matches wins, so the more specific
// situations (an executive asking for a payment) sit before the broader ones
// (anything mentioning a payment). Word boundaries are deliberate - the old
// substring check for "it" matched "submit", "with" and "credit", so almost
// every scenario came from "IT Support".
const CATEGORY_RULES: Array<[EmailCategory, RegExp]> = [
  ["mfa", /\b(mfa|multi-?factor|two-?factor|2fa|authenticator|push (notification|prompt)|approval prompt)\b/],
  ["passwordReset", /\b(password (reset|recovery|change)|reset (your |the )?password)\b/],
  ["executive", /\b(executive|ceo|cfo|managing director|senior leader|board member)\b/],
  ["invoice", /\b(invoice|remittance|purchase order|banking details|supplier|vendor)\b/],
  ["payroll", /\b(payslip|payroll|salary|leave request|human resources)\b/],
  ["delivery", /\b(parcel|courier|delivery|package|shipment)\b/],
  ["student", /\b(student|university|campus|registration|exam|tuition)\b/],
  ["dataRequest", /\b(full export|export of|personal records|data request|dataset|data sharing|beneficiar\w*)\b/],
  ["sharedDocument", /\b(shared? (a )?(document|file|folder)|onedrive|sharepoint|google drive|document)\b/],
  ["itSupport", /\b(it support|help ?desk|service desk|infected|virus|malware|pop-?up|wi-?fi|patch|device)\b/]
];

export function detectEmailCategory(simulation: SimulationLike): EmailCategory {
  const text = [simulation.title, simulation.topic, simulation.reason, simulation.scenario ?? "", ...(simulation.riskTags ?? [])]
    .join(" ")
    .toLowerCase();

  return CATEGORY_RULES.find(([, pattern]) => pattern.test(text))?.[0] ?? "securityAlert";
}

function hashString(input: string) {
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function pick<T>(items: T[], seed: number, salt = 0): T {
  return items[(seed + salt * 7919) % items.length];
}

const SENDERS: Record<EmailCategory, { name: string; address: string; color: string }> = {
  mfa: { name: "Microsoft account team", address: "account-security@microsoft-online-alerts.com", color: "#0078d4" },
  passwordReset: { name: "Account Services", address: "no-reply@accounts-passwordreset.net", color: "#5b5fc7" },
  executive: { name: "Nomvula Dlamini", address: "nomvula.dlamini@mail-executive-office.com", color: "#7c3aed" },
  invoice: { name: "Sterling Office Supplies", address: "accounts@sterling-supplies-billing.co.za", color: "#0f766e" },
  payroll: { name: "HR Payroll Services", address: "payroll@hr-payslips-portal.co.za", color: "#be185d" },
  delivery: { name: "SwiftPost Couriers", address: "tracking@swiftpost-delivery-notice.com", color: "#ea580c" },
  student: { name: "Student Administration", address: "registrar@student-portal-secure.ac.za", color: "#4338ca" },
  dataRequest: { name: "Sipho Ndlovu", address: "sipho.ndlovu@projects-collab-hub.org", color: "#0891b2" },
  sharedDocument: { name: "Thandi Mokoena", address: "sharepoint-noreply@sharepoint-docs-share.com", color: "#2563eb" },
  itSupport: { name: "IT Service Desk", address: "servicedesk@it-helpdesk.net", color: "#d97706" },
  securityAlert: { name: "Security Notification", address: "security@verify-account-now.net", color: "#dc2626" }
};

export function inferSimulationSender(simulation: SimulationLike): SimSender {
  const base = SENDERS[detectEmailCategory(simulation)];
  return { ...base, domain: base.address.split("@")[1] ?? "" };
}

type Ctx = {
  first: string;
  email: string;
  seed: number;
  ref: string;
  amount: string;
  fee: string;
  month: string;
  year: number;
  city: string;
  device: string;
  ip: string;
  minutesAgo: string;
};

type Built = {
  subject: string;
  greeting?: string;
  paragraphs: string[];
  facts?: SimFact[];
  cta?: { label: string; color: string; path: string };
  afterCta?: string[];
  attachment?: SimAttachment;
  signature?: { name: string; title?: string; org?: string };
  trailingNote?: string;
  footer?: string;
  importance?: boolean;
};

const BUILDERS: Record<EmailCategory, (c: Ctx) => Built> = {
  mfa: (c) => ({
    subject: "Approve sign-in request - unusual activity on your account",
    importance: true,
    greeting: `Hi ${c.first},`,
    paragraphs: [
      "We detected a sign-in attempt to your account that doesn't match your usual activity. For your security, we've paused the request until you confirm it."
    ],
    facts: [
      { label: "Location", value: c.city },
      { label: "Device", value: c.device },
      { label: "IP address", value: c.ip },
      { label: "Time", value: `Today, ${c.minutesAgo}` }
    ],
    cta: { label: "Approve sign-in", color: "#0078d4", path: "/auth/approve" },
    afterCta: [
      "If this was you, approve the request to finish signing in. If we don't hear from you within **30 minutes**, your account will be temporarily locked to keep it safe."
    ],
    signature: { name: "Microsoft account team" },
    footer: `You're receiving this email because of activity on the account ${c.email}.`
  }),

  passwordReset: (c) => ({
    subject: "Password reset requested for your account",
    greeting: `Hi ${c.first},`,
    paragraphs: [
      `We received a request to reset the password for **${c.email}**.`,
      "Choose a new password using the button below. For your security, this link expires in **60 minutes**."
    ],
    cta: { label: "Reset password", color: "#4f46e5", path: "/reset" },
    afterCta: ["If you didn't request a password reset, you can safely ignore this email - your password won't change."],
    signature: { name: "Account Services", org: "Identity & Access" }
  }),

  executive: (c) => ({
    subject: "Quick favour - are you at your desk?",
    greeting: `${c.first},`,
    paragraphs: [
      "Are you available? I'm heading into back-to-back meetings and can't take calls, but I need something handled quietly today.",
      `I need you to process an urgent payment of **${c.amount}** to a new supplier before 15:00. This is confidential - please don't discuss it with anyone until it's done. I'll send the banking details as soon as you confirm.`,
      "Reply as soon as you see this."
    ],
    signature: { name: "Nomvula Dlamini", title: "Managing Director" },
    trailingNote: "Sent from my iPhone",
    footer: ""
  }),

  invoice: (c) => ({
    subject: `URGENT: Updated banking details - Invoice INV-${c.ref}`,
    importance: true,
    greeting: "Good day,",
    paragraphs: [
      "Please note that our company banking details have changed with immediate effect following an account migration.",
      `Kindly update your records and release the outstanding payment of **${c.amount}** for invoice **INV-${c.ref}** to the new account **before Friday** to avoid late-payment charges and suspension of your supply.`,
      "The new banking details are on page 2 of the attached invoice. Please confirm once payment has been made."
    ],
    attachment: { name: `Invoice_INV-${c.ref}.pdf`, sizeLabel: `${300 + (c.seed % 90)} KB`, kind: "pdf" },
    signature: { name: "Accounts Receivable", org: "Sterling Office Supplies (Pty) Ltd" },
    footer: "Sterling Office Supplies (Pty) Ltd - 42 Vermeulen Street, Pretoria - Reg. 2011/004512/07"
  }),

  payroll: (c) => ({
    subject: `Your ${c.month} payslip is ready - action required`,
    greeting: `Dear ${c.first},`,
    paragraphs: [
      `Your payslip for **${c.month} ${c.year}** is now available on the employee self-service portal.`,
      "Before the next payment run, please confirm that your banking details are up to date. Payslips are released only once details have been verified."
    ],
    cta: { label: "View payslip", color: "#0f766e", path: "/payslips" },
    afterCta: ["Verification must be completed within **3 working days**."],
    signature: { name: "HR Payroll Services", org: "Human Resources" }
  }),

  delivery: (c) => ({
    subject: "Delivery attempt failed - reschedule your parcel",
    greeting: `Hi ${c.first},`,
    paragraphs: [
      `We tried to deliver your parcel **SP${c.ref}** today but nobody was available to receive it.`,
      `Your parcel is being held at our depot. Please confirm your delivery details and pay the small redelivery fee of **${c.fee}** to reschedule. Parcels not collected within 48 hours are returned to the sender.`
    ],
    cta: { label: "Reschedule delivery", color: "#ea580c", path: "/redeliver" },
    signature: { name: "SwiftPost Customer Care" },
    footer: "SwiftPost Couriers (Pty) Ltd - Customer Care 0860 555 010"
  }),

  student: (c) => ({
    subject: "Registration on hold - verify your student account",
    importance: true,
    greeting: `Dear ${c.first},`,
    paragraphs: [
      `Your registration for the **${c.year}** academic year has been placed **on hold** because your student account could not be verified.`,
      "Verify your details by **17:00 today** to avoid deregistration and loss of exam admission."
    ],
    cta: { label: "Verify student account", color: "#4338ca", path: "/verify" },
    signature: { name: "Student Administration", title: "Registrar's Office", org: "University Registry" }
  }),

  dataRequest: (c) => ({
    subject: "Full beneficiary export needed by EOD",
    greeting: `Hi ${c.first},`,
    paragraphs: [
      "For the funding report I need the **full export** of the beneficiary records - ID numbers, contact details and home addresses - by end of day.",
      "Filtering it down will take too long and the funder is chasing me. Please upload everything to the link below and I'll sort out the rest."
    ],
    cta: { label: "Upload files securely", color: "#0891b2", path: "/upload" },
    signature: { name: "Sipho Ndlovu", title: "Project Lead", org: "Community Partnerships" }
  }),

  sharedDocument: () => ({
    subject: 'Thandi Mokoena shared "Q3 Salary Adjustments.xlsx" with you',
    paragraphs: ["**Thandi Mokoena** shared a file with you.", "Here's the document that Thandi shared with you."],
    attachment: { name: "Q3 Salary Adjustments.xlsx", sizeLabel: "48 KB", kind: "xls" },
    cta: { label: "Open", color: "#2563eb", path: "/files/open" },
    footer: "This email was sent because Thandi Mokoena shared a file with you."
  }),

  itSupport: (c) => ({
    subject: "Action required: security update for your device",
    importance: true,
    greeting: `Hi ${c.first},`,
    paragraphs: [
      "Our monitoring system has flagged your device as **out of date** and potentially exposed to a recently discovered vulnerability.",
      "To stay connected to the network you must install the security update today, then restart your computer."
    ],
    cta: { label: "Download update", color: "#d97706", path: "/update" },
    afterCta: ["Devices that haven't been updated by the end of the day will be removed from the network."],
    signature: { name: "IT Service Desk", org: "Information & Communication Technology" }
  }),

  securityAlert: (c) => ({
    subject: "Unusual sign-in activity on your account",
    importance: true,
    greeting: `Hi ${c.first},`,
    paragraphs: ["We noticed a sign-in to your account from a device we don't recognise."],
    facts: [
      { label: "Location", value: c.city },
      { label: "Device", value: c.device },
      { label: "Time", value: `Today, ${c.minutesAgo}` }
    ],
    cta: { label: "Review activity", color: "#dc2626", path: "/review" },
    afterCta: ["If this wasn't you, review the activity now and secure your account. If no action is taken within 24 hours, access may be restricted."],
    signature: { name: "Security Notification Team", org: "Account Protection" }
  })
};

const CITIES = ["Lagos, Nigeria", "Bucharest, Romania", "Hanoi, Vietnam", "Moscow, Russia", "Sao Paulo, Brazil"];
const DEVICES = ["Windows 11 - Chrome", "Android - Chrome", "Linux - Firefox", "macOS - Safari"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

function pad(value: number) {
  return value.toString().padStart(2, "0");
}

function formatRand(value: number) {
  return `R${value.toLocaleString("en-ZA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function buildSimulationEmail(
  simulation: SimulationLike,
  options: { recipientName?: string; recipientEmail?: string; now?: Date } = {}
): SimEmail {
  const category = detectEmailCategory(simulation);
  const sender = inferSimulationSender(simulation);
  const seed = hashString(simulation.id);
  const now = options.now ?? new Date();
  const first = options.recipientName?.trim().split(/\s+/)[0] || "there";
  const recipientEmail = options.recipientEmail?.trim() || "you@institution.edu";
  const earlier = new Date(now.getTime() - (12 + (seed % 40)) * 60_000);

  const ctx: Ctx = {
    first,
    email: recipientEmail,
    seed,
    ref: String(10000 + (seed % 89999)),
    amount: formatRand(48250 + (seed % 9) * 12500),
    fee: formatRand(35 + (seed % 5) * 10),
    month: MONTHS[now.getMonth()],
    year: now.getFullYear(),
    city: pick(CITIES, seed),
    device: pick(DEVICES, seed, 1),
    ip: `${102 + (seed % 90)}.${(seed >> 4) % 255}.${(seed >> 8) % 255}.${(seed >> 12) % 255}`,
    minutesAgo: `${pad(earlier.getHours())}:${pad(earlier.getMinutes())}`
  };

  const built = BUILDERS[category](ctx);
  const token = seed.toString(16).padStart(8, "0") + (seed % 4096).toString(16);
  const host = category === "mfa" || category === "passwordReset" ? "login" : "secure";

  const greeting = built.greeting ?? "";
  const previewSource = built.paragraphs[0]?.replace(/\*\*/g, "") ?? "";

  return {
    category,
    sender,
    subject: built.subject,
    importance: built.importance ? "high" : null,
    greeting,
    paragraphs: built.paragraphs,
    facts: built.facts ?? [],
    cta: built.cta
      ? {
          label: built.cta.label,
          color: built.cta.color,
          hoverUrl: `https://${host}.${sender.domain}${built.cta.path}?id=${token}`
        }
      : null,
    afterCta: built.afterCta ?? [],
    attachment: built.attachment ?? null,
    signature: built.signature ?? null,
    trailingNote: built.trailingNote ?? null,
    footer: built.footer ?? "This is an automated message. Please do not reply directly to this email.",
    preview: previewSource.length > 120 ? `${previewSource.slice(0, 117)}...` : previewSource,
    dateLabel: now.toLocaleDateString("en-ZA", { weekday: "short", day: "numeric", month: "short" }),
    timeLabel: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
    recipientEmail
  };
}
