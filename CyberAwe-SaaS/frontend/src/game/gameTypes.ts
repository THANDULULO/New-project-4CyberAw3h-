import { type GameStage } from "../lib/api";

export type TileKind = "LOCK" | "MFA" | "SHIELD" | "KEY" | "WARN" | "EMAIL" | "MALWARE" | "DATA";
export type GameMode = "MATCH3" | "TRIAGE" | "SEQUENCE";

export type CyberWordPuzzle = {
  word: string;
  clues: [string, string, string, string];
  hint: string;
};

/* ── Cyber Word Puzzle banks ──────────────────────────────── */

const PHISHING_PUZZLES: CyberWordPuzzle[] = [
  { word: "HOOK",     clues: ["🎣", "🪝", "📧", "⚠️"], hint: "Phishing lure" },
  { word: "BAIT",     clues: ["🎣", "🧀", "✉️", "😈"], hint: "The trap" },
  { word: "SPAM",     clues: ["📧", "🗑️", "🚫", "📨"], hint: "Junk mail" },
  { word: "LURE",     clues: ["🎣", "✨", "🪝", "😈"], hint: "Attract victims" },
  { word: "FRAUD",    clues: ["😈", "💰", "🚫", "⚠️"], hint: "Deception" },
  { word: "SPOOF",    clues: ["🎭", "👤", "📧", "❓"], hint: "Fake identity" },
  { word: "CLONE",    clues: ["📧", "👥", "🎭", "🔗"], hint: "Email copy" },
  { word: "PHISH",    clues: ["🎣", "📧", "😈", "⚠️"], hint: "Email attack" },
  { word: "VISHING",  clues: ["📞", "🎣", "😈", "🔓"], hint: "Voice phishing" },
  { word: "SMISHING", clues: ["💬", "📱", "🎣", "😈"], hint: "SMS phishing" },
  { word: "SPOOFING", clues: ["🎭", "📧", "👤", "❓"], hint: "Impersonation" },
  { word: "PHISHING", clues: ["🎣", "📧", "⚠️", "😈"], hint: "Email fraud" },
];

const MALWARE_PUZZLES: CyberWordPuzzle[] = [
  { word: "WORM",       clues: ["🪱", "💻", "🔄", "📡"], hint: "Self-spreading" },
  { word: "VIRUS",      clues: ["🦠", "💻", "😈", "⚠️"], hint: "Infects files" },
  { word: "TROJAN",     clues: ["🐴", "🎁", "💻", "😈"], hint: "Hidden threat" },
  { word: "ADWARE",     clues: ["📢", "💻", "🤑", "⚠️"], hint: "Ad software" },
  { word: "BOTNET",     clues: ["🤖", "🌐", "🕸️", "💻"], hint: "Robot network" },
  { word: "ROOTKIT",    clues: ["🌱", "🔒", "💻", "👁️"], hint: "Deep access" },
  { word: "SPYWARE",    clues: ["👁️", "🕵️", "💻", "📊"], hint: "Watches you" },
  { word: "MALWARE",    clues: ["🦠", "💻", "😈", "🔓"], hint: "Bad software" },
  { word: "KEYLOGGER",  clues: ["⌨️", "👁️", "🔑", "📝"], hint: "Records keys" },
  { word: "RANSOMWARE", clues: ["💰", "🔒", "😱", "💻"], hint: "Pay to unlock" },
];

const CREDENTIAL_PUZZLES: CyberWordPuzzle[] = [
  { word: "MFA",       clues: ["📱", "🔐", "✋", "🔑"], hint: "Extra check" },
  { word: "KEY",       clues: ["🔑", "🗝️", "🔒", "🚪"], hint: "Access tool" },
  { word: "SALT",      clues: ["🧂", "🔒", "🎲", "🔑"], hint: "Random add-on" },
  { word: "HASH",      clues: ["#️⃣", "🔒", "🔑", "💾"], hint: "One-way lock" },
  { word: "TOKEN",     clues: ["🔑", "⏱️", "📱", "✅"], hint: "Temp code" },
  { word: "VAULT",     clues: ["🏦", "🔒", "🔐", "🔑"], hint: "Safe store" },
  { word: "PASSKEY",   clues: ["🔑", "📱", "✅", "🔐"], hint: "No password" },
  { word: "PASSWORD",  clues: ["🔑", "🔒", "🔐", "💪"], hint: "Secret key" },
  { word: "BIOMETRIC", clues: ["👆", "🔐", "👤", "📱"], hint: "Body ID" },
];

const DATA_PUZZLES: CyberWordPuzzle[] = [
  { word: "LEAK",    clues: ["💧", "🔓", "📊", "😱"], hint: "Data escape" },
  { word: "GDPR",    clues: ["🇪🇺", "📜", "🔐", "✅"], hint: "EU privacy law" },
  { word: "AUDIT",   clues: ["📋", "🔍", "✅", "📊"], hint: "Check records" },
  { word: "PURGE",   clues: ["🗑️", "💾", "🔒", "✅"], hint: "Delete safely" },
  { word: "BREACH",  clues: ["🔓", "💧", "😱", "⚠️"], hint: "Data leak" },
  { word: "BACKUP",  clues: ["💾", "🔄", "📁", "✅"], hint: "Data copy" },
  { word: "REDACT",  clues: ["⬛", "📄", "🔒", "✂️"], hint: "Hide text" },
  { word: "ENCRYPT", clues: ["🔐", "🔑", "📄", "✨"], hint: "Lock data" },
];

const GENERAL_PUZZLES: CyberWordPuzzle[] = [
  { word: "VPN",      clues: ["🌐", "🔒", "🛡️", "🔀"], hint: "Private tunnel" },
  { word: "PORT",     clues: ["🌐", "🚪", "🔌", "📡"], hint: "Network door" },
  { word: "SCAN",     clues: ["🔍", "💻", "📡", "🎯"], hint: "Find targets" },
  { word: "PATCH",    clues: ["🩹", "💻", "🔧", "✅"], hint: "Software fix" },
  { word: "PROXY",    clues: ["🎭", "🌐", "🔀", "🛡️"], hint: "Middle man" },
  { word: "ALERT",    clues: ["🚨", "⚠️", "🔔", "📣"], hint: "Warning signal" },
  { word: "THREAT",   clues: ["⚠️", "😈", "🔓", "🎯"], hint: "Security risk" },
  { word: "HACKER",   clues: ["💻", "😈", "🔓", "⚡"], hint: "Intruder" },
  { word: "EXPLOIT",  clues: ["🔓", "😈", "💻", "⚡"], hint: "Attack flaw" },
  { word: "SANDBOX",  clues: ["📦", "🔒", "💻", "🧪"], hint: "Safe testing" },
  { word: "PAYLOAD",  clues: ["💣", "📦", "💻", "😈"], hint: "Attack cargo" },
  { word: "DARKWEB",  clues: ["🌑", "🌐", "🔓", "🕵️"], hint: "Hidden net" },
  { word: "PENTEST",  clues: ["🔍", "🔓", "💻", "✅"], hint: "Ethical hack" },
  { word: "FIREWALL", clues: ["🔥", "🧱", "🛡️", "🌐"], hint: "Network wall" },
  { word: "INCIDENT", clues: ["🚨", "⚠️", "📋", "🔓"], hint: "Security event" },
  { word: "ZERODAY",  clues: ["0️⃣", "📅", "⚠️", "💥"], hint: "Unknown flaw" },
];

export function getCyberWordPuzzles(stage: GameStage): CyberWordPuzzle[] {
  const topic = stage.topic.toLowerCase();
  const diff = getDifficultyScale(stage.difficulty);

  let pool: CyberWordPuzzle[];
  if (topic.includes("phish") || topic.includes("email") || topic.includes("inbox") || topic.includes("social") || topic.includes("vish") || topic.includes("smish")) {
    pool = PHISHING_PUZZLES;
  } else if (topic.includes("malware") || topic.includes("ransomware") || topic.includes("virus") || topic.includes("trojan") || topic.includes("spyware")) {
    pool = MALWARE_PUZZLES;
  } else if (topic.includes("password") || topic.includes("credential") || topic.includes("mfa") || topic.includes("auth") || topic.includes("identity")) {
    pool = CREDENTIAL_PUZZLES;
  } else if (topic.includes("data") || topic.includes("privacy") || topic.includes("gdpr") || topic.includes("encrypt")) {
    pool = DATA_PUZZLES;
  } else {
    pool = GENERAL_PUZZLES;
  }

  const minLen = diff <= 1 ? 3 : diff <= 2 ? 4 : diff <= 3 ? 5 : diff <= 4 ? 6 : 7;
  const maxLen = diff <= 1 ? 5 : diff <= 2 ? 7 : diff <= 3 ? 9 : 15;

  const filtered = pool.filter((p) => p.word.length >= minLen && p.word.length <= maxLen);
  const source = filtered.length >= 4 ? filtered : pool;
  const count = Math.min(source.length, 4 + diff);

  return shuffleArray(source).slice(0, count);
}

function shuffleArray<T>(arr: T[]): T[] {
  return [...arr].sort(() => Math.random() - 0.5);
}
export type GameBehaviorArea =
  | "credential_hygiene"
  | "phishing_detection"
  | "malware_handling"
  | "data_protection"
  | "incident_reporting"
  | "access_control"
  | "social_engineering";
export type GameTelemetryEventType =
  | "TILE_MATCHED"
  | "RISK_TILE_CLICKED"
  | "LEVEL_RETRIED"
  | "SECURE_CHOICE_SELECTED"
  | "RISKY_CHOICE_SELECTED"
  | "SECURE_ACTION_SELECTED"
  | "RISKY_ACTION_SELECTED"
  | "WARNING_IGNORED"
  | "HINT_USED"
  | "BOOSTER_USED"
  | "OBJECTIVE_COMPLETED"
  | "OBJECTIVE_FAILED"
  | "MISTAKE_MADE"
  | "MISSION_ABANDONED";

export type GameTelemetryEvent = {
  type: GameTelemetryEventType;
  behavior?: GameBehaviorArea;
  topic?: string;
  severity?: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  timestampOffsetMs?: number;
  details?: Record<string, unknown>;
};

export type StageObjective = {
  tile: TileKind;
  count: number;
};

export type Match3Result = {
  outcome: "PASSED" | "FAILED";
  clientScore: number;
  movesUsed: number;
  timeTaken: number;
  boostersUsed?: string[];
  mistakes: Array<Record<string, unknown>>;
  telemetryEvents?: GameTelemetryEvent[];
};

export type MissionConfig = {
  mode: GameMode;
  targetCorrect: number;
  timeLimitSec: number;
  gridRows: number;
  gridCols: number;
};

export type TriageScenario = {
  id: string;
  subject: string;
  sender: string;
  recipient?: string;
  replyTo?: string;
  sentAt?: string;
  body?: string[];
  actionLabel?: string;
  actionUrl?: string;
  attachment?: string;
  signature?: string;
  footer?: string;
  clue: string;
  isThreat: boolean;
};

export type SequenceStep = {
  id: string;
  label: string;
  detail: string;
};

