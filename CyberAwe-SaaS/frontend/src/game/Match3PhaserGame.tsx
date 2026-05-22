import { useEffect, useMemo, useRef, useState } from "react";
import Phaser from "phaser";
import { type GameStage } from "../lib/api";
import {
  type GameTelemetryEvent,
  type Match3Result,
  type StageObjective,
  type TileKind,
  getMissionConfig,
  getStageObjectives,
  getTilePool,
  inferGameBehaviorArea
} from "./gameTypes";

type HudState = {
  movesLeft: number;
  maxMoves: number;
  progress: Record<string, number>;
  mistakes: number;
};

type SceneCallbacks = {
  onHud: (state: HudState) => void;
  onComplete: (result: Match3Result) => void;
};

type SceneConfig = {
  stage: GameStage;
  objectives: StageObjective[];
  tilePool: TileKind[];
  rows: number;
  cols: number;
  powerMovesUnlocked: boolean;
  callbacks: SceneCallbacks;
};

const TILE_STYLE: Record<TileKind, { label: string; color: number }> = {
  LOCK: { label: "LOCK", color: 0x5fd0c5 },
  MFA: { label: "MFA", color: 0x74e3a3 },
  SHIELD: { label: "SHIELD", color: 0x7c9cff },
  KEY: { label: "KEY", color: 0xf5d061 },
  WARN: { label: "RISK", color: 0xff8a3d },
  EMAIL: { label: "MAIL", color: 0xf0b341 },
  MALWARE: { label: "BUG", color: 0xef5a4a },
  DATA: { label: "DATA", color: 0xb98cff }
};

type Cell = {
  kind: TileKind;
  sprite?: Phaser.GameObjects.Container;
};

class CyberMatch3Scene extends Phaser.Scene {
  private stage!: GameStage;
  private objectives: StageObjective[] = [];
  private tilePool: TileKind[] = [];
  private callbacks!: SceneCallbacks;
  private grid: Cell[][] = [];
  private rows = 7;
  private cols = 7;
  private tileSize = 58;
  private offsetX = 0;
  private offsetY = 0;
  private movesLeft = 0;
  private mistakes = 0;
  private matchedTiles = 0;
  private startedAt = 0;
  private selected: { row: number; col: number } | null = null;
  private dragStart: { row: number; col: number; x: number; y: number } | null = null;
  private busy = false;
  private ended = false;
  private powerMovesUnlocked = false;
  private boosterUsed = false;
  private progress: Record<string, number> = {};
  private telemetryEvents: GameTelemetryEvent[] = [];

  constructor() {
    super("CyberMatch3Scene");
  }

  init(config: SceneConfig) {
    this.stage = config.stage;
    this.objectives = config.objectives;
    this.tilePool = config.tilePool;
    this.rows = config.rows;
    this.cols = config.cols;
    this.callbacks = config.callbacks;
    this.powerMovesUnlocked = config.powerMovesUnlocked;
    this.movesLeft = config.stage.maxMoves ?? 22;
    this.mistakes = 0;
    this.matchedTiles = 0;
    this.startedAt = Date.now();
    this.selected = null;
    this.dragStart = null;
    this.busy = false;
    this.ended = false;
    this.boosterUsed = false;
    this.progress = {};
    this.telemetryEvents = [];
  }

  create() {
    this.cameras.main.setBackgroundColor(this.getBackgroundColor());
    this.layoutBoard();
    this.addStageHeader();
    this.addPowerMoveButton();
    this.initGrid();
    this.emitHud();
  }

  private layoutBoard() {
    const availableWidth = Math.min(this.scale.width - 28, 560);
    const availableHeight = Math.min(this.scale.height - 110, 560);
    this.tileSize = Math.floor(Math.min(availableWidth / this.cols, availableHeight / this.rows));
    const boardWidth = this.tileSize * this.cols;
    const boardHeight = this.tileSize * this.rows;
    this.offsetX = Math.floor((this.scale.width - boardWidth) / 2);
    this.offsetY = Math.floor((this.scale.height - boardHeight) / 2) + 32;

    const frame = this.add.graphics();
    frame.fillStyle(0x07131f, 0.82);
    frame.fillRoundedRect(this.offsetX - 10, this.offsetY - 10, boardWidth + 20, boardHeight + 20, 12);
    frame.lineStyle(2, 0x5fd0c5, 0.72);
    frame.strokeRoundedRect(this.offsetX - 10, this.offsetY - 10, boardWidth + 20, boardHeight + 20, 12);
  }

