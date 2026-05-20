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
