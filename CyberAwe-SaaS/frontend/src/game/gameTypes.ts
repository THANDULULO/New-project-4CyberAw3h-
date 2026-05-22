import { type GameStage } from "../lib/api";

export type TileKind = "LOCK" | "MFA" | "SHIELD" | "KEY" | "WARN" | "EMAIL" | "MALWARE" | "DATA";
export type GameMode = "MATCH3" | "TRIAGE" | "SEQUENCE";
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
  clue: string;
  isThreat: boolean;
};

export type SequenceStep = {
  id: string;
  label: string;
  detail: string;
};

export function getMissionConfig(stage: GameStage): MissionConfig {
  const directives = getObjectiveRecords(stage);
  const modeDirective = directives.find((objective) => typeof objective.mode === "string");
  const derivedMode = normalizeMode(modeDirective?.mode) ?? deriveMode(stage);
  const difficultyScale = getDifficultyScale(stage.difficulty);
  const targetCorrect =
    numberFromDirective(directives, "targetCorrect") ?? (derivedMode === "TRIAGE" ? 6 + difficultyScale : 0);
  const timeLimitSec = numberFromDirective(directives, "timeLimitSec") ?? Math.max(45, 105 - difficultyScale * 8);

  return {
    mode: derivedMode,
    targetCorrect,
    timeLimitSec,
    gridRows: numberFromDirective(directives, "rows") ?? Math.min(9, 6 + Math.floor(difficultyScale / 2)),
    gridCols: numberFromDirective(directives, "cols") ?? Math.min(9, 6 + Math.floor(difficultyScale / 2))
  };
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
  if (configured.length >= 4) return configured;

  const stageBank = getFallbackTriageScenarios(stage);
  if (stageBank.length) return stageBank;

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

  if (!hard) return scenarios.slice(0, 6);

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
  ];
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

function getConfiguredTriageScenarios(stage: GameStage): TriageScenario[] {
  return getObjectiveRecords(stage)
    .map((objective) => {
      if (String(objective.type ?? "").toUpperCase() !== "TRIAGE_SCENARIO") return null;

      const id = stringFromDirective(objective, "id");
      const subject = stringFromDirective(objective, "subject");
      const sender = stringFromDirective(objective, "sender");
      const clue = stringFromDirective(objective, "clue");
      const isThreat = objective.isThreat;

      if (!id || !subject || !sender || !clue || typeof isThreat !== "boolean") return null;

      return { id, subject, sender, clue, isThreat };
    })
    .filter((scenario): scenario is TriageScenario => Boolean(scenario));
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