  private addStageHeader() {
    this.add.text(18, 16, this.stage.world.toUpperCase(), {
      color: "#a1e4ff",
      fontSize: "12px",
      fontFamily: "Arial",
      fontStyle: "bold"
    });
    this.add.text(18, 34, this.stage.title, {
      color: "#ffffff",
      fontSize: "18px",
      fontFamily: "Arial",
      fontStyle: "bold"
    });
    this.add.text(18, 58, "Drag or click adjacent tiles to match 3+ security symbols.", {
      color: "#b7e9f8",
      fontSize: "12px",
      fontFamily: "Arial"
    });
  }

  private addPowerMoveButton() {
    if (!this.powerMovesUnlocked) return;

    const button = this.add.container(this.scale.width - 132, 24);
    const background = this.add.graphics();

    background.fillStyle(0x00cfff, 0.14);
    background.lineStyle(2, 0x00cfff, 0.7);
    background.fillRoundedRect(0, 0, 114, 38, 10);
    background.strokeRoundedRect(0, 0, 114, 38, 10);

    const label = this.add.text(57, 19, "PULSE +3", {
      color: "#ffffff",
      fontSize: "12px",
      fontFamily: "Arial",
      fontStyle: "bold"
    });
    label.setOrigin(0.5);

    button.add([background, label]);
    button.setSize(114, 38);
    button.setInteractive(new Phaser.Geom.Rectangle(0, 0, 114, 38), Phaser.Geom.Rectangle.Contains);
    button.on("pointerdown", () => {
      if (this.boosterUsed || this.ended) return;
      this.boosterUsed = true;
      this.movesLeft += 3;
      this.recordTelemetry("BOOSTER_USED", "LOW", { booster: "FIREWALL_PULSE" });
      label.setText("USED");
      button.setAlpha(0.48);
      this.emitHud();
    });
  }

  private initGrid() {
    this.grid = [];

    for (let row = 0; row < this.rows; row++) {
      const cells: Cell[] = [];
      for (let col = 0; col < this.cols; col++) {
        cells.push({ kind: this.randomTile(row, col, true) });
      }
      this.grid.push(cells);
    }

    while (this.findMatches().length > 0) {
      for (const match of this.findMatches()) {
        this.grid[match.row][match.col].kind = this.randomTile(match.row, match.col, true);
      }
    }

    for (let row = 0; row < this.rows; row++) {
      for (let col = 0; col < this.cols; col++) {
        this.grid[row][col].sprite = this.createTile(row, col, this.grid[row][col].kind);
      }
    }
  }

  private randomTile(row: number, col: number, avoidStarting = false): TileKind {
    let selected = this.tilePool[Math.floor(Math.random() * this.tilePool.length)] ?? "LOCK";
    let tries = 0;

    while (avoidStarting && tries < 8 && this.wouldMatch(row, col, selected)) {
      selected = this.tilePool[Math.floor(Math.random() * this.tilePool.length)] ?? "LOCK";
      tries++;
    }

    return selected;
  }

  private wouldMatch(row: number, col: number, kind: TileKind) {
    const horizontal =
      col >= 2 && this.grid[row]?.[col - 1]?.kind === kind && this.grid[row]?.[col - 2]?.kind === kind;
    const vertical =
      row >= 2 && this.grid[row - 1]?.[col]?.kind === kind && this.grid[row - 2]?.[col]?.kind === kind;
    return horizontal || vertical;
  }