export function getMissionConfig(stage: GameStage, opts: { assistActive?: boolean } = {}): MissionConfig {
  const directives = getObjectiveRecords(stage);
  const difficultyScale = getDifficultyScale(stage.difficulty);
  const baseTimeLimitSec = numberFromDirective(directives, "timeLimitSec") ?? Math.max(45, 105 - difficultyScale * 8);
  const timeLimitSec = opts.assistActive ? Math.round(baseTimeLimitSec * 1.25) : baseTimeLimitSec;

  // The MISSION_CONFIG directive (seeded per-stage, e.g. { type: "MISSION_CONFIG",
  // mode: "TRIAGE", ... }) is the source of truth for which mission type a stage
  // runs. Previously this always returned "MATCH3" regardless of that directive,
  // silently making every TRIAGE/SEQUENCE stage render as the word-guessing game
  // instead - normalizeMode()/deriveMode() already existed to handle this, they
  // just weren't wired in here.
  const configuredMode = directives
    .map((directive) => normalizeMode(directive.mode))
    .find((mode): mode is GameMode => mode !== null);
  const mode = configuredMode ?? deriveMode(stage);

  return {
    mode,
    targetCorrect: numberFromDirective(directives, "targetCorrect") ?? 0,
    timeLimitSec,
    gridRows: numberFromDirective(directives, "rows") ?? Math.min(9, 6 + Math.floor(difficultyScale / 2)),
    gridCols: numberFromDirective(directives, "cols") ?? Math.min(9, 6 + Math.floor(difficultyScale / 2))
  };
}

export type EffectiveGameMode = "SEQUENCE" | "TRIAGE" | "WORD" | "COMPARE" | "MAZE" | "CALL" | "COMMAND" | "SORT";

// The single source of truth for which minigame a level actually renders —
// CyberGameEngine's dispatcher and every pre-level briefing screen must call
// THIS, not getMissionConfig(stage).mode directly, or the briefing can end
// up describing a different game than the one that actually loads.
//
// One mechanic per ZONE, not per level: every level inside a zone plays the
// same minigame, ramping in difficulty as you go deeper into that zone.
// Variety comes from zone to zone instead — the earlier level-parity
// rotation (odd/even levels alternating mechanics within one zone) read as
// disorganized ("level 1 is something else, level 3 is something else")
// rather than a real curriculum, which is exactly what it was.
export function getEffectiveGameMode(stage: GameStage, allStages?: GameStage[]): EffectiveGameMode {
  return getZoneMechanic(stage.world, allStages && allStages.length ? allStages : [stage]);
}

// Deliberate, not auto-voted: the seeded backend content only ever declares
// TRIAGE or SEQUENCE (it predates the Word-puzzle and Compare frontend
// overrides entirely), so a pure majority-vote of seeded MISSION_CONFIG
// modes can never produce WORD and only produces COMPARE as a side effect —
// checked against the real seed data before shipping this, and it actually
// gave the word puzzle zero zones (permanently unreachable) while pushing
// Squash the Threat, the most-polished mechanic, out of the very first zone
// a new user sees. This table is chosen deliberately instead, still
// grounded in what each zone's real content leans toward:
//  - Signal Basics: all-phishing red-flag content and the very first zone —
//    keeps the flagship, most-polished Squash mechanic as the opener.
//  - Threat Vectors: mixed phishing/social-engineering, evenly split
//    TRIAGE/SEQUENCE in the seed data — no strong pull either way, and rich
//    enough in real/fake scenario content to be the first Compare zone.
//  - Social Pressure: voice phishing, pretexting, authority pressure — a
//    branching phone/chat conversation (The Call) is the natural shape of
//    social-engineering content, not a card or a word puzzle.
//  - Identity Wars: incident-response and compliance process content.
//  - Department Elite: finance fraud, HR data breach, privilege
//    management — telling apart "fine as-is," "block outright," and
//    "needs specialist review" is a genuinely different judgment call
//    (Sort & Escalate) from anything else, and fits role-based, elite
//    decision-making content better than another slash-or-let-fall game.
//  - Ghost Protocol: network lateral movement, incident-response
//    prioritisation, backup/recovery — literally "navigate a compromised
//    network to a safe exit before it's too late," which a timed maze is
//    the natural shape of, not a stretch.
//  - Nexus Command: "elite defense command," AI-driven attacks, full
//    spectrum defense — Command Center (limited-charge resources matched
//    against incoming threat waves) is a strategic/planning mechanic that
//    fits a command-and-control zone better than another reflex game.
//  - Omega Sentinel: the final, "Cyber Mastery Certification" zone — a
//    vocabulary/term-mastery closer fits a capstone better than more
//    slashing or ordering.
// Every one of the 8 zones now has its own distinct mechanic — none
// share, which was the whole point: a zone repeating another zone's
// mechanic reads as the same game with different wording on the cards.
const ZONE_MECHANIC: Record<string, EffectiveGameMode> = {
  "Signal Basics": "TRIAGE",
  "Threat Vectors": "COMPARE",
  "Social Pressure": "CALL",
  "Identity Wars": "SEQUENCE",
  "Nexus Command": "COMMAND",
  "Department Elite": "SORT",
  "Ghost Protocol": "MAZE",
  "Omega Sentinel": "WORD"
};

function getZoneMechanic(world: string, allStages: GameStage[]): EffectiveGameMode {
  const assigned = ZONE_MECHANIC[world];
  if (assigned) return assigned;

  // A zone not in the table (added after this list was written) falls back
  // to deriving something reasonable from its own seeded content, so it's
  // never broken — just not curated yet.
  const zoneStages = allStages.filter((candidate) => candidate.world === world);
  if (zoneStages.length === 0) return "TRIAGE";

  const votes = { TRIAGE: 0, SEQUENCE: 0 };
  for (const candidate of zoneStages) {
    const mode = getMissionConfig(candidate).mode;
    if (mode === "SEQUENCE") votes.SEQUENCE += 1;
    else votes.TRIAGE += 1;
  }
  return votes.SEQUENCE > votes.TRIAGE ? "SEQUENCE" : "TRIAGE";
}

export function getStageObjectives(stage: GameStage): StageObjective[] {
  const parsed = getObjectiveRecords(stage)
    .map((objective) => {
      if (!("tile" in objective)) return null;
      const tile = normalizeTile(objective.tile);
      const count = typeof objective.count === "number" ? objective.count : 6;
      return { tile, count };
    })
    .filter((objective): objective is StageObjective => Boolean(objective));

  return parsed.length ? parsed : [{ tile: "LOCK", count: 8 }];
}

export function getTilePool(stage: GameStage): TileKind[] {
  const topic = stage.topic.toLowerCase();

  if (topic.includes("phishing")) return ["EMAIL", "WARN", "SHIELD", "LOCK", "KEY"];
  if (topic.includes("malware")) return ["MALWARE", "SHIELD", "KEY", "WARN", "LOCK"];
  if (topic.includes("data")) return ["DATA", "KEY", "SHIELD", "WARN", "LOCK"];
  return ["LOCK", "MFA", "SHIELD", "KEY", "WARN"];
}

export type StageConcept = {
  label: string;
  tip: string;
  example: string;
};

const STAGE_CONCEPTS: Array<{ keywords: string[]; concept: StageConcept }> = [
  {
    keywords: ["phish", "vish", "smish", "qr phishing", "business email compromise", "credential phishing", "student phishing", "finance phishing"],
    concept: {
      label: "Phishing",
      tip: "Attackers fake a trusted sender to rush you into clicking a link, opening an attachment, or handing over credentials.",
      example: "Check the actual sender domain, not just the display name, and slow down whenever a message creates urgency."
    }
  },
  {
    keywords: ["social engineering", "pretexting", "helpdesk social engineering", "tech support scam", "romance scam", "job scam", "ai-enabled social engineering", "ai-synthesised voice fraud", "executive social engineering", "executive compromise"],
    concept: {
      label: "Social Engineering",
      tip: "People, not just technology, get targeted — attackers impersonate a boss, IT helpdesk, or new contact to manipulate you into an action.",
      example: "Verify identity through a second, known channel before acting on any unusual request for money, access, or information."
    }
  },
  {
    keywords: ["password", "credential", "mfa", "two-factor", "identity protection", "account security", "passkey"],
    concept: {
      label: "Passwords & MFA",
      tip: "A strong, unique password stops most break-ins, and multi-factor authentication stops the rest even if a password leaks.",
      example: "Never reuse a password across accounts, and never approve an MFA prompt you didn't just trigger yourself."
    }
  },
  {
    keywords: ["malware", "ransomware", "virus", "trojan", "spyware", "vulnerability", "zero-day", "zero day"],
    concept: {
      label: "Malware",
      tip: "Malicious software usually arrives disguised as a normal file, link, or update, then spreads or locks down data once opened.",
      example: "Only install software from approved sources, and report unexpected pop-ups or slowdowns instead of clicking through them."
    }
  },
  {
    keywords: ["data", "privacy", "popia", "gdpr", "compliance", "hr data", "healthcare privacy", "healthcare data", "breach response", "data breach"],
    concept: {
      label: "Data Protection",
      tip: "Personal and sensitive data has to be handled, stored, and shared deliberately — not left in the first convenient place.",
      example: "Share sensitive files only through approved, encrypted channels, and only with people who genuinely need them."
    }
  },
  {
    keywords: ["device", "mobile security", "iot", "smart device", "smart home", "physical security", "home network", "home office", "remote work", "public wi-fi", "conference", "video conferencing", "tailgating"],
    concept: {
      label: "Device & Physical Security",
      tip: "Unlocked devices, public Wi-Fi, and unfamiliar people in secure spaces are all easy ways in that don't require any hacking at all.",
      example: "Lock your screen when you step away, and never let someone into a secure area just because they look like they belong."
    }
  },
  {
    keywords: ["access control", "zero trust", "privilege", "oauth", "cloud identity", "network security", "network lateral movement"],
    concept: {
      label: "Access Control",
      tip: "Access should be limited to exactly what a person needs for their role, checked continuously rather than granted once and forgotten.",
      example: "Question any request for broader access or app permissions than the task actually requires."
    }
  },
  {
    keywords: ["incident", "reporting", "crisis communication", "major incident", "recovery"],
    concept: {
      label: "Incident Response",
      tip: "Fast, calm reporting limits the damage of almost any security event — the biggest mistake is staying quiet to avoid embarrassment.",
      example: "If something looks wrong, report it immediately through the official channel instead of trying to fix or hide it yourself."
    }
  },
  {
    keywords: ["supply chain", "third party", "vendor"],
    concept: {
      label: "Third-Party Risk",
      tip: "Attackers often go through a trusted vendor or supplier rather than attacking an organization head-on.",
      example: "Treat a request from a partner or supplier account with the same scrutiny you'd give an unfamiliar sender."
    }
  },
  {
    keywords: ["insider", "governance", "board accountability"],
    concept: {
      label: "Insider Risk & Governance",
      tip: "Not every risk comes from outside — mistakes or misuse by someone with legitimate access can be just as damaging.",
      example: "Follow least-privilege access and speak up if you notice data being used or moved somewhere it shouldn't be."
    }
  },
  {
    keywords: ["ai-driven", "ai security", "ai-powered", "disinformation", "influence operations", "democratic process", "nation-state", "advanced persistent threat", "critical infrastructure", "industrial control", "open source intelligence"],
    concept: {
      label: "Emerging & Advanced Threats",
      tip: "Modern attackers use AI-generated content and patient, well-resourced campaigns, so obvious red flags may not always be present.",
      example: "Treat anything unusually convincing — a voice, video, or urgent request — as worth double-checking through another channel."
    }
  },
  {
    keywords: ["finance", "financial", "cryptocurrency", "tax scam", "online banking", "online shopping", "seasonal scam", "disaster scam"],
    concept: {
      label: "Financial Fraud",
      tip: "Financial lures use urgency and a small window of opportunity to stop you from checking whether a request is genuine.",
      example: "Confirm any payment, banking detail change, or financial request directly with the person through a known contact method first."
    }
  },
  {
    keywords: ["mastery", "elite cyber defender", "full spectrum", "sentinel final protocol", "cyber defence", "cyber defense"],
    concept: {
      label: "Applied Defense",
      tip: "This stage draws on everything so far — spotting the lure, verifying identity, and reporting fast are still the core moves.",
      example: "When in doubt, pause, verify through a separate trusted channel, and report rather than act."
    }
  }
];

