import { prisma } from "../../config/prisma.js";

export type ThreatFeedItem = {
  id: string;
  title: string;
  topic: string;
  severity: "HIGH" | "MEDIUM" | "LOW";
  trainingNudge: string;
  source?: string;
  publishedAt?: string;
};

const CURATED_THREATS: ThreatFeedItem[] = [
  {
    id: "credential-theft-2026",
    title: "Credential theft remains the highest-impact awareness scenario for institutional accounts",
    topic: "Password Security",
    severity: "HIGH",
    trainingNudge: "Prioritize MFA prompts, password reuse, and fake login-page checks.",
    source: "CyberAw3h Threat Intelligence",
    publishedAt: "2026-05-15"
  },
  {
    id: "invoice-phishing-2026",
    title: "Finance-themed phishing lures are trending in institutional inboxes",
    topic: "Phishing Awareness",
    severity: "HIGH",
    trainingNudge: "Use link inspection, sender verification, and reporting drills.",
    source: "CyberAw3h Threat Intelligence",
    publishedAt: "2026-05-28"
  },
  {
    id: "data-sharing-overshare",
    title: "Accidental oversharing remains a recurring audit evidence gap",
    topic: "Data Handling",
    severity: "MEDIUM",
    trainingNudge: "Reinforce classification, storage, and recipient-check habits.",
    source: "CyberAw3h Threat Intelligence",
    publishedAt: "2026-05-20"
  },
  {
    id: "ransomware-edu-spike",
    title: "Ransomware targeting educational institutions has increased 40% in 2026",
    topic: "Malware Awareness",
    severity: "HIGH",
    trainingNudge: "Train users to recognize suspicious attachments and avoid unknown USB devices.",
    source: "CyberAw3h Threat Intelligence",
    publishedAt: "2026-06-01"
  },
  {
    id: "mfa-fatigue-attacks",
    title: "MFA fatigue attacks are bypassing institutional two-factor controls",
    topic: "Multi-Factor Authentication",
    severity: "HIGH",
    trainingNudge: "Teach users never to approve MFA prompts they did not initiate themselves.",
    source: "CyberAw3h Threat Intelligence",
    publishedAt: "2026-05-30"
  },
  {
    id: "qr-code-phishing",
    title: "QR code phishing (quishing) is evading traditional email filters",
    topic: "Phishing Awareness",
    severity: "HIGH",
    trainingNudge: "Warn users to verify QR code destinations before scanning in unsolicited messages.",
    source: "CyberAw3h Threat Intelligence",
    publishedAt: "2026-05-22"
  },
  {
    id: "insider-threat-unintentional",
    title: "Unintentional insider threats account for over 60% of data exposure incidents",
    topic: "Insider Threats",
    severity: "MEDIUM",
    trainingNudge: "Reinforce the principle of least privilege and remind users to lock screens and log out.",
    source: "CyberAw3h Threat Intelligence",
    publishedAt: "2026-05-10"
  },
  {
    id: "social-engineering-pretexting",
    title: "Pretexting social engineering calls targeting IT and finance staff are rising",
    topic: "Social Engineering",
    severity: "HIGH",
    trainingNudge: "Train staff to verify caller identity through a second channel before sharing any information.",
    source: "CyberAw3h Threat Intelligence",
    publishedAt: "2026-06-03"
  },
  {
    id: "shadow-it-cloud",
    title: "Shadow IT cloud storage usage creates untracked data handling risks",
    topic: "Data Handling",
    severity: "MEDIUM",
    trainingNudge: "Communicate approved tools and explain the data risk of personal cloud services.",
    source: "CyberAw3h Threat Intelligence",
    publishedAt: "2026-05-18"
  },
  {
    id: "password-reuse-breach",
    title: "Credential stuffing attacks exploit password reuse from third-party breaches",
    topic: "Password Security",
    severity: "HIGH",
    trainingNudge: "Enforce unique passwords per service and train users to use a password manager.",
    source: "CyberAw3h Threat Intelligence",
    publishedAt: "2026-05-25"
  },
  {
    id: "public-wifi-interception",
    title: "Public Wi-Fi attacks increase as hybrid work exposes institutional data off-network",
    topic: "Network Security",
    severity: "MEDIUM",
    trainingNudge: "Train users to always use VPN on public networks and avoid sensitive tasks on untrusted Wi-Fi.",
    source: "CyberAw3h Threat Intelligence",
    publishedAt: "2026-05-14"
  },
  {
    id: "ai-generated-phishing",
    title: "AI-generated spear-phishing messages are increasingly indistinguishable from legitimate email",
    topic: "Phishing Awareness",
    severity: "HIGH",
    trainingNudge: "Focus on contextual red flags and verification habits rather than grammar checks alone.",
    source: "CyberAw3h Threat Intelligence",
    publishedAt: "2026-06-05"
  },
  {
    id: "removable-media-risk",
    title: "Removable media remains a malware delivery vector in high-security environments",
    topic: "Physical Security",
    severity: "MEDIUM",
    trainingNudge: "Remind users never to insert unknown USB devices and to report found devices to IT.",
    source: "CyberAw3h Threat Intelligence",
    publishedAt: "2026-05-08"
  },
  {
    id: "email-account-takeover",
    title: "Email account takeover is the entry point for 82% of business email compromise incidents",
    topic: "Email Security",
    severity: "HIGH",
    trainingNudge: "Train users to spot account recovery and password reset phishing lures.",
    source: "CyberAw3h Threat Intelligence",
    publishedAt: "2026-06-02"
  },
  {
    id: "third-party-app-permissions",
    title: "Overpermissioned third-party app integrations create persistent access risks",
    topic: "Access Management",
    severity: "MEDIUM",
    trainingNudge: "Audit connected app permissions regularly and revoke access for unused integrations.",
    source: "CyberAw3h Threat Intelligence",
    publishedAt: "2026-05-19"
  },
  {
    id: "deepfake-social-engineering",
    title: "Deepfake voice and video are being used to impersonate executives in fraud attempts",
    topic: "Social Engineering",
    severity: "HIGH",
    trainingNudge: "Establish verbal code words or callback procedures for high-value authorization requests.",
    source: "CyberAw3h Threat Intelligence",
    publishedAt: "2026-06-04"
  },
  {
    id: "unpatched-personal-devices",
    title: "Unpatched personal devices on hybrid work networks expose institutional systems",
    topic: "Device Security",
    severity: "MEDIUM",
    trainingNudge: "Communicate minimum device security requirements and enable auto-update guidance.",
    source: "CyberAw3h Threat Intelligence",
    publishedAt: "2026-05-12"
  },
  {
    id: "physical-tailgating",
    title: "Physical tailgating incidents at institutional entrances are under-reported",
    topic: "Physical Security",
    severity: "LOW",
    trainingNudge: "Train staff to politely challenge tailgaters and report unauthorized access attempts.",
    source: "CyberAw3h Threat Intelligence",
    publishedAt: "2026-05-06"
  },
  {
    id: "compliance-awareness-gap",
    title: "POPIA and GDPR compliance gaps persist due to low staff awareness of data subject rights",
    topic: "Compliance & Privacy",
    severity: "MEDIUM",
    trainingNudge: "Run targeted compliance training on data subject request handling and breach notification.",
    source: "CyberAw3h Threat Intelligence",
    publishedAt: "2026-05-17"
  },
  {
    id: "vishing-helpdesk",
    title: "Vishing attacks impersonating IT helpdesks are tricking users into credential disclosure",
    topic: "Social Engineering",
    severity: "HIGH",
    trainingNudge: "Train users that IT staff will never ask for passwords and to verify through official channels.",
    source: "CyberAw3h Threat Intelligence",
    publishedAt: "2026-06-06"
  }
];

const SEVERITY_ORDER: Record<ThreatFeedItem["severity"], number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };

export function getThreatFeed(topic?: string, preferredTopics: string[] = []): ThreatFeedItem[] {
  const sorted = [...CURATED_THREATS].sort((a, b) => {
    const aIsPreferred = preferredTopics.includes(a.topic) || a.topic === topic;
    const bIsPreferred = preferredTopics.includes(b.topic) || b.topic === topic;
    if (aIsPreferred && !bIsPreferred) return -1;
    if (!aIsPreferred && bIsPreferred) return 1;
    return SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
  });

  return sorted;
}

export async function getTenantThreatControls(tenantId: string) {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { id: true }
  });

  if (!tenant) return null;

  const stored = await prisma.tenantThreatSettings.findUnique({
    where: { tenantId }
  });

  return {
    enabled: stored?.enabled ?? true,
    preferredTopics: stored?.preferredTopics ?? []
  };
}

export async function saveTenantThreatControls(
  tenantId: string,
  controls: { enabled: boolean; preferredTopics: string[] }
) {
  return prisma.tenantThreatSettings.upsert({
    where: { tenantId },
    update: controls,
    create: { tenantId, ...controls }
  });
}