  private createTile(row: number, col: number, kind: TileKind) {
    const x = this.offsetX + col * this.tileSize + this.tileSize / 2;
    const y = this.offsetY + row * this.tileSize + this.tileSize / 2;
    const size = this.tileSize - 7;
    const style = TILE_STYLE[kind];
    const tile = this.add.container(x, y);
    const background = this.add.graphics();

    background.fillStyle(0x0c1828, 0.95);
    background.fillRoundedRect(-size / 2, -size / 2, size, size, 9);
    background.lineStyle(2, style.color, 0.95);
    background.strokeRoundedRect(-size / 2, -size / 2, size, size, 9);
    background.fillStyle(style.color, 0.2);
    background.fillRoundedRect(-size / 2, -size / 2, size, size, 9);

    const label = this.add.text(0, 0, style.label, {
      color: "#ffffff",
      fontSize: `${Math.max(10, Math.floor(size * 0.22))}px`,
      fontFamily: "Arial",
      fontStyle: "bold"
    });
    label.setOrigin(0.5);

    tile.add([background, label]);
    tile.setSize(size, size);
    tile.setInteractive(new Phaser.Geom.Rectangle(-size / 2, -size / 2, size, size), Phaser.Geom.Rectangle.Contains);
    tile.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.onTilePointerDown(row, col, pointer));
    tile.on("pointerup", (pointer: Phaser.Input.Pointer) => this.onTilePointerUp(row, col, pointer));
    return tile;
  }

  private onTilePointerDown(row: number, col: number, pointer: Phaser.Input.Pointer) {
    if (this.busy || this.ended) return;
    this.dragStart = { row, col, x: pointer.x, y: pointer.y };
  }

  private onTilePointerUp(row: number, col: number, pointer: Phaser.Input.Pointer) {
    if (this.busy || this.ended) return;
    const start = this.dragStart;
    this.dragStart = null;

    if (!start) {
      this.onTileClick(row, col);
      return;
    }

    const deltaX = pointer.x - start.x;
    const deltaY = pointer.y - start.y;
    const dragDistance = Math.max(Math.abs(deltaX), Math.abs(deltaY));

    if (dragDistance < 18) {
      this.onTileClick(row, col);
      return;
    }

    const target =
      Math.abs(deltaX) > Math.abs(deltaY)
        ? { row: start.row, col: start.col + (deltaX > 0 ? 1 : -1) }
        : { row: start.row + (deltaY > 0 ? 1 : -1), col: start.col };

    if (!this.grid[target.row]?.[target.col]) return;
    this.selected = null;
    void this.attemptSwap(start.row, start.col, target.row, target.col);
  }

  private onTileClick(row: number, col: number) {
    if (this.busy || this.ended) return;
    const clickedKind = this.grid[row]?.[col]?.kind;

    if (!this.selected) {
      if (clickedKind === "WARN") {
        this.recordTelemetry("RISK_TILE_CLICKED", "LOW", {
          tile: clickedKind,
          row,
          col,
          intent: "selected_for_swap"
        });
      }
      this.selected = { row, col };
      this.highlight(row, col, true);
      return;
    }

    const first = this.selected;
    this.highlight(first.row, first.col, false);

    if (first.row === row && first.col === col) {
      this.selected = null;
      return;
    }

    const adjacent = Math.abs(first.row - row) + Math.abs(first.col - col) === 1;

    if (!adjacent) {
      this.selected = { row, col };
      this.highlight(row, col, true);
      return;
    }

    this.selected = null;
    void this.attemptSwap(first.row, first.col, row, col);
  }

  private highlight(row: number, col: number, active: boolean) {
    const sprite = this.grid[row]?.[col]?.sprite;
    if (!sprite) return;
    this.tweens.add({ targets: sprite, scale: active ? 1.1 : 1, duration: 110, ease: "Quad.easeOut" });
  }

  private async attemptSwap(rowA: number, colA: number, rowB: number, colB: number) {
    this.busy = true;
    await this.swapSprites(rowA, colA, rowB, colB);
    this.swapData(rowA, colA, rowB, colB);

    if (this.findMatches().length === 0) {
      this.mistakes++;
      this.recordTelemetry("MISTAKE_MADE", "LOW", {
        type: "INVALID_SWAP",
        from: { row: rowA, col: colA },
        to: { row: rowB, col: colB }
      });
      await this.swapSprites(rowA, colA, rowB, colB);
      this.swapData(rowA, colA, rowB, colB);
      this.emitHud();
      this.busy = false;
      return;
    }

    this.movesLeft--;
    this.recordTelemetry("SECURE_CHOICE_SELECTED", "LOW", {
      type: "VALID_MATCH_SWAP",
      from: { row: rowA, col: colA },
      to: { row: rowB, col: colB }
    });
    await this.resolveMatches();
    this.emitHud();
    this.busy = false;
    this.checkEnd();
  }

  private swapData(rowA: number, colA: number, rowB: number, colB: number) {
    const first = this.grid[rowA][colA];
    this.grid[rowA][colA] = this.grid[rowB][colB];
    this.grid[rowB][colB] = first;
  }

  private swapSprites(rowA: number, colA: number, rowB: number, colB: number) {
    return new Promise<void>((resolve) => {
      const first = this.grid[rowA][colA].sprite;
      const second = this.grid[rowB][colB].sprite;
      if (!first || !second) {
        resolve();
        return;
      }

      const firstPosition = { x: first.x, y: first.y };
      const secondPosition = { x: second.x, y: second.y };
      let completed = 0;
      const done = () => {
        completed++;
        if (completed === 2) resolve();
      };

      this.tweens.add({ targets: first, x: secondPosition.x, y: secondPosition.y, duration: 150, ease: "Quad.easeInOut", onComplete: done });
      this.tweens.add({ targets: second, x: firstPosition.x, y: firstPosition.y, duration: 150, ease: "Quad.easeInOut", onComplete: done });
    });
  }

  private findMatches() {
    const matches: Array<{ row: number; col: number; kind: TileKind }> = [];
    const seen = new Set<string>();
    const add = (row: number, col: number) => {
      const key = `${row}:${col}`;
      if (!seen.has(key)) {
        seen.add(key);
        matches.push({ row, col, kind: this.grid[row][col].kind });
      }
    };

    for (let row = 0; row < this.rows; row++) {
      let run = 1;
      for (let col = 1; col <= this.cols; col++) {
        const same = col < this.cols && this.grid[row][col].kind === this.grid[row][col - 1].kind;
        if (same) {
          run++;
        } else {
          if (run >= 3) {
            for (let offset = 0; offset < run; offset++) add(row, col - 1 - offset);
          }
          run = 1;
        }
      }
    }

    for (let col = 0; col < this.cols; col++) {
      let run = 1;
      for (let row = 1; row <= this.rows; row++) {
        const same = row < this.rows && this.grid[row][col].kind === this.grid[row - 1][col].kind;
        if (same) {
          run++;
        } else {
          if (run >= 3) {
            for (let offset = 0; offset < run; offset++) add(row - 1 - offset, col);
          }
          run = 1;
        }
      }
    }

    return matches;
  }

  private async resolveMatches() {
    while (true) {
      const matches = this.findMatches();
      if (matches.length === 0) break;

      this.matchedTiles += matches.length;
      this.recordTelemetry("TILE_MATCHED", "LOW", {
        matchedTiles: matches.length,
        byTile: countMatchesByTile(matches)
      });

      for (const match of matches) {
        this.progress[match.kind] = (this.progress[match.kind] ?? 0) + 1;
      }

      await this.clearMatches(matches);
      await this.applyGravity();
      await this.refill();
    }
  }

  private clearMatches(matches: Array<{ row: number; col: number; kind: TileKind }>) {
    return new Promise<void>((resolve) => {
      let completed = 0;
      const finish = () => {
        completed++;
        if (completed === matches.length) resolve();
      };

      for (const match of matches) {
        const cell = this.grid[match.row][match.col];
        if (!cell.sprite) {
          finish();
          continue;
        }

        this.spawnBurst(cell.sprite.x, cell.sprite.y, match.kind);
        this.tweens.add({
          targets: cell.sprite,
          alpha: 0,
          scale: 0,
          duration: 170,
          ease: "Quad.easeIn",
          onComplete: () => {
            cell.sprite?.destroy();
            cell.sprite = undefined;
            finish();
          }
        });
      }
    });
  }

  private spawnBurst(x: number, y: number, kind: TileKind) {
    const color = TILE_STYLE[kind].color;
    for (let index = 0; index < 5; index++) {
      const dot = this.add.circle(x, y, 3, color, 1);
      const angle = Math.random() * Math.PI * 2;
      const distance = 16 + Math.random() * 18;
      this.tweens.add({
        targets: dot,
        x: x + Math.cos(angle) * distance,
        y: y + Math.sin(angle) * distance,
        alpha: 0,
        duration: 320,
        ease: "Quad.easeOut",
        onComplete: () => dot.destroy()
      });
    }
  }

  private async applyGravity() {
    const animations: Array<Promise<void>> = [];

    for (let col = 0; col < this.cols; col++) {
      let writeRow = this.rows - 1;
      for (let row = this.rows - 1; row >= 0; row--) {
        if (!this.grid[row][col].sprite) continue;

        if (writeRow !== row) {
          const cell = this.grid[row][col];
          this.grid[writeRow][col] = cell;
          this.grid[row][col] = { kind: this.randomTile(row, col) };
          const targetY = this.offsetY + writeRow * this.tileSize + this.tileSize / 2;
          animations.push(
            new Promise((resolve) => {
              this.tweens.add({ targets: cell.sprite, y: targetY, duration: 175, ease: "Quad.easeIn", onComplete: () => resolve() });
            })
          );
        }
        writeRow--;
      }

      for (let row = writeRow; row >= 0; row--) {
        this.grid[row][col] = { kind: this.randomTile(row, col) };
      }
    }

    await Promise.all(animations);
  }

  private async refill() {
    const animations: Array<Promise<void>> = [];

    for (let row = 0; row < this.rows; row++) {
      for (let col = 0; col < this.cols; col++) {
        const cell = this.grid[row][col];
        if (cell.sprite) continue;

        const sprite = this.createTile(row, col, cell.kind);
        const targetY = sprite.y;
        sprite.y = this.offsetY - this.tileSize * (this.rows - row);
        cell.sprite = sprite;
        animations.push(
          new Promise((resolve) => {
            this.tweens.add({ targets: sprite, y: targetY, duration: 210, ease: "Back.easeOut", onComplete: () => resolve() });
          })
        );
      }
    }

    await Promise.all(animations);
  }

  private emitHud() {
    this.callbacks.onHud({
      movesLeft: this.movesLeft,
      maxMoves: this.stage.maxMoves ?? 22,
      progress: this.progress,
      mistakes: this.mistakes
    });
  }

  private checkEnd() {
    const passed = this.objectives.every((objective) => (this.progress[objective.tile] ?? 0) >= objective.count);

    if (passed) {
      this.complete("PASSED");
      return;
    }

    if (this.movesLeft <= 0) {
      this.complete("FAILED");
    }
  }

  private complete(outcome: "PASSED" | "FAILED") {
    if (this.ended) return;
    this.ended = true;

    const maxMoves = this.stage.maxMoves ?? 22;
    const movesUsed = maxMoves - this.movesLeft;
    const timeTaken = Math.round((Date.now() - this.startedAt) / 1000);
    const clientScore = Math.max(0, this.matchedTiles * 25 + this.movesLeft * 40 - this.mistakes * 50);
    const mistakes = Array.from({ length: this.mistakes }, (_, index) => ({
      type: "INVALID_SWAP",
      index,
      topic: this.stage.topic
    }));
    const telemetryEvents = [
      ...this.telemetryEvents,
      this.createTelemetryEvent(
        outcome === "PASSED" ? "OBJECTIVE_COMPLETED" : "OBJECTIVE_FAILED",
        outcome === "PASSED" ? "LOW" : "MEDIUM",
        {
          matchedTiles: this.matchedTiles,
          movesUsed,
          mistakes: this.mistakes
        }
      )
    ];

    const result: Match3Result = {
      outcome,
      clientScore,
      movesUsed,
      timeTaken,
      boostersUsed: this.boosterUsed ? ["FIREWALL_PULSE"] : [],
      mistakes,
      telemetryEvents
    };

    this.playFinale(outcome, () => this.callbacks.onComplete(result));
  }

  private playFinale(outcome: "PASSED" | "FAILED", done: () => void) {
    const cleared = outcome === "PASSED";
    const color = cleared ? 0x00ff9c : 0xff5a5f;
    const panel = this.add.container(this.scale.width / 2, this.scale.height / 2);
    const background = this.add.graphics();

    background.fillStyle(0x020617, 0.82);
    background.fillRoundedRect(-190, -72, 380, 144, 18);
    background.lineStyle(3, color, 0.9);
    background.strokeRoundedRect(-190, -72, 380, 144, 18);

    const title = this.add.text(0, -18, cleared ? "MISSION CLEARED" : "MISSION FAILED", {
      color: cleared ? "#bbf7d0" : "#fecaca",
      fontSize: "28px",
      fontFamily: "Arial",
      fontStyle: "bold"
    });
    title.setOrigin(0.5);

    const subtitle = this.add.text(0, 28, cleared ? "Security chain strengthened" : "Cyber Chip lost", {
      color: "#e0f2fe",
      fontSize: "14px",
      fontFamily: "Arial",
      fontStyle: "bold"
    });
    subtitle.setOrigin(0.5);
    panel.add([background, title, subtitle]);
    panel.setAlpha(0);
    panel.setScale(0.86);

    this.tweens.add({ targets: panel, alpha: 1, scale: 1, duration: 260, ease: "Back.easeOut" });

    if (cleared) {
      for (let index = 0; index < 34; index++) {
        const dot = this.add.circle(this.scale.width / 2, this.scale.height / 2, 4, color, 1);
        const angle = (index / 34) * Math.PI * 2;
        const distance = 150 + Math.random() * 190;
        this.tweens.add({
          targets: dot,
          x: this.scale.width / 2 + Math.cos(angle) * distance,
          y: this.scale.height / 2 + Math.sin(angle) * distance,
          alpha: 0,
          scale: 0.2,
          duration: 1050,
          ease: "Cubic.easeOut",
          onComplete: () => dot.destroy()
        });
      }
    }

    this.time.delayedCall(1200, done);
  }

  private getBackgroundColor() {
    const difficulty = this.stage.difficulty.toUpperCase();
    if (difficulty === "CRITICAL") return "#22082a";
    if (difficulty === "HARD") return "#2a0d0d";
    if (difficulty === "MEDIUM") return "#2a1f0a";
    return "#0d2438";
  }

  private recordTelemetry(
    type: GameTelemetryEvent["type"],
    severity: GameTelemetryEvent["severity"],
    details: Record<string, unknown> = {}
  ) {
    this.telemetryEvents.push(this.createTelemetryEvent(type, severity, details));
  }

  private createTelemetryEvent(
    type: GameTelemetryEvent["type"],
    severity: GameTelemetryEvent["severity"],
    details: Record<string, unknown> = {}
  ): GameTelemetryEvent {
    return {
      type,
      topic: this.stage.topic,
      behavior: inferGameBehaviorArea(this.stage.topic),
      severity,
      timestampOffsetMs: Math.max(0, Date.now() - this.startedAt),
      details
    };
  }
}

