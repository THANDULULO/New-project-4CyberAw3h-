// Mirror of backend/src/modules/learning/coreTopics.ts. The five topics the
// learner journey is organised around, plus the keyword table that maps any
// free-text topic ("SMS Phishing") onto one of them. Keep the two files in
// step when editing either.

export const CORE_TOPICS = [
  { key: "phishing", label: "Phishing Awareness" },
  { key: "passwords", label: "Password Security" },
  { key: "data", label: "Data Handling" },
  { key: "reporting", label: "Incident Reporting" },
  { key: "devices", label: "Device Security" }
] as const;

export type CoreTopicKey = (typeof CORE_TOPICS)[number]["key"];

export function getCoreTopic(key: string | null | undefined) {
  return CORE_TOPICS.find((topic) => topic.key === key) ?? null;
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

function canonicalBaselineTopics(topic: string): string[] {
  const normalized = topic.toLowerCase();
  const matches: string[] = [];
  for (const { canonical, keywords } of BASELINE_TOPIC_KEYWORDS) {
    if (keywords.some((keyword) => normalized.includes(keyword))) matches.push(canonical);
  }
  return matches;
}

// The core topic a topic string belongs to (a key, a baseline label, or free
// text), or null when it matches none. First match in CORE_TOPICS order wins.
export function resolveCoreTopicKey(topic: string | null | undefined): CoreTopicKey | null {
  if (!topic) return null;
  const trimmed = topic.trim();
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase();
  const direct = CORE_TOPICS.find((core) => core.key === lower || core.label.toLowerCase() === lower);
  if (direct) return direct.key;

  const labels = canonicalBaselineTopics(trimmed);
  return CORE_TOPICS.find((core) => labels.includes(core.label))?.key ?? null;
}

// Unique core topics across a list of topic strings, in CORE_TOPICS order.
export function resolveCoreTopicKeys(topics: Array<string | null | undefined>): CoreTopicKey[] {
  const found = new Set<CoreTopicKey>();
  for (const topic of topics) {
    const key = resolveCoreTopicKey(topic);
    if (key) found.add(key);
  }
  return CORE_TOPICS.map((core) => core.key).filter((key) => found.has(key));
}