const GENERAL_CONCEPT: StageConcept = {
  label: "Security Awareness",
  tip: "Most attacks rely on urgency, unfamiliarity, or authority to get you to skip a normal check.",
  example: "Slow down, verify anything unusual through a separate trusted channel, and report it if something feels off."
};

export function getStageConcept(stage: GameStage): StageConcept {
  const text = `${stage.topic} ${stage.world} ${stage.title}`.toLowerCase();
  const match = STAGE_CONCEPTS.find(({ keywords }) => keywords.some((keyword) => text.includes(keyword)));
  return match?.concept ?? GENERAL_CONCEPT;
}

export function inferGameBehaviorArea(topic: string): GameBehaviorArea {
  const normalized = topic.toLowerCase();

  if (normalized.includes("phish") || normalized.includes("email") || normalized.includes("inbox")) {
    return "phishing_detection";
  }
  if (normalized.includes("credential") || normalized.includes("password") || normalized.includes("mfa")) {
    return "credential_hygiene";
  }
  if (normalized.includes("malware") || normalized.includes("device")) return "malware_handling";
  if (normalized.includes("data") || normalized.includes("privacy")) return "data_protection";
  if (normalized.includes("incident") || normalized.includes("report")) return "incident_reporting";
  if (normalized.includes("access") || normalized.includes("zero trust")) return "access_control";
  if (normalized.includes("social") || normalized.includes("urgency")) return "social_engineering";

  return "credential_hygiene";
}

export function getTriageScenarios(stage: GameStage): TriageScenario[] {
  const configured = getConfiguredTriageScenarios(stage);
  if (configured.length >= 4) return configured.map(enrichTriageScenario);

  const stageBank = getFallbackTriageScenarios(stage);
  if (stageBank.length) return stageBank.map(enrichTriageScenario);

  const hard = getDifficultyScale(stage.difficulty) >= 4;
  const scenarios: TriageScenario[] = [
    {
      id: "finance-invoice",
      subject: "Invoice overdue: action required today",
      sender: "accounts-payable@micros0ft-billing.co",
      clue: "Spoofed domain and urgency pressure",
      isThreat: true
    },
    {
      id: "campus-update",
      subject: "Scheduled portal maintenance notice",
      sender: "ict-notices@institution.edu",
      clue: "Expected sender, no credential request",
      isThreat: false
    },
    {
      id: "mfa-reset",
      subject: "MFA reset required before 17:00",
      sender: "security-helpdesk@verify-now-login.com",
      clue: "External reset link for identity controls",
      isThreat: true
    },
    {
      id: "research-drive",
      subject: "Shared research folder access",
      sender: "prof.mokoena@institution.edu",
      clue: "Known sender using approved storage",
      isThreat: false
    },
    {
      id: "payroll-change",
      subject: "Confirm new payroll banking details",
      sender: "hr-payroll@institution-careers.net",
      clue: "Financial change request from lookalike domain",
      isThreat: true
    },
    {
      id: "policy-brief",
      subject: "Cyber policy refresh pack",
      sender: "compliance@institution.edu",
      clue: "Internal sender and no suspicious action",
      isThreat: false
    },
    {
      id: "qr-poster",
      subject: "Scan QR to avoid account suspension",
      sender: "student-services@campus-alerts.info",
      clue: "Threatening message plus unverified QR flow",
      isThreat: true
    },
    {
      id: "vendor-doc",
      subject: "Updated vendor proposal attached",
      sender: "procurement@institution.edu",
      clue: "Expected team, normal procurement context",
      isThreat: false
    }
  ];

  if (!hard) return scenarios.slice(0, 6).map(enrichTriageScenario);

  return [
    ...scenarios,
    {
      id: "oauth-consent",
      subject: "Grant app access to finish document review",
      sender: "collaboration@sharepoint-review.app",
      clue: "OAuth consent request from unapproved app",
      isThreat: true
    },
    {
      id: "conference",
      subject: "Cyber awareness session calendar invite",
      sender: "training@institution.edu",
      clue: "Normal event from training account",
      isThreat: false
    }
  ].map(enrichTriageScenario);
}

export function getSequenceSteps(stage: GameStage): SequenceStep[] {
  const configured = getConfiguredSequenceSteps(stage);
  if (configured.length >= 3) return configured;

  const stageSteps = getFallbackSequenceSteps(stage);
  if (stageSteps.length) return stageSteps;

  const topic = stage.topic.toLowerCase();

  if (topic.includes("incident")) {
    return [
      { id: "contain", label: "Contain", detail: "Disconnect affected access paths without destroying evidence." },
      { id: "preserve", label: "Preserve", detail: "Capture screenshots, headers, timestamps, and affected assets." },
      { id: "report", label: "Report", detail: "Escalate to the approved security contact immediately." },
      { id: "recover", label: "Recover", detail: "Reset credentials, patch gaps, and restore only trusted services." }
    ];
  }

  return [
    { id: "identify", label: "Identify", detail: "Spot the asset, account, or data flow that must be protected." },
    { id: "verify", label: "Verify", detail: "Confirm identity, source, and policy before taking action." },
    { id: "protect", label: "Protect", detail: "Apply MFA, least privilege, encryption, or segmentation." },
    { id: "monitor", label: "Monitor", detail: "Watch for alerts, unusual behavior, and follow-up evidence." }
  ];
}

// Every stage with seeded SEQUENCE_STEP content has one fixed chain — the
// same for every user who reaches it, which is exactly what let people just
// copy each other's answers. This pools the seeded step-chains from every
// OTHER stage that shares this stage's topic (there are usually several,
// scattered across different worlds/levels) and draws one at random each
// time the level loads, so two users on "the same level" get a different
// specific chain to solve. Falls back to this stage's own steps (today's
// behavior) when there's no sibling content to draw from yet.
// Squash the Threat generates its threats from tiny synthetic keyword pools
// (a handful of short words), while real, hand-written, realistic scenario
// content — subject lines, sender domains with genuine lookalike tricks —
// already exists and is unused because the arcade rebuild never called this.
// This pools that real content across every stage sharing the topic, same
// idea as getSequenceStepPool.
export function getTriageScenarioPool(stage: GameStage, allStages?: GameStage[]): TriageScenario[] {
  const own = getTriageScenarios(stage);
  if (!allStages || allStages.length === 0) return own;

  const topic = normalizeGameTopic(stage.topic);
  const seenIds = new Set(own.map((scenario) => scenario.id));
  const pool = [...own];

  for (const candidate of allStages) {
    if (candidate.id === stage.id) continue;
    if (normalizeGameTopic(candidate.topic) !== topic) continue;

    for (const scenario of getTriageScenarios(candidate)) {
      if (seenIds.has(scenario.id)) continue;
      seenIds.add(scenario.id);
      pool.push(scenario);
    }
  }

  return pool;
}

export function getSequenceStepPool(stage: GameStage, allStages?: GameStage[], seed?: string): SequenceStep[] {
  if (!allStages || allStages.length === 0) return getSequenceSteps(stage);

  const topic = normalizeGameTopic(stage.topic);
  const variants: SequenceStep[][] = [];

  for (const candidate of allStages) {
    if (normalizeGameTopic(candidate.topic) !== topic) continue;
    const configured = getConfiguredSequenceSteps(candidate);
    if (configured.length >= 3) variants.push(configured);
  }

  if (variants.length === 0) return getSequenceSteps(stage);
  if (variants.length === 1) return variants[0];

  if (seed) return seededPick(variants, `${seed}:${stage.id}:sequence-variant`);
  return variants[Math.floor(Math.random() * variants.length)];
}

// For Breach Maze: genuine wrong turns at a junction should be plausible
// security actions that just don't belong to THIS topic's correct chain —
// pulled from every other topic's seeded steps, never this stage's own.
export function getCrossTopicStepPool(stage: GameStage, allStages?: GameStage[]): SequenceStep[] {
  if (!allStages || allStages.length === 0) return [];

  const topic = normalizeGameTopic(stage.topic);
  const seen = new Set<string>();
  const pool: SequenceStep[] = [];

  for (const candidate of allStages) {
    if (normalizeGameTopic(candidate.topic) === topic) continue;
    for (const step of getSequenceSteps(candidate)) {
      if (seen.has(step.id)) continue;
      seen.add(step.id);
      pool.push(step);
    }
  }

  return pool;
}

function normalizeGameTopic(topic: string) {
  return topic.trim().toLowerCase();
}

/* ── Deterministic per-session content draw ───────────────────────
   Same idea as the baseline assessment's seeded picker (backend
   assessments.service.ts): `startGameSession` already returns a per-
   attempt seed (`${session.id}:${stage.id}`) that the frontend used to
   just discard. Keying a mission's content draw off that seed means two
   different people — or the same person on a different attempt — land on
   a different concrete slice of a level's content bank, instead of a plain
   Math.random() shuffle of a small pool mostly just reordering the same
   handful of items everyone always sees. Not cryptographic — doesn't need
   to be, it only has to be stable for one render and vary across seeds. */
function hashSeed(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash << 5) - hash + input.charCodeAt(i);
    hash |= 0;
  }
  return hash >>> 0;
}