function countMatchesByTile(matches: Array<{ kind: TileKind }>) {
  return matches.reduce<Record<string, number>>((counts, match) => {
    counts[match.kind] = (counts[match.kind] ?? 0) + 1;
    return counts;
  }, {});
}

export function Match3PhaserGame({
  stage,
  onComplete,
  powerMovesUnlocked = false
}: {
  stage: GameStage;
  onComplete: (result: Match3Result) => void;
  powerMovesUnlocked?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [hud, setHud] = useState<HudState>({
    movesLeft: stage.maxMoves ?? 22,
    maxMoves: stage.maxMoves ?? 22,
    progress: {},
    mistakes: 0
  });
  const objectives = useMemo(() => getStageObjectives(stage), [stage]);
  const tilePool = useMemo(() => getTilePool(stage), [stage]);
  const missionConfig = useMemo(() => getMissionConfig(stage), [stage]);

  useEffect(() => {
    if (!containerRef.current) return;

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: containerRef.current,
      backgroundColor: "#0d2438",
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH,
        width: containerRef.current.clientWidth,
        height: containerRef.current.clientHeight
      },
      scene: [CyberMatch3Scene]
    });

    game.scene.start("CyberMatch3Scene", {
      stage,
      objectives,
      tilePool,
      rows: missionConfig.gridRows,
      cols: missionConfig.gridCols,
      callbacks: {
        onHud: setHud,
        onComplete
      },
      powerMovesUnlocked
    } satisfies SceneConfig);

    return () => {
      game.destroy(true);
    };
  }, [stage, objectives, tilePool, missionConfig, onComplete, powerMovesUnlocked]);

  return (
    <div className="playable-game">
      <div className="playable-hud">
        <div>
          <span>Moves</span>
          <strong>{hud.movesLeft}/{hud.maxMoves}</strong>
        </div>
        {objectives.map((objective) => (
          <div key={objective.tile}>
            <span>{objective.tile}</span>
            <strong>{Math.min(hud.progress[objective.tile] ?? 0, objective.count)}/{objective.count}</strong>
          </div>
        ))}
        <div>
          <span>Mistakes</span>
          <strong>{hud.mistakes}</strong>
        </div>
      </div>
      <div className="playable-canvas" ref={containerRef} />
    </div>
  );
}
