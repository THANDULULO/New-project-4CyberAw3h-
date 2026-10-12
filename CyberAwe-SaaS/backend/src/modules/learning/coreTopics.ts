// The five core awareness topics the whole learner journey is organised
// around: the baseline scores them, the quiz / game / simulation results map
// back onto them, and each one has a Learn folder to send a struggling
// learner to. This file is the single source of truth for them. The keyword
// table below is also what the game uses to rank zones by risk, so a topic
// like "SMS Phishing" resolves to the same place everywhere.
//
// frontend/src/lib/coreTopics.ts mirrors this file (labels, keys, keywords).
// Keep the two in step when editing either.

export const CORE_TOPICS = [
  {
    key: "phishing",
    label: "Phishing Awareness",
    description: "Learn to spot fake emails, text messages and phone calls, and what to do the moment one reaches you."
  },
  {
    key: "passwords",
    label: "Password Security",
    description: "Build strong passwords you can remember, switch on multi-factor sign-in, and stop your accounts being taken over."
  },
  {
    key: "data",
    label: "Data Handling",
    description: "How to store, share and delete personal and sensitive information safely, following your organisation's rules and the law."
  },
  {
    key: "reporting",
    label: "Incident Reporting",
    description: "How to recognise a security incident, who to tell, and why reporting it quickly limits the damage."
  },
  {
    key: "devices",
    label: "Device Security",
    description: "Keep your laptop, phone and connected devices updated, locked and safe, at work and at home."
  }
] as const;

export type CoreTopicKey = (typeof CORE_TOPICS)[number]["key"];
export type CoreTopic = (typeof CORE_TOPICS)[number];

export const CORE_TOPIC_KEYS: CoreTopicKey[] = CORE_TOPICS.map((topic) => topic.key);

export function getCoreTopic(key: string): CoreTopic | null {
  return CORE_TOPICS.find((topic) => topic.key === key) ?? null;
}

export function isCoreTopicKey(value: string): value is CoreTopicKey {
  return CORE_TOPICS.some((topic) => topic.key === value);
}

const BASELINE_TOPIC_KEYWORDS: Array<{ canonical: string; keywords: string[] }> = [
  {
    canonical: "Phishing Awareness",
    keywords: [
      "phish", "social engineering", "pretext", "vishing", "smishing", "business email compromise",
      "deception", "disinformation", "influence operations", "fraud", "scam", "synthesised voice",
      "synthesized voice", "helpdesk social", "open source intelligence", "osint", "executive social"
    ]
  },
  {
    canonical: "Password Security",
    keywords: [
      "password", "credential", "mfa", "multi-factor", "passkey", "login", "authentication",
      "access control", "account security", "access management", "oauth", "app permission",
      "privilege", "zero trust", "identity fraud"
    ]
  },
  {
    canonical: "Data Handling",
    keywords: [
      "data protection", "data breach", "data compliance", "data handling", "data security", "privacy",
      "popia", "gdpr", "encrypt", "cryptography", "backup", "recovery", "hr data", "healthcare data",
      "governance", "ip theft", "research security"
    ]
  },
  {
    canonical: "Incident Reporting",
    keywords: [
      "incident", "response", "forensic", "report", "ransomware", "malware", "crisis", "prioriti",
      "coordination", "containment", "advanced persistent threat", "insider", "malicious insider",
      "vulnerability response"
    ]
  },
  {
    canonical: "Device Security",
    keywords: [
      "device", "iot", "smart device", "mobile", "usb", "network", "endpoint", "patch", "vpn", "cloud",
      "remote work", "home network", "physical security", "conference and meeting", "supply chain",
      "infrastructure", "industrial control", "software development", "third party"
    ]
  }
];

// Which of the five baseline categories a free-text topic is about. A topic
// can belong to more than one (e.g. "Student Identity Fraud" is both
// fraud/phishing-adjacent and identity/access), and some advanced topics
// genuinely match none.
export function canonicalBaselineTopics(topic: string): string[] {
  const normalized = topic.toLowerCase();
  const matches: string[] = [];
  for (const { canonical, keywords } of BASELINE_TOPIC_KEYWORDS) {
    if (keywords.some((keyword) => normalized.includes(keyword))) matches.push(canonical);
  }
  return matches;
}

// Resolve any topic string (a core key, a baseline label, or free text like
// "SMS Phishing") to the single core topic it belongs to, or null when it
// matches none. When several match, the first in CORE_TOPICS order wins so the
// answer is stable.
export function resolveCoreTopicKey(topic: string | null | undefined): CoreTopicKey | null {
  if (!topic) return null;
  const trimmed = topic.trim();
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase();
  const direct = CORE_TOPICS.find((core) => core.key === lower || core.label.toLowerCase() === lower);
  if (direct) return direct.key;

  const labels = canonicalBaselineTopics(trimmed);
  const match = CORE_TOPICS.find((core) => labels.includes(core.label));
  return match ? match.key : null;
}

// Every core key a topic touches, for callers that should credit all of them.
export function resolveCoreTopicKeys(topic: string | null | undefined): CoreTopicKey[] {
  if (!topic) return [];
  const direct = resolveCoreTopicKey(topic);
  const labels = canonicalBaselineTopics(topic);
  const keys = new Set<CoreTopicKey>();
  for (const core of CORE_TOPICS) {
    if (labels.includes(core.label)) keys.add(core.key);
  }
  if (direct) keys.add(direct);
  return CORE_TOPICS.map((core) => core.key).filter((key) => keys.has(key));
}