function mulberry32(seed: number) {
  let state = seed;
  return function random() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle<T>(items: T[], seedKey: string): T[] {
  const random = mulberry32(hashSeed(seedKey));
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function seededBool(seedKey: string): boolean {
  return mulberry32(hashSeed(seedKey))() < 0.5;
}

export function seededPick<T>(items: T[], seedKey: string): T {
  const random = mulberry32(hashSeed(seedKey));
  return items[Math.floor(random() * items.length)];
}

/* ── Shared voice-mute setting ─────────────────────────────────────
   Lives here (not in CyberGameEngine.tsx, which is lazy-loaded) so the
   in-game menu on GameLandingPage — loaded eagerly — can read and toggle
   the same setting every mission's spoken tutorial lines already check,
   without pulling the whole game engine bundle in just for a mute switch. */
export const VOICE_MUTED_KEY = "cyberaw3h-game-voice-muted";

export function isVoiceMuted(): boolean {
  if (typeof window === "undefined") return true;
  return window.localStorage.getItem(VOICE_MUTED_KEY) === "true";
}

export function setVoiceMuted(muted: boolean): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(VOICE_MUTED_KEY, String(muted));
}

/* ── The Call — branching phone/chat social-engineering scripts ─────── */

export type CallResponseOption = {
  id: string;
  label: string;
  risky: boolean;
  explain: string;
};

export type CallTurn = {
  callerLine: string;
  options: CallResponseOption[];
};

export type CallScript = {
  id: string;
  callerRole: string;
  opening: CallTurn;
  escalation: CallTurn;
};

// Each script is a two-turn exchange: the opening pretext, and — only if
// you handle the opening safely — an escalation where the caller pushes
// harder. Picking a risky option at either turn ends that call as a
// compromise; getting through both turns safely clears it. Hand-authored
// rather than derived from seeded content, since no existing seed data is
// shaped as a conversation.
const CALL_SCRIPTS: CallScript[] = [
  {
    id: "helpdesk-reset",
    callerRole: "\"IT Helpdesk\"",
    opening: {
      callerLine: "Hi, this is IT — we're seeing failed logins on your account. I need your current password to verify it's really you before we lock it down.",
      options: [
        { id: "hd-verify", label: "Ask for a ticket number and call the official helpdesk line back", risky: false, explain: "Real IT never needs your password — and a callback through a number you looked up yourself defeats a spoofed caller ID." },
        { id: "hd-give", label: "Read out your password so they can check it", risky: true, explain: "No legitimate helpdesk ever needs your actual password to 'verify' you — this is the entire attack." },
        { id: "hd-partial", label: "Give just the first few characters as a compromise", risky: true, explain: "Partial credentials are still credentials — a real verifier never asks for any part of your password." }
      ]
    },
    escalation: {
      callerLine: "I don't have time for a callback, your account gets locked in two minutes if we don't fix this now.",
      options: [
        { id: "hd-hold", label: "Hold firm — hang up and report the call to security", risky: false, explain: "Manufactured urgency is the tell, not the emergency it claims to be — a real lockout can always be resolved after you verify independently." },
        { id: "hd-cave", label: "Give in and read the password to avoid the lockout", risky: true, explain: "The countdown is a pressure tactic, not a real deadline — caving here hands over the account." }
      ]
    }
  },
  {
    id: "exec-giftcards",
    callerRole: "\"The CFO\" (text message)",
    opening: {
      callerLine: "I'm in back-to-back meetings — I need you to buy 5 gift cards for a client thing and send me the codes. Keep this between us for now.",
      options: [
        { id: "gc-verify", label: "Call the CFO directly on a known number before doing anything", risky: false, explain: "Secrecy plus urgency plus an unusual payment method is the classic executive-impersonation combination — verify out of band, always." },
        { id: "gc-buy", label: "Buy the cards and send the codes to keep things moving", risky: true, explain: "Gift card codes are untraceable cash — no real executive pays vendors this way." },
        { id: "gc-ask-later", label: "Buy the cards now, ask questions when they're free later", risky: true, explain: "Once the codes are sent the money is already gone — asking afterward is too late." }
      ]
    },
    escalation: {
      callerLine: "I really need this done in the next 10 minutes, I'm about to walk into a meeting.",
      options: [
        { id: "gc-report", label: "Still don't send anything — report the message to security", risky: false, explain: "A genuine executive request survives a five-minute verification call; this one is designed not to." },
        { id: "gc-send", label: "Send the codes now since they sound stressed", risky: true, explain: "Pressure escalating when you hesitate is itself the confirmation this is a scam, not a reason to comply." }
      ]
    }
  },
  {
    id: "mfa-fatigue",
    callerRole: "\"Security\" (chat message)",
    opening: {
      callerLine: "You'll see a bunch of login approval prompts in the next minute — just approve the next one, we're testing the new SSO rollout.",
      options: [
        { id: "mfa-decline", label: "Decline every prompt you didn't personally trigger and report the spam", risky: false, explain: "A flood of unexpected MFA prompts is a known attack (MFA fatigue) — real SSO testing doesn't need you to approve someone else's login." },
        { id: "mfa-approve", label: "Approve the next prompt like they asked", risky: true, explain: "Approving hands the attacker a live session on your account — this is exactly what the flood of prompts is designed to make you do out of annoyance." }
      ]
    },
    escalation: {
      callerLine: "The rollout will fail and it'll be logged against your name if you don't approve one soon.",
      options: [
        { id: "mfa-hold", label: "Still decline, and escalate to your actual security team", risky: false, explain: "Blame-shifting to pressure you into approving is a manipulation tactic, not a real consequence." },
        { id: "mfa-cave", label: "Approve one prompt to avoid being blamed", risky: true, explain: "One approval is all an attacker needs — the blame threat is fabricated pressure, not a real policy." }
      ]
    }
  },
  {
    id: "vendor-invoice",
    callerRole: "\"Vendor accounts team\"",
    opening: {
      callerLine: "Quick heads up — our banking details changed. Can you update the payment record for the invoice due this week to the new account?",
      options: [
        { id: "vi-verify", label: "Confirm the change through the vendor's known contact, not this message", risky: false, explain: "Banking-detail changes are a top business-email-compromise pattern — always confirm through a channel the sender doesn't control." },
        { id: "vi-update", label: "Update the payment record as requested", risky: true, explain: "Updating from an unverified message routes a real payment straight to an attacker's account." }
      ]
    },
    escalation: {
      callerLine: "The invoice is due tomorrow, finance will be upset if the payment bounces.",
      options: [
        { id: "vi-hold", label: "Hold the payment until the change is verified, even if it's late", risky: false, explain: "A late payment is recoverable; a payment sent to the wrong account usually isn't." },
        { id: "vi-rush", label: "Update it now so the payment isn't late", risky: true, explain: "Being late is a minor, fixable problem — sending money to an attacker is not." }
      ]
    }
  },
  {
    id: "badge-tailgate",
    callerRole: "A stranger at the entrance",
    opening: {
      callerLine: "Hey, I'm starting on the new project today and my badge isn't active yet — mind holding the door?",
      options: [
        { id: "bg-verify", label: "Direct them to reception to get a visitor badge issued properly", risky: false, explain: "Tailgating into a secured space is a real, common physical-security attack — every entrant should be verified through the front desk, no exceptions." },
        { id: "bg-hold", label: "Hold the door — they seem friendly and in a hurry", risky: true, explain: "Friendliness and urgency are exactly the social pressure tailgating relies on to bypass badge access." }
      ]
    },
    escalation: {
      callerLine: "Reception's line is so long though, I'll be late for my first meeting.",
      options: [
        { id: "bg-firm", label: "Politely hold your ground — reception is the only way in", risky: false, explain: "A real new hire's manager can escort them or reception can expedite it — neither requires bypassing badge access." },
        { id: "bg-let-in", label: "Let them in this once to help them out", risky: true, explain: "\"Just this once\" is how tailgating works every time — the badge system exists specifically for this scenario." }
      ]
    }
  },
  {
    id: "deepfake-voicemail",
    callerRole: "\"Your manager\" (voice note)",
    opening: {
      callerLine: "Hey, it's me — sorry for the voice note, bad signal. I need you to approve that supplier payment today, I already spoke to finance about it.",
      options: [
        { id: "df-verify", label: "Message your manager directly through a known channel to confirm it's really them", risky: false, explain: "AI voice-cloning can convincingly fake a familiar voice in seconds — a short voice note proves nothing by itself, even if it sounds exactly right." },
        { id: "df-approve", label: "Approve the payment since it sounds just like them", risky: true, explain: "Sounding right is no longer proof of identity — cloned-voice scams are specifically designed to pass this test." }
      ]
    },
    escalation: {
      callerLine: "I'm about to lose signal again, just get it done and I'll explain properly later.",
      options: [
        { id: "df-hold", label: "Still hold off and verify through text or another known contact first", risky: false, explain: "A real manager can always confirm through a second channel — losing signal at the exact moment verification is needed is the tell, not bad luck." },
        { id: "df-cave", label: "Approve it now since they're clearly in a rush", risky: true, explain: "The excuse to avoid a callback is the manipulation — a genuine request survives a short delay to verify." }
      ]
    }
  },
  {
    id: "satisfaction-survey",
    callerRole: "\"IT satisfaction survey\" (phone)",
    opening: {
      callerLine: "Hi, we're running a quick two-minute IT satisfaction survey — to start, can you confirm the answer to your account recovery security question?",
      options: [
        { id: "ss-decline", label: "Decline to answer and note the call details to report to security", risky: false, explain: "A real satisfaction survey never needs your account-recovery answers — that question exists purely to harvest them." },
        { id: "ss-answer", label: "Answer it, it's just a short survey", risky: true, explain: "Security-question answers are exactly what resets your account access — there's no legitimate survey reason to ask for them." }
      ]
    },
    escalation: {
      callerLine: "It's completely anonymous, this won't be linked to your account at all.",
      options: [
        { id: "ss-hold", label: "Still decline — hang up and report the call", risky: false, explain: "\"Anonymous\" doesn't change what the answer unlocks once it's been said out loud to a stranger." },
        { id: "ss-cave", label: "Answer since it's anonymous anyway", risky: true, explain: "The anonymity claim is unverifiable and irrelevant — the information itself is what matters, not who claims to be collecting it." }
      ]
    }
  },
  {
    id: "courier-id-check",
    callerRole: "A courier at reception",
    opening: {
      callerLine: "Got a parcel for your department, just need you to confirm the recipient's employee ID number so I can log the drop-off.",
      options: [
        { id: "cr-verify", label: "Have reception sign for it through the normal process instead", risky: false, explain: "Legitimate couriers log deliveries against a name or signature, never an internal employee ID number — that detail has no delivery purpose at all." },
        { id: "cr-give", label: "Give the employee ID number so the parcel isn't held up", risky: true, explain: "An internal ID number handed to a stranger at the door is exactly the kind of detail used later to impersonate staff convincingly." }
      ]
    },
    escalation: {
      callerLine: "I've got a full round after this, can you just quickly check it for me?",
      options: [
        { id: "cr-hold", label: "Still redirect them to reception's normal sign-in process", risky: false, explain: "Being in a hurry doesn't change what information a delivery actually requires — redirect to the standard process regardless." },
        { id: "cr-rush", label: "Check it quickly to help them move on", risky: true, explain: "Rushing to be helpful is exactly the opening this kind of pretext is built to create." }
      ]
    }
  },
  {
    id: "recruiter-onboarding",
    callerRole: "\"A recruiter\" (phone)",
    opening: {
      callerLine: "Congratulations, you've been selected for a great remote role — to start onboarding today, I just need your ID number and bank details for the contract.",
      options: [
        { id: "rc-verify", label: "Ask for the offer in writing on a verifiable company domain before sharing anything", risky: false, explain: "A real employer sends a written offer and collects banking details only after a signed contract, through an official HR process — never upfront by phone." },
        { id: "rc-give", label: "Give the details so the great opportunity isn't missed", risky: true, explain: "ID numbers and banking details handed over before any real contract exists is a classic job-scam pattern, not fast-tracked onboarding." }
      ]
    },
    escalation: {
      callerLine: "These roles fill up fast, I really can't hold your spot without that information today.",
      options: [
        { id: "rc-hold", label: "Let the spot go rather than share sensitive details unverified", risky: false, explain: "Artificial scarcity pushing you to skip verification is the scam's pressure tactic, not a real hiring deadline." },
        { id: "rc-cave", label: "Share the details now so you don't lose the opportunity", risky: true, explain: "A genuine opportunity doesn't evaporate over the time it takes to verify who's actually asking." }
      ]
    }
  },
  {
    id: "fake-tech-support",
    callerRole: "\"Microsoft support\" (cold call)",
    opening: {
      callerLine: "We've detected a serious virus on your computer from our monitoring systems. I can fix it now if you let me remote into your machine.",
      options: [
        { id: "ts-verify", label: "Hang up — Microsoft doesn't make unsolicited calls about your device", risky: false, explain: "No legitimate vendor proactively cold-calls about a virus it 'detected' on your specific machine — this is a long-running scam format, not a real monitoring alert." },
        { id: "ts-allow", label: "Let them remote in since they sound official and want to help", risky: true, explain: "Granting remote access to an unsolicited caller hands over full control of your device — this is the entire goal of the call." }
      ]
    },
    escalation: {
      callerLine: "If you don't act now, the virus could spread and destroy all your files within the hour.",
      options: [
        { id: "ts-hold", label: "Still hang up and report the call instead of acting under pressure", risky: false, explain: "A fabricated countdown is there to stop you thinking clearly — a real infection doesn't get diagnosed over an inbound cold call." },
        { id: "ts-cave", label: "Allow remote access to stop the damage immediately", risky: true, explain: "The urgency is manufactured specifically to make this exact choice feel necessary — it isn't." }
      ]
    }
  }
];

// Ten scripts now (was five) — CallMission draws a subset per playthrough
// rather than every script every time, so two different people genuinely
// see a different handful of pretexts, not just the same five reordered.
// All of them are general enough to fit Social Pressure's real content
// (pretexting, urgency, authority pressure) regardless of the specific
// stage — no topic filtering needed the way Triage/Sequence pools need it.
export function getCallScripts(): CallScript[] {
  return CALL_SCRIPTS;
}

/* ── Command Center — resource/wave defense ──────────────────────── */

export type DefenseResourceType = "PATCH" | "ISOLATE" | "TRAIN" | "RESTORE";

export type DefenseResource = {
  type: DefenseResourceType;
  label: string;
  icon: string;
};

// A strategic mechanic, not a reflex one: limited charges per resource
// force real trade-offs instead of just picking the obviously-right answer
// every time. Charge counts are derived per mission from the actual waves
// drawn (see buildDefenseCharges in CyberGameEngine.tsx), so perfect play
// is always winnable — the tension comes from a wrong pick wasting a
// charge you may need later, not from an unfair shortage.
export const DEFENSE_RESOURCES: DefenseResource[] = [
  { type: "PATCH", label: "Deploy Patch", icon: "🛡️" },
  { type: "ISOLATE", label: "Isolate & Firewall", icon: "🧱" },
  { type: "TRAIN", label: "Train the Team", icon: "🎓" },
  { type: "RESTORE", label: "Restore from Backup", icon: "💾" }
];

export type DefenseThreat = {
  id: string;
  headline: string;
  detail: string;
  correctResource: DefenseResourceType;
};

const DEFENSE_THREATS: DefenseThreat[] = [
  { id: "unpatched-cve", headline: "Unpatched CVE actively exploited on the edge router", detail: "A known vulnerability with a public exploit is being scanned for across your network.", correctResource: "PATCH" },
  { id: "zero-day-alert", headline: "Vendor discloses a zero-day in your VPN appliance", detail: "No exploit seen in the wild yet, but the vendor has issued an emergency fix.", correctResource: "PATCH" },
  { id: "supply-chain-cve", headline: "A widely-used library your app depends on ships a critical fix", detail: "No exploitation seen yet, but the flaw is now public knowledge.", correctResource: "PATCH" },
  { id: "lateral-movement", headline: "Unusual internal traffic between finance and dev servers", detail: "An account is moving between systems it's never touched before.", correctResource: "ISOLATE" },
  { id: "c2-beacon", headline: "A workstation is beaconing to a known command-and-control domain", detail: "Regular outbound connections at fixed intervals to an unfamiliar external host.", correctResource: "ISOLATE" },
  { id: "compromised-vendor", headline: "A third-party vendor with network access reports they were breached", detail: "Their credentials into your systems may already be in an attacker's hands.", correctResource: "ISOLATE" },
  { id: "insider-tip", headline: "A departing employee downloaded the full client database Friday night", detail: "Access was technically authorized, but the timing and volume are unusual.", correctResource: "TRAIN" },
  { id: "phishing-cluster", headline: "Twelve staff reported the same suspicious invoice email this morning", detail: "None clicked, but the pattern suggests a targeted campaign, not spam.", correctResource: "TRAIN" },
  { id: "pretext-call", headline: "Helpdesk logs show three password resets approved without verification today", detail: "Staff are approving requests faster than policy allows.", correctResource: "TRAIN" },
  { id: "ransomware-hit", headline: "File shares in the design department are encrypting on their own", detail: "A ransom note has appeared on three machines in the last ten minutes.", correctResource: "RESTORE" },
  { id: "accidental-delete", headline: "A bulk maintenance script wiped last quarter's project archive", detail: "No attacker involved — a scheduled script ran with the wrong flag.", correctResource: "RESTORE" },
  { id: "corrupted-backup", headline: "This week's automated backup completed, but the restore test failed", detail: "The backup job reported success — the data itself may not be recoverable.", correctResource: "RESTORE" },
  { id: "ai-voice-clone-alert", headline: "An AI-cloned voicemail impersonating your CFO is circulating internally", detail: "Several staff report receiving the same convincing voice note asking for payment approvals.", correctResource: "TRAIN" },
  { id: "ai-phishing-wave", headline: "AI-personalised phishing emails are targeting named executives by role and project", detail: "Each message references real, specific details scraped from public sources — no obvious red flags.", correctResource: "TRAIN" },
  { id: "unpatched-iot-camera", headline: "A building security camera is running firmware with a known public exploit", detail: "The vendor shipped a fix two months ago; this unit was never updated.", correctResource: "PATCH" },
  { id: "leaked-api-key", headline: "A developer accidentally committed a live API key to a public code repository", detail: "The key has broad access and has been publicly visible for several hours.", correctResource: "ISOLATE" },
  { id: "shadow-ai-tool", headline: "Staff are pasting confidential project data into an unapproved public AI chatbot", detail: "No breach yet, but sensitive content is leaving approved systems daily.", correctResource: "ISOLATE" },
  { id: "backup-readiness-gap", headline: "Threat intelligence flags your sector as a current ransomware target", detail: "No active incident yet, but your last full restore test was over six months ago.", correctResource: "RESTORE" }
];

export function getDefenseThreats(): DefenseThreat[] {
  return DEFENSE_THREATS;
}

/* ── Sort & Escalate — role-based request triage ─────────────────── */

export type SortAction = "APPROVE" | "DENY" | "ESCALATE";

export type SortRequest = {
  id: string;
  headline: string;
  correctAction: SortAction;
  rationale: string;
};

// Three fixed actions, not a variable option set — the point is telling
// apart "fine as-is," "block outright," and "needs a specialist, not a
// snap yes/no," which is a genuinely different judgment call from every
// other mode. Hand-authored, matching Department Elite's real content
// (finance fraud, HR data handling, privilege management, executive and
// student-facing requests).
const SORT_REQUESTS: SortRequest[] = [
  { id: "vendor-new-account", headline: "New vendor payment request arrives by email only — banking details changed from last invoice", correctAction: "ESCALATE", rationale: "A banking-detail change needs fraud-team verification before any action — not a simple approve or deny." },
  { id: "routine-expense", headline: "Routine expense report, receipts attached, matches the employee's usual travel pattern", correctAction: "APPROVE", rationale: "Nothing unusual here — standard, verifiable, low-risk." },
  { id: "ex-employee-badge", headline: "A former employee's badge is used to enter the building three days after their last day", correctAction: "DENY", rationale: "Access must be revoked on termination — this is a clear policy violation to block immediately." },
  { id: "salary-no-approver", headline: "A salary change request shows in the system with no approving manager listed", correctAction: "ESCALATE", rationale: "Missing authorization on a sensitive HR change needs a specialist to trace who actually approved it." },
  { id: "stolen-laptop", headline: "Employee requests a standard laptop replacement — the old one was stolen, police case number attached", correctAction: "APPROVE", rationale: "Documented, verifiable loss with a police report — a normal, low-risk replacement." },
  { id: "exec-home-address", headline: "An executive's assistant asks for the CEO's home address to be emailed over, citing a delivery", correctAction: "DENY", rationale: "Sending executive personal data over email for an unverified reason is a data-protection risk — decline and redirect to the approved channel." },
  { id: "student-friend-reset", headline: "A student requests a password reset for a friend's account, saying they're 'helping them out'", correctAction: "DENY", rationale: "Account access is never transferable through a third party, however well-intentioned." },
  { id: "junior-prod-access", headline: "A junior developer requests production database access for one specific task", correctAction: "ESCALATE", rationale: "Elevated access should go through a specialist review to scope exactly what's needed and for how long, not a blanket yes." },
  { id: "budgeted-renewal", headline: "Two departments both request the same software renewal — the budget was already approved last quarter", correctAction: "APPROVE", rationale: "Already budgeted and routine — no red flags." },
  { id: "bypass-approval", headline: "A manager asks to bypass the normal approval chain 'just this once' for an urgent vendor payment", correctAction: "DENY", rationale: "Bypassing approval controls is exactly the pattern fraud relies on — urgency is never a valid reason to skip them." },
  { id: "auditor-access", headline: "An external auditor requests read access to last year's financial records for the annual review", correctAction: "ESCALATE", rationale: "Even a legitimate-sounding external request needs identity and scope verification through the audit engagement lead first." },
  { id: "normal-license", headline: "Employee's device shows normal login patterns and requests a routine software license renewal", correctAction: "APPROVE", rationale: "Consistent behavior, routine request, no anomalies." },
  { id: "cfo-wire-personal-email", headline: "An urgent wire transfer request arrives from the CFO's personal email, bypassing the usual finance workflow", correctAction: "ESCALATE", rationale: "An unusual channel plus urgency on a wire transfer is a known fraud pattern — the fraud/finance team needs to verify it independently before anything moves." },
  { id: "journalist-student-list", headline: "A self-described journalist emails asking for a list of students affected by a recent incident", correctAction: "DENY", rationale: "Disclosing affected individuals' details directly to an unverified outside requester is a data-protection violation — redirect to the official communications channel instead." },
  { id: "lms-completion-sync", headline: "Routine request to mark a training module complete, matching the learner's normal activity log", correctAction: "APPROVE", rationale: "Matches expected behavior with nothing unusual — a standard, low-risk record update." },
  { id: "shared-admin-login", headline: "A new hire asks to use a shared departmental admin login instead of getting their own account set up", correctAction: "DENY", rationale: "Shared credentials break accountability for every action taken under that login — a clear policy violation to block, not a convenience to allow." },
  { id: "contractor-badge-renewal", headline: "A contractor's badge-access renewal request arrives with documents and manager sign-off matching the original contract", correctAction: "APPROVE", rationale: "Documented, verifiable, and consistent with the existing agreement — a normal renewal." },
  { id: "unusual-bulk-export", headline: "The entire alumni donor database is exported from an account at 2am, well outside its normal usage pattern", correctAction: "ESCALATE", rationale: "The timing and volume don't match normal use — this needs the security team to confirm whether it's legitimate before concluding either way." }
];

export function getSortRequests(): SortRequest[] {
  return SORT_REQUESTS;
}

function getConfiguredTriageScenarios(stage: GameStage): TriageScenario[] {
  return getObjectiveRecords(stage)
    .map((objective) => {
      if (String(objective.type ?? "").toUpperCase() !== "TRIAGE_SCENARIO") return null;

      const id = stringFromDirective(objective, "id");
      const subject = stringFromDirective(objective, "subject");
      const sender = stringFromDirective(objective, "sender");
      const clue = stringFromDirective(objective, "clue");
      const recipient = stringFromDirective(objective, "recipient");
      const replyTo = stringFromDirective(objective, "replyTo");
      const sentAt = stringFromDirective(objective, "sentAt");
      const actionLabel = stringFromDirective(objective, "actionLabel");
      const actionUrl = stringFromDirective(objective, "actionUrl");
      const attachment = stringFromDirective(objective, "attachment");
      const signature = stringFromDirective(objective, "signature");
      const footer = stringFromDirective(objective, "footer");
      const body = Array.isArray(objective.body)
        ? objective.body.filter((line): line is string => typeof line === "string" && line.trim().length > 0)
        : undefined;
      const isThreat = objective.isThreat;

      if (!id || !subject || !sender || !clue || typeof isThreat !== "boolean") return null;

      const scenario: TriageScenario = {
        id,
        subject,
        sender,
        recipient,
        replyTo,
        sentAt,
        body,
        actionLabel,
        actionUrl,
        attachment,
        signature,
        footer,
        clue,
        isThreat
      };

      return scenario;
    })
    .filter((scenario): scenario is TriageScenario => Boolean(scenario));
}

function enrichTriageScenario(scenario: TriageScenario): TriageScenario {
  const generated = buildDefaultTriageEmail(scenario);

  return {
    ...generated,
    ...scenario,
    body: scenario.body?.length ? scenario.body : generated.body,
    recipient: stringOrFallback(scenario.recipient, generated.recipient),
    replyTo: stringOrFallback(scenario.replyTo, generated.replyTo),
    sentAt: stringOrFallback(scenario.sentAt, generated.sentAt),
    actionLabel: stringOrFallback(scenario.actionLabel, generated.actionLabel),
    actionUrl: stringOrFallback(scenario.actionUrl, generated.actionUrl),
    attachment: stringOrFallback(scenario.attachment, generated.attachment),
    signature: stringOrFallback(scenario.signature, generated.signature),
    footer: stringOrFallback(scenario.footer, generated.footer)
  };
}

function stringOrFallback(value: string | undefined, fallback: string | undefined) {
  return value && value.trim().length > 0 ? value : fallback;
}

function buildDefaultTriageEmail(scenario: TriageScenario): Partial<TriageScenario> {
  const subject = scenario.subject.toLowerCase();
  const senderDomain = scenario.sender.split("@")[1] ?? "institution.edu";
  const official = !scenario.isThreat;
  const recipient = chooseRecipient(subject, official);
  const replyTo = chooseReplyTo(scenario.sender, senderDomain, official);
  const sentAt = chooseSentAt(subject, official);

  if (subject.includes("invoice") || subject.includes("supplier") || subject.includes("vendor")) {
    return {
      recipient,
      replyTo,
      sentAt,
      body: scenario.isThreat
        ? [
            "Hi Accounts,",
            "We still have this invoice showing as unpaid on our side.",
            "Can someone check the attached copy and confirm whether the payment date has changed?"
          ]
        : [
            "Hi team,",
            "I added the updated supplier comparison to the procurement folder.",
            "Please add comments before the 14:00 review meeting if anything is missing."
          ],
      actionLabel: scenario.isThreat ? "View invoice copy" : "Open supplier notes",
      actionUrl: scenario.isThreat ? `https://${senderDomain}/invoice/ZA-1048` : "https://procurement.institution.edu/reviews/q3-suppliers",
      attachment: scenario.isThreat ? "Invoice_1048.xlsm" : "Supplier_Comparison.pdf",
      signature: scenario.isThreat ? "N. Maseko" : "Procurement Team",
      footer: official ? "Procurement shared mailbox" : undefined
    };
  }

  if (subject.includes("mfa") || subject.includes("password") || subject.includes("device") || subject.includes("code")) {
    return {
      recipient,
      replyTo,
      sentAt,
      body: scenario.isThreat
        ? [
            "Hi,",
            "A sign-in check is still waiting on your account.",
            "Please confirm the request below before the ticket is closed."
          ]
        : [
            "Hi,",
            "Your helpdesk ticket was updated this morning.",
            "The MFA reset request is marked complete. Reply to the ticket if the new prompt does not appear on your phone."
          ],
      actionLabel: scenario.isThreat ? "Continue sign-in check" : "Open ticket",
      actionUrl: scenario.isThreat ? `https://${senderDomain}/ticket/continue` : "https://helpdesk.institution.edu/tickets/MFA-2481",
      signature: scenario.isThreat ? "Service Desk" : "ICT Helpdesk",
      footer: official ? "Ticket MFA-2481" : undefined
    };
  }

  if (subject.includes("result") || subject.includes("marks") || subject.includes("lecture") || subject.includes("assignment")) {
    return {
      recipient,
      replyTo,
      sentAt,
      body: scenario.isThreat
        ? [
            "Dear Student,",
            "A document has been released against your student number.",
            "Use the link below to view it before the release window closes."
          ]
        : [
            "Dear Student,",
            "The venue list for this week's tutorial groups has been updated.",
            "Please check your group before the next session."
          ],
      actionLabel: scenario.isThreat ? "View document" : "Open tutorial list",
      actionUrl: scenario.isThreat ? `https://${senderDomain}/student/document` : "https://student.institution.edu/modules/tutorial-groups",
      signature: scenario.isThreat ? "Student Records" : "Faculty Office",
      footer: official ? "Faculty administration" : undefined
    };
  }

  if (subject.includes("bursary") || subject.includes("refund") || subject.includes("bank") || subject.includes("payroll")) {
    return {
      recipient,
      replyTo,
      sentAt,
      body: scenario.isThreat
        ? [
            "Good day,",
            "We could not match the banking details for the next payment run.",
            "Please send the updated confirmation today so the file can be processed."
          ]
        : [
            "Good day,",
            "Your financial-aid appointment has been confirmed.",
            "Please bring your student card and the documents listed on your appointment note."
          ],
      actionLabel: scenario.isThreat ? "Upload confirmation" : "View appointment",
      actionUrl: scenario.isThreat ? `https://${senderDomain}/payment-run` : "https://finance.institution.edu/appointments",
      attachment: scenario.isThreat ? "Banking_Update_Form.docm" : "Appointment_Notice.pdf",
      signature: scenario.isThreat ? "Payments Office" : "Financial Aid",
      footer: official ? "Financial Aid Office" : undefined
    };
  }

  if (subject.includes("qr") || subject.includes("scan") || subject.includes("parking") || subject.includes("wi-fi")) {
    return {
      recipient,
      replyTo,
      sentAt,
      body: scenario.isThreat
        ? [
            "Hello,",
            "The parking and Wi-Fi access list is being refreshed today.",
            "Scan the code below if your phone does not show the new pass."
          ]
        : [
            "Hello,",
            "Your check-in code for the library event is ready.",
            "Show the code at the registration desk when you arrive."
          ],
      actionLabel: scenario.isThreat ? "Open mobile pass" : "View event code",
      actionUrl: scenario.isThreat ? `https://${senderDomain}/qr/pass` : "https://library.institution.edu/events/check-in",
      attachment: scenario.isThreat ? "parking-pass-qr.png" : "Library_Checkin.ics",
      signature: scenario.isThreat ? "Campus Access Support" : "Campus Services",
      footer: official ? "Campus Services Desk" : undefined
    };
  }

  if (subject.includes("gift") || subject.includes("confidential") || subject.includes("approve") || subject.includes("whatsapp")) {
    return {
      recipient,
      replyTo,
      sentAt,
      body: scenario.isThreat
        ? [
            "I am between meetings and need this handled before 12:30.",
            "Please use the link below and send me confirmation once it is done.",
            "Keep this off the normal queue for now."
          ]
        : [
            "Hello,",
            "The meeting pack has been added to the shared workspace.",
            "Please review the agenda before the session starts."
          ],
      actionLabel: scenario.isThreat ? "Open request" : "Open meeting pack",
      actionUrl: scenario.isThreat ? `https://${senderDomain}/office/request` : "https://workspace.institution.edu/meetings/pack",
      signature: scenario.isThreat ? "Sent from my phone" : "Office Administration",
      footer: official ? "Meeting workspace notification" : undefined
    };
  }

  return {
    recipient,
    replyTo,
    sentAt,
    body: scenario.isThreat
      ? [
          "Hi,",
          "There is an item waiting for your account.",
          "Please open the link below and complete the pending step."
        ]
      : [
          "Hi,",
          "The requested update has been posted.",
          "You can review it when you are back at your desk."
        ],
    actionLabel: scenario.isThreat ? "Open item" : "View update",
    actionUrl: scenario.isThreat ? `https://${senderDomain}/message` : "https://intranet.institution.edu/updates",
    signature: scenario.isThreat ? "Support Team" : "Operations",
    footer: official ? "Internal notice" : undefined
  };
}

function chooseRecipient(subject: string, official: boolean) {
  if (subject.includes("invoice") || subject.includes("supplier") || subject.includes("vendor")) {
    return official ? "procurement-review@institution.edu" : "accounts@institution.edu";
  }

  if (subject.includes("bursary") || subject.includes("refund") || subject.includes("bank") || subject.includes("payroll")) {
    return official ? "student.user@institution.edu" : "payments-batch@institution.edu";
  }

  if (subject.includes("gift") || subject.includes("confidential") || subject.includes("approve") || subject.includes("whatsapp")) {
    return official ? "department-team@institution.edu" : "student.user@institution.edu";
  }

  return official ? "student.user@institution.edu" : "undisclosed-recipients@institution.edu";
}

function chooseReplyTo(sender: string, senderDomain: string, official: boolean) {
  if (official) return sender;

  const mailbox = sender.split("@")[0]?.split(/[._-]/)[0] || "support";
  return `${mailbox}.desk@${senderDomain}`;
}

function chooseSentAt(subject: string, official: boolean) {
  if (subject.includes("invoice") || subject.includes("supplier") || subject.includes("vendor")) {
    return official ? "Today, 10:42" : "Today, 07:56";
  }

  if (subject.includes("mfa") || subject.includes("password") || subject.includes("device") || subject.includes("code")) {
    return official ? "Today, 09:14" : "Today, 06:38";
  }

  if (subject.includes("bursary") || subject.includes("refund") || subject.includes("bank") || subject.includes("payroll")) {
    return official ? "Yesterday, 15:20" : "Today, 08:11";
  }

  return official ? "Today, 11:18" : "Today, 08:47";
}

function getConfiguredSequenceSteps(stage: GameStage): SequenceStep[] {
  return getObjectiveRecords(stage)
    .map((objective) => {
      if (String(objective.type ?? "").toUpperCase() !== "SEQUENCE_STEP") return null;

      const id = stringFromDirective(objective, "id");
      const label = stringFromDirective(objective, "label");
      const detail = stringFromDirective(objective, "detail");
      const position = typeof objective.position === "number" ? objective.position : 0;

      if (!id || !label || !detail) return null;

      return { id, label, detail, position };
    })
    .filter((step): step is SequenceStep & { position: number } => Boolean(step))
    .sort((left, right) => left.position - right.position)
    .map(({ id, label, detail }) => ({ id, label, detail }));
}

function getFallbackTriageScenarios(stage: GameStage): TriageScenario[] {
  const text = `${stage.id} ${stage.title} ${stage.topic}`.toLowerCase();

  if (text.includes("adaptive practice 1")) {
    return [
      { id: "adaptive1-library-hours", subject: "Library hours update for exam week", sender: "library@institution.edu", clue: "Normal notice from an internal department", isThreat: false },
      { id: "adaptive1-password-expiry", subject: "Password expires in 30 minutes", sender: "it-support@institution-login.help", clue: "External domain pressuring a password action", isThreat: true },
      { id: "adaptive1-training-reminder", subject: "CyberAw3h training reminder", sender: "training@institution.edu", clue: "Expected training sender with no credential request", isThreat: false },
      { id: "adaptive1-prize-claim", subject: "You won campus data bundles", sender: "rewards@campus-prize.info", clue: "Unsolicited prize and unknown sender", isThreat: true },
      { id: "adaptive1-room-change", subject: "Venue change for today lecture", sender: "registrar@institution.edu", clue: "Internal sender and normal academic context", isThreat: false },
      { id: "adaptive1-mailbox-full", subject: "Mailbox full: keep your account active", sender: "admin@storage-upgrade.cloud", clue: "Generic account threat from outside the institution", isThreat: true }
    ];
  }

  if (text.includes("adaptive practice 2")) {
    return [
      { id: "adaptive2-known-mfa", subject: "MFA sign-in request from your laptop", sender: "security@institution.edu", clue: "Matches the sign-in you just started", isThreat: false },
      { id: "adaptive2-random-mfa", subject: "Approve MFA to stop account lock", sender: "identity@urgent-verify.net", clue: "Unexpected MFA pressure from an external sender", isThreat: true },
      { id: "adaptive2-password-manager", subject: "Password manager rollout instructions", sender: "ict-security@institution.edu", clue: "Internal security rollout with approved guidance", isThreat: false },
      { id: "adaptive2-shared-code", subject: "Send your one-time code to verify attendance", sender: "attendance@campus-checkin.info", clue: "One-time codes should never be shared", isThreat: true },
      { id: "adaptive2-helpdesk-ticket", subject: "Ticket closed: MFA reset completed", sender: "helpdesk@institution.edu", clue: "Expected ticket update after a request", isThreat: false },
      { id: "adaptive2-device-warning", subject: "New device added to your account", sender: "security-alert@institution-verify.co", clue: "Lookalike security alert asking for login", isThreat: true }
    ];
  }

  if (text.includes("adaptive practice 3")) {
    return [
      { id: "adaptive3-reporting", subject: "Report suspicious mail through the security button", sender: "security-awareness@institution.edu", clue: "Internal guidance matching approved reporting steps", isThreat: false },
      { id: "adaptive3-cloud-share", subject: "Final marks shared privately", sender: "marks-office@institution-results.net", clue: "Sensitive results lure from a lookalike domain", isThreat: true },
      { id: "adaptive3-policy", subject: "Data handling policy acknowledgement", sender: "compliance@institution.edu", clue: "Expected policy sender and no risky attachment", isThreat: false },
      { id: "adaptive3-usb", subject: "Free software license attached", sender: "software@campus-free-downloads.com", clue: "Unexpected software lure from unknown source", isThreat: true },
      { id: "adaptive3-briefing", subject: "Security briefing calendar invite", sender: "training@institution.edu", clue: "Normal training invite from an internal account", isThreat: false },
      { id: "adaptive3-urgent-dean", subject: "Dean needs gift cards urgently", sender: "office-of-dean@instltution.edu", clue: "Authority pressure and a misspelled domain", isThreat: true }
    ];
  }

  if (text.includes("inbox triage")) {
    return [
      { id: "inbox-vendor-invoice", subject: "Invoice overdue: action required today", sender: "accounts-payable@micros0ft-billing.co", clue: "Spoofed domain and urgency pressure", isThreat: true },
      { id: "inbox-maintenance", subject: "Scheduled portal maintenance notice", sender: "ict-notices@institution.edu", clue: "Expected sender, no credential request", isThreat: false },
      { id: "inbox-mfa-reset", subject: "MFA reset required before 17:00", sender: "security-helpdesk@verify-now-login.com", clue: "External reset link for identity controls", isThreat: true },
      { id: "inbox-research-folder", subject: "Shared research folder access", sender: "prof.mokoena@institution.edu", clue: "Known sender using approved storage", isThreat: false },
      { id: "inbox-payroll-change", subject: "Confirm new payroll banking details", sender: "hr-payroll@institution-careers.net", clue: "Financial change request from a lookalike domain", isThreat: true },
      { id: "inbox-policy-brief", subject: "Cyber policy refresh pack", sender: "compliance@institution.edu", clue: "Internal sender and no suspicious action", isThreat: false },
      { id: "inbox-qr-suspension", subject: "Scan QR to avoid account suspension", sender: "student-services@campus-alerts.info", clue: "Threatening message plus unverified QR flow", isThreat: true },
      { id: "inbox-vendor-doc", subject: "Updated vendor proposal attached", sender: "procurement@institution.edu", clue: "Expected team, normal procurement context", isThreat: false }
    ];
  }

  if (text.includes("lookalike domain")) {
    return [
      { id: "domain-microsoft-zero", subject: "Microsoft 365 storage warning", sender: "support@micros0ft-storage.com", clue: "The letter o is replaced with zero in the domain", isThreat: true },
      { id: "domain-real-ict", subject: "VPN maintenance window", sender: "ict@institution.edu", clue: "Uses the official institution domain", isThreat: false },
      { id: "domain-payroll-careers", subject: "Payroll form returned", sender: "payroll@institution-careers.net", clue: "Looks official but is outside the institution domain", isThreat: true },
      { id: "domain-library", subject: "Book reservation ready", sender: "library@institution.edu", clue: "Expected service from the correct domain", isThreat: false },
      { id: "domain-sharepoint-app", subject: "Shared document requires sign-in", sender: "no-reply@sharepoint-review.app", clue: "Unapproved app domain requesting access", isThreat: true },
      { id: "domain-training", subject: "Security awareness session reminder", sender: "training@institution.edu", clue: "Approved training account and no credential request", isThreat: false },
      { id: "domain-helpdesk-hyphen", subject: "Helpdesk password reset queue", sender: "helpdesk@institution-reset.com", clue: "External reset domain trying to look official", isThreat: true },
      { id: "domain-compliance", subject: "Policy acknowledgement received", sender: "compliance@institution.edu", clue: "Normal confirmation from internal compliance", isThreat: false },
      { id: "domain-google-doc", subject: "Google Doc: salary adjustment", sender: "drive-share@gooogle-docs.net", clue: "Misspelled brand and sensitive lure", isThreat: true }
    ];
  }

  if (text.includes("authority pressure")) {
    return [
      { id: "authority-dean-gift", subject: "Dean needs gift cards within 20 minutes", sender: "office-of-dean@instltution.edu", clue: "Authority pressure plus misspelled domain", isThreat: true },
      { id: "authority-manager-policy", subject: "Department policy review meeting", sender: "manager@institution.edu", clue: "Normal internal meeting request", isThreat: false },
      { id: "authority-ceo-bank", subject: "Confidential banking update for supplier", sender: "executive-office@institution-vip.com", clue: "Secrecy pressure and external domain", isThreat: true },
      { id: "authority-it-audit", subject: "Approved access audit starts Monday", sender: "audit@institution.edu", clue: "Internal audit notice with no rushed action", isThreat: false },
      { id: "authority-whatsapp", subject: "Move this request to WhatsApp now", sender: "director.office@campus-urgent.info", clue: "Pushes conversation outside approved channels", isThreat: true },
      { id: "authority-hr-townhall", subject: "All-staff town hall reminder", sender: "hr@institution.edu", clue: "Expected sender and normal announcement", isThreat: false },
      { id: "authority-vendor-exception", subject: "Approve vendor exception without review", sender: "procurement-lead@institution-approvals.co", clue: "Bypasses normal approval process", isThreat: true },
      { id: "authority-security-test", subject: "Security drill starts at 14:00", sender: "security@institution.edu", clue: "Internal security sender and clear context", isThreat: false },
      { id: "authority-marks-release", subject: "Release marks list to private address", sender: "registrar-office@instltution.edu", clue: "Sensitive data request from a lookalike domain", isThreat: true }
    ];
  }

  return [];
}

function getFallbackSequenceSteps(stage: GameStage): SequenceStep[] {
  const text = `${stage.id} ${stage.title} ${stage.topic}`.toLowerCase();

  if (text.includes("encrypt")) {
    return [
      { id: "classify-data", label: "Classify", detail: "Decide whether the file contains personal, financial, or confidential data." },
      { id: "choose-approved-store", label: "Store Safely", detail: "Move it to approved encrypted storage instead of personal apps." },
      { id: "limit-sharing", label: "Limit Access", detail: "Share only with the people who genuinely need it." },
      { id: "verify-encryption", label: "Verify", detail: "Confirm encryption and audit history before sending or archiving." }
    ];
  }

  if (text.includes("firewall")) {
    return [
      { id: "define-source", label: "Source", detail: "Identify the trusted source network or user group first." },
      { id: "set-destination", label: "Destination", detail: "Specify the exact service or system that should be reached." },
      { id: "least-access", label: "Least Access", detail: "Allow only the required port, protocol, and time window." },
      { id: "log-review", label: "Log & Review", detail: "Enable logging and schedule a rule review after deployment." }
    ];
  }

  if (text.includes("zero trust")) {
    return [
      { id: "verify-user", label: "Verify User", detail: "Check identity, MFA strength, and recent sign-in risk." },
      { id: "verify-device", label: "Verify Device", detail: "Confirm the device is managed, healthy, and encrypted." },
      { id: "grant-minimum", label: "Minimum Access", detail: "Grant the smallest access needed for this task." },
      { id: "continuous-check", label: "Keep Checking", detail: "Monitor behavior and revoke access when risk changes." }
    ];
  }

  return [];
}

function normalizeTile(value: unknown): TileKind {
  const text = String(value ?? "LOCK").toUpperCase();

  if (text.includes("MFA")) return "MFA";
  if (text.includes("SHIELD")) return "SHIELD";
  if (text.includes("KEY")) return "KEY";
  if (text.includes("WARN") || text.includes("SUSPICIOUS") || text.includes("BREACH")) return "WARN";
  if (text.includes("EMAIL") || text.includes("INBOX")) return "EMAIL";
  if (text.includes("MALWARE")) return "MALWARE";
  if (text.includes("DATA")) return "DATA";
  return "LOCK";
}

function getObjectiveRecords(stage: GameStage) {
  if (!Array.isArray(stage.objectives)) return [];

  return stage.objectives.filter(
    (objective): objective is Record<string, unknown> =>
      typeof objective === "object" && objective !== null
  );
}

function normalizeMode(value: unknown): GameMode | null {
  const text = String(value ?? "").toUpperCase();
  if (text === "TRIAGE") return "TRIAGE";
  if (text === "SEQUENCE") return "SEQUENCE";
  if (text === "MATCH3") return "MATCH3";
  return null;
}

function deriveMode(stage: GameStage): GameMode {
  const text = `${stage.world} ${stage.topic} ${stage.title}`.toLowerCase();
  if (text.includes("phishing") || text.includes("inbox") || text.includes("social")) return "TRIAGE";
  if (text.includes("firewall") || text.includes("incident") || text.includes("zero trust")) return "SEQUENCE";
  return "MATCH3";
}

function getDifficultyScale(difficulty: string) {
  const normalized = difficulty.toUpperCase();
  if (normalized === "CRITICAL" || normalized === "EXPERT") return 5;
  if (normalized === "HARD" || normalized === "ADVANCED") return 4;
  if (normalized === "MEDIUM" || normalized === "INTERMEDIATE") return 3;
  if (normalized === "EASY") return 2;
  return 1;
}

function numberFromDirective(directives: Array<Record<string, unknown>>, key: string) {
  const value = directives.find((directive) => typeof directive[key] === "number")?.[key];
  return typeof value === "number" ? value : null;
}

function stringFromDirective(directive: Record<string, unknown>, key: string) {
  return typeof directive[key] === "string" ? directive[key].trim() : "";
}

/* ── Mystery Challenges — cross-zone capstone levels ───────────────
   Not a 9th zone with its own backend content: each challenge draws real
   content from the zones it names, normalized into one shared "pick the
   right call" card shape so Triage scenarios, Call scripts, Sort
   requests, etc. can all sit in the same playthrough. Unlocking is based
   on combined star progress across those zones (same 50%-to-advance
   convention computeWorldGatedUnlocks already uses), not a new backend
   gate — so no schema change was needed to ship this. Deliberately
   client-side and not submitted through completeGameSession: there's no
   real GameStage behind a challenge, so its result is a local bonus
   badge, not a session that feeds XP or the leaderboard. */

export type MysteryOption = { id: string; label: string };

export type MysteryCard = {
  id: string;
  zone: string;
  mechanicLabel: string;
  prompt: string;
  options: MysteryOption[];
  correctOptionId: string;
  explanation: string;
};

export type MysteryChallengeDefinition = {
  id: string;
  title: string;
  // Player-facing flavor — never the raw zone-name list. What zones a
  // challenge actually draws from is real information (useful once you're
  // deciding whether to chase it), but leading with "Zone A + Zone B + Zone
  // C" reads like a spec sheet, not a game card — it's shown instead as
  // icon chips (see ZONE_ICON) plus this line.
  tagline: string;
  sourceZones: string[];
};

export const MYSTERY_CHALLENGES: MysteryChallengeDefinition[] = [
  {
    id: "phishing-mastery",
    title: "Phishing Mastery",
    tagline: "Everything you know about spotting a fake message, under one clock.",
    sourceZones: ["Signal Basics", "Threat Vectors"]
  },
  {
    id: "trust-and-judgment",
    title: "Trust & Judgment",
    tagline: "Pressure, identity, and judgment calls — back to back.",
    sourceZones: ["Social Pressure", "Identity Wars", "Department Elite"]
  },
  {
    id: "elite-defense",
    title: "Elite Defense",
    tagline: "The toughest calls from the game's three most advanced zones.",
    sourceZones: ["Nexus Command", "Ghost Protocol", "Omega Sentinel"]
  }
];

// A light visual tag per zone — used on the Mystery Challenge cards so the
// zones behind a challenge read as a quick glance (a row of chips), not a
// string the player has to parse. Not meant as each zone's "real" icon
// anywhere else — just enough to differentiate at a glance here.
export const ZONE_ICON: Record<string, string> = {
  "Signal Basics": "📡",
  "Threat Vectors": "🎯",
  "Social Pressure": "📞",
  "Identity Wars": "🪪",
  "Nexus Command": "🛰️",
  "Department Elite": "🏢",
  "Ghost Protocol": "👻",
  "Omega Sentinel": "🏆"
};

export type MysteryProgress = {
  earned: number;
  total: number;
  required: number;
  unlocked: boolean;
};

export function getMysteryProgress(challenge: MysteryChallengeDefinition, stages: GameStage[]): MysteryProgress {
  let earned = 0;
  let total = 0;
  const seenWorlds = new Set<string>();

  for (const stage of stages) {
    if (!challenge.sourceZones.includes(stage.world)) continue;
    if (seenWorlds.has(stage.world)) continue;
    seenWorlds.add(stage.world);

    if (stage.worldProgress) {
      earned += stage.worldProgress.earnedStars;
      total += stage.worldProgress.totalPossibleStars;
    }
  }

  const required = Math.ceil(total * 0.5);
  return { earned, total, required, unlocked: total > 0 && earned >= required };
}

function mysteryTriageCards(stage: GameStage, allStages: GameStage[], seed: string, count: number): MysteryCard[] {
  const pool = getTriageScenarioPool(stage, allStages);
  if (pool.length < 2) return [];

  return seededShuffle(pool, `${seed}:${stage.world}:mystery-triage`)
    .slice(0, count)
    .map((scenario) => ({
      id: `${stage.world}-triage-${scenario.id}`,
      zone: stage.world,
      mechanicLabel: "Squash the Threat",
      prompt: `An email arrives — subject "${scenario.subject}" from ${scenario.sender}. What's the right call?`,
      options: [
        { id: "threat", label: "Treat it as a threat" },
        { id: "safe", label: "Treat it as safe" }
      ],
      correctOptionId: scenario.isThreat ? "threat" : "safe",
      explanation: scenario.clue
    }));
}

function mysteryCompareCards(stage: GameStage, allStages: GameStage[], seed: string, count: number): MysteryCard[] {
  const pool = getTriageScenarioPool(stage, allStages);
  const reals = pool.filter((scenario) => !scenario.isThreat);
  const fakes = pool.filter((scenario) => scenario.isThreat);
  if (reals.length === 0 || fakes.length === 0) return [];

  const realsShuffled = seededShuffle(reals, `${seed}:${stage.world}:mystery-compare-real`);
  const fakesShuffled = seededShuffle(fakes, `${seed}:${stage.world}:mystery-compare-fake`);
  const cards: MysteryCard[] = [];

  for (let i = 0; i < count; i++) {
    const real = realsShuffled[i % realsShuffled.length];
    const fake = fakesShuffled[i % fakesShuffled.length];
    if (!real || !fake) break;

    const realSide = seededBool(`${seed}:${stage.world}:mystery-compare-side-${i}`) ? "a" : "b";
    const [optA, optB] = realSide === "a" ? [real, fake] : [fake, real];

    cards.push({
      id: `${stage.world}-compare-${real.id}-${fake.id}-${i}`,
      zone: stage.world,
      mechanicLabel: "Which One's Real",
      prompt: "Two messages, one genuine, one faked. Which is real?",
      options: [
        { id: "a", label: `"${optA.subject}" — ${optA.sender}` },
        { id: "b", label: `"${optB.subject}" — ${optB.sender}` }
      ],
      correctOptionId: realSide,
      explanation: real.clue
    });
  }

  return cards;
}

function mysterySequenceCards(stage: GameStage, allStages: GameStage[], seed: string, count: number): MysteryCard[] {
  const steps = getSequenceStepPool(stage, allStages, seed);
  const decoyPool = getCrossTopicStepPool(stage, allStages);
  if (steps.length === 0 || decoyPool.length === 0) return [];

  const picks = seededShuffle(steps, `${seed}:${stage.world}:mystery-seq`).slice(0, count);
  const cards: MysteryCard[] = [];

  picks.forEach((step, index) => {
    const decoys = seededShuffle(
      decoyPool.filter((decoy) => decoy.id !== step.id),
      `${seed}:${stage.world}:mystery-seq-decoy-${index}`
    ).slice(0, 2);
    if (decoys.length === 0) return;

    const options = seededShuffle(
      [step, ...decoys],
      `${seed}:${stage.world}:mystery-seq-order-${index}`
    ).map((candidate) => ({ id: candidate.id, label: candidate.label }));

    cards.push({
      id: `${stage.world}-seq-${step.id}`,
      zone: stage.world,
      mechanicLabel: "Response Chain",
      prompt: "Which of these is the correct step in this response chain?",
      options,
      correctOptionId: step.id,
      explanation: step.detail
    });
  });

  return cards;
}

function mysteryCallCards(seed: string, count: number): MysteryCard[] {
  const zone = "Social Pressure";
  return seededShuffle(getCallScripts(), `${seed}:${zone}:mystery-call`)
    .slice(0, count)
    .map((script) => {
      const safeOption = script.opening.options.find((option) => !option.risky) ?? script.opening.options[0];
      return {
        id: `${zone}-call-${script.id}`,
        zone,
        mechanicLabel: "The Call",
        prompt: `${script.callerRole} says: "${script.opening.callerLine}" What's the safe response?`,
        options: script.opening.options.map((option) => ({ id: option.id, label: option.label })),
        correctOptionId: safeOption.id,
        explanation: safeOption.explain
      };
    });
}

function mysteryCommandCards(seed: string, count: number): MysteryCard[] {
  const zone = "Nexus Command";
  return seededShuffle(getDefenseThreats(), `${seed}:${zone}:mystery-command`)
    .slice(0, count)
    .map((threat) => {
      const resource = DEFENSE_RESOURCES.find((candidate) => candidate.type === threat.correctResource);
      return {
        id: `${zone}-command-${threat.id}`,
        zone,
        mechanicLabel: "Command Center",
        prompt: `${threat.headline}. ${threat.detail} What's the right response?`,
        options: DEFENSE_RESOURCES.map((candidate) => ({ id: candidate.type, label: candidate.label })),
        correctOptionId: threat.correctResource,
        explanation: `The right call here is to ${(resource?.label ?? threat.correctResource).toLowerCase()}.`
      };
    });
}

const MYSTERY_SORT_OPTIONS: MysteryOption[] = [
  { id: "APPROVE", label: "Approve" },
  { id: "DENY", label: "Deny" },
  { id: "ESCALATE", label: "Escalate" }
];

function mysterySortCards(seed: string, count: number): MysteryCard[] {
  const zone = "Department Elite";
  return seededShuffle(getSortRequests(), `${seed}:${zone}:mystery-sort`)
    .slice(0, count)
    .map((request) => ({
      id: `${zone}-sort-${request.id}`,
      zone,
      mechanicLabel: "Sort & Escalate",
      prompt: request.headline,
      options: MYSTERY_SORT_OPTIONS,
      correctOptionId: request.correctAction,
      explanation: request.rationale
    }));
}

function mysteryWordCards(stage: GameStage, seed: string, count: number): MysteryCard[] {
  const puzzles = getCyberWordPuzzles(stage);
  if (puzzles.length < 3) return [];

  return seededShuffle(puzzles, `${seed}:${stage.world}:mystery-word`)
    .slice(0, count)
    .map((puzzle, index) => {
      const decoys = seededShuffle(
        puzzles.filter((candidate) => candidate.word !== puzzle.word),
        `${seed}:${stage.world}:mystery-word-decoy-${index}`
      ).slice(0, 2);
      const options = seededShuffle(
        [{ id: puzzle.word, label: puzzle.word }, ...decoys.map((decoy) => ({ id: decoy.word, label: decoy.word }))],
        `${seed}:${stage.world}:mystery-word-order-${index}`
      );

      return {
        id: `${stage.world}-word-${puzzle.word}-${index}`,
        zone: stage.world,
        mechanicLabel: "Cyber Word Puzzle",
        prompt: `Clues: ${puzzle.clues.join(" ")} — ${puzzle.hint}`,
        options,
        correctOptionId: puzzle.word,
        explanation: puzzle.hint
      };
    });
}

export function buildMysteryCards(
  challenge: MysteryChallengeDefinition,
  allStages: GameStage[],
  seed: string,
  perZoneCount = 2
): MysteryCard[] {
  const cards: MysteryCard[] = [];

  for (const zone of challenge.sourceZones) {
    const repStage = allStages.find((candidate) => candidate.world === zone);
    if (!repStage) continue;

    const mechanic = getZoneMechanic(zone, allStages);
    switch (mechanic) {
      case "TRIAGE":
        cards.push(...mysteryTriageCards(repStage, allStages, seed, perZoneCount));
        break;
      case "COMPARE":
        cards.push(...mysteryCompareCards(repStage, allStages, seed, perZoneCount));
        break;
      case "SEQUENCE":
      case "MAZE":
        cards.push(...mysterySequenceCards(repStage, allStages, seed, perZoneCount));
        break;
      case "CALL":
        cards.push(...mysteryCallCards(seed, perZoneCount));
        break;
      case "COMMAND":
        cards.push(...mysteryCommandCards(seed, perZoneCount));
        break;
      case "SORT":
        cards.push(...mysterySortCards(seed, perZoneCount));
        break;
      case "WORD":
        cards.push(...mysteryWordCards(repStage, seed, perZoneCount));
        break;
    }
  }

  return seededShuffle(cards, `${seed}:${challenge.id}:order`);
}

/* ── Per-zone Mystery Levels — one bonus level per zone ──────────────
   Distinct from the cross-zone Mystery Challenges above: this is a single
   extra level that belongs to just ONE zone, unlocked once that zone hits
   "gold" (80% of its stars — reusing the exact threshold
   computeWorldGatedUnlocks already computes per zone, not a new number).
   Reuses the same buildMysteryCards machinery with a one-zone source list,
   drawing more cards than a cross-zone challenge does for a meatier
   "final exam for this zone" feel. Same client-only disclosure as the
   cross-zone challenges — see buildMysteryCards' own note. */

const MYSTERY_ZONE_NAMES = [
  "Signal Basics",
  "Threat Vectors",
  "Social Pressure",
  "Identity Wars",
  "Nexus Command",
  "Department Elite",
  "Ghost Protocol",
  "Omega Sentinel"
];

export type ZoneMysteryLevelDefinition = {
  id: string;
  zone: string;
};

export const ZONE_MYSTERY_LEVELS: ZoneMysteryLevelDefinition[] = MYSTERY_ZONE_NAMES.map((zone) => ({
  id: `zone-mystery-${zone.toLowerCase().replace(/\s+/g, "-")}`,
  zone
}));

export type ZoneMysteryProgress = {
  earned: number;
  total: number;
  required: number;
  unlocked: boolean;
};

export function getZoneMysteryProgress(zone: string, stages: GameStage[]): ZoneMysteryProgress {
  const representative = stages.find((stage) => stage.world === zone && stage.worldProgress);
  if (!representative?.worldProgress) return { earned: 0, total: 0, required: 0, unlocked: false };

  const { earnedStars, totalPossibleStars, goldThreshold, isGold } = representative.worldProgress;
  return { earned: earnedStars, total: totalPossibleStars, required: goldThreshold, unlocked: isGold };
}

export function buildZoneMysteryCards(zone: string, allStages: GameStage[], seed: string, count = 5): MysteryCard[] {
  return buildMysteryCards({ id: `zone-mystery-${zone}`, title: `${zone}: Mystery Level`, tagline: "", sourceZones: [zone] }, allStages, seed, count);
}
