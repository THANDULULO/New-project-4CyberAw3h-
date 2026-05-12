import { type GameStage } from "../lib/api";

export type TileKind = "LOCK" | "MFA" | "SHIELD" | "KEY" | "WARN" | "EMAIL" | "MALWARE" | "DATA";

export type StageObjective = {
  tile: TileKind;
  count: number;
};

export type Match3Result = {
  outcome: "PASSED" | "FAILED";
  clientScore: number;
  movesUsed: number;
  timeTaken: number;
  mistakes: Array<Record<string, unknown>>;
};

export function getStageObjectives(stage: GameStage): StageObjective[] {
  if (!Array.isArray(stage.objectives)) {
    return [{ tile: "LOCK", count: 8 }];
  }

  const parsed = stage.objectives
    .map((objective) => {
      if (typeof objective !== "object" || objective === null) return null;
      const item = objective as { tile?: unknown; count?: unknown };
      const tile = normalizeTile(item.tile);
      const count = typeof item.count === "number" ? item.count : 6;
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
