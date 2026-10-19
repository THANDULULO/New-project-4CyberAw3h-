import type { Response } from "express";
import PDFDocument from "pdfkit";

type PDFDoc = InstanceType<typeof PDFDocument>;

export type ChartColor = "cyan" | "green" | "violet" | "amber" | "rose";

// Mirrors frontend/src/styles/global.css (.donut-*, .hbar-*) exactly, so an
// exported PDF reads as the same report the user already saw on screen.
const SOLID: Record<ChartColor, string> = {
  cyan: "#22d3ee",
  green: "#4ade80",
  violet: "#a78bfa",
  amber: "#fbbf24",
  rose: "#fb7185"
};

const GRADIENT: Record<ChartColor, [string, string]> = {
  cyan: ["#0e7490", "#22d3ee"],
  green: ["#15803d", "#4ade80"],
  violet: ["#7c3aed", "#a78bfa"],
  amber: ["#b45309", "#fbbf24"],
  rose: ["#be123c", "#fb7185"]
};

const INK = "#0f172a";
const BODY = "#334155";
const MUTED = "#64748b";
const TRACK = "#e2e8f0";
const HBAR_TRACK = "#f1f5f9";
const ROW_SHADE = "#f8fafc";
const BAND = "#0f172a";
const RULE = "#22d3ee";

const PAGE_MARGIN = 40;

export type ReportPdfSection =
  | {
      kind: "donuts";
      items: { label: string; caption: string; value: number; max?: number; color: ChartColor }[];
    }
  | {
      kind: "hbars";
      title: string;
      color: ChartColor;
      items: { label: string; value: number; max?: number }[];
    }
  | {
      kind: "metrics";
      title?: string;
      items: { label: string; value: string }[];
    }
  | {
      kind: "table";
      title?: string;
      columns: string[];
      widths?: number[];
      rows: string[][];
    };

export type ReportPdfDocument = {
  title: string;
  subtitle?: string;
  tenantName: string;
  generatedAt: Date;
  sections: ReportPdfSection[];
};

export async function renderReportPdf(report: ReportPdfDocument): Promise<Buffer> {
  const doc = new PDFDocument({ margin: PAGE_MARGIN, size: "A4", bufferPages: true });
  const chunks: Buffer[] = [];

  doc.on("data", (chunk: Buffer) => chunks.push(chunk));
  const finished = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const contentWidth = doc.page.width - PAGE_MARGIN * 2;

  drawCoverHeader(doc, report, contentWidth);

  for (const section of report.sections) {
    drawSection(doc, section, contentWidth);
  }

  drawPageFooters(doc, report.title);

  doc.end();
  return finished;
}

export function sendPdfBuffer(response: Response, buffer: Buffer, fileBaseName: string) {
  response.setHeader("Content-Type", "application/pdf");
  response.setHeader("Content-Disposition", `attachment; filename="${safeFileBaseName(fileBaseName)}.pdf"`);
  response.send(buffer);
}

function drawCoverHeader(doc: PDFDoc, report: ReportPdfDocument, contentWidth: number) {
  const bandHeight = 86;

  doc.rect(0, 0, doc.page.width, bandHeight).fill(BAND);
  doc
    .fillColor(RULE)
    .font("Helvetica-Bold")
    .fontSize(10)
    .text("CYBERAW3H", PAGE_MARGIN, 18, { characterSpacing: 1.5 });
  doc
    .fillColor("#ffffff")
    .font("Helvetica-Bold")
    .fontSize(18)
    .text(report.title, PAGE_MARGIN, 34, { width: contentWidth });
  if (report.subtitle) {
    doc
      .fillColor("#94a3b8")
      .font("Helvetica")
      .fontSize(9)
      .text(report.subtitle, PAGE_MARGIN, 60, { width: contentWidth });
  }
  doc
    .fillColor("#67e8f9")
    .font("Helvetica")
    .fontSize(8)
    .text(`${report.tenantName}  ·  Generated ${report.generatedAt.toLocaleString()}`, PAGE_MARGIN, bandHeight - 16, {
      width: contentWidth
    });
  doc.rect(0, bandHeight, doc.page.width, 3).fill(RULE);

  doc.x = PAGE_MARGIN;
  doc.y = bandHeight + 22;

  // Only later pages (automatic or manual) should get the thin continuation
  // header — page 1 already has the full brand band above.
  doc.on("pageAdded", () => {
    doc.rect(0, 0, doc.page.width, 3).fill(RULE);
    doc.fillColor(MUTED).font("Helvetica").fontSize(8).text(`${report.title} — continued`, PAGE_MARGIN, 14);
    doc.x = PAGE_MARGIN;
    doc.y = 40;
  });
}

function drawSection(doc: PDFDoc, section: ReportPdfSection, contentWidth: number) {
  if (section.kind === "donuts") drawDonuts(doc, section.items, contentWidth);
  else if (section.kind === "hbars") drawHBars(doc, section, contentWidth);
  else if (section.kind === "metrics") drawMetrics(doc, section, contentWidth);
  else drawTable(doc, section, contentWidth);
}

function ensureSpace(doc: PDFDoc, needed: number) {
  const bottom = doc.page.height - doc.page.margins.bottom;
  if (doc.y + needed > bottom) doc.addPage();
}

function drawSectionTitle(doc: PDFDoc, text: string, contentWidth: number) {
  ensureSpace(doc, 26);
  // pdfkit's own .text() silently advances doc.y to wherever that line
  // ended, so the row's start position is captured first and the next
  // cursor position is set back to an absolute value afterward — never a
  // relative "+=" on top of whatever .text() just left doc.y at.
  const titleY = doc.y;
  doc.rect(PAGE_MARGIN, titleY + 2, 3, 12).fill(RULE);
  doc.fillColor(INK).font("Helvetica-Bold").fontSize(11).text(text, PAGE_MARGIN + 10, titleY, { width: contentWidth - 10 });
  doc.y = titleY + 18;
  doc.x = PAGE_MARGIN;
}

function drawRing(doc: PDFDoc, cx: number, cy: number, radius: number, thickness: number, pct: number, color: string) {
  doc.save();
  doc.lineWidth(thickness);
  doc.lineCap("round");
  doc.circle(cx, cy, radius).stroke(TRACK);

  if (pct > 0) {
    const start = -Math.PI / 2;
    const end = start + Math.min(1, pct) * Math.PI * 2;
    const steps = Math.max(2, Math.round(Math.min(1, pct) * 72));
    doc.strokeColor(color);
    for (let step = 0; step < steps; step += 1) {
      const a0 = start + ((end - start) * step) / steps;
      const a1 = start + ((end - start) * (step + 1)) / steps;
      doc
        .moveTo(cx + radius * Math.cos(a0), cy + radius * Math.sin(a0))
        .lineTo(cx + radius * Math.cos(a1), cy + radius * Math.sin(a1))
        .stroke();
    }
  }
  doc.restore();
}

function drawDonuts(doc: PDFDoc, items: Extract<ReportPdfSection, { kind: "donuts" }>["items"], contentWidth: number) {
  const cols = Math.min(items.length, 3) || 1;
  const cellW = contentWidth / cols;
  const radius = 32;
  const thickness = 9;
  const rowH = 96;

  let rowY = doc.y;

  items.forEach((item, index) => {
    const col = index % cols;
    if (col === 0) {
      ensureSpace(doc, rowH);
      rowY = doc.y;
    }

    const cx = PAGE_MARGIN + col * cellW + cellW / 2;
    const cy = rowY + radius + 6;
    const max = item.max ?? 100;
    const pct = max > 0 ? item.value / max : 0;

    drawRing(doc, cx, cy, radius, thickness, pct, SOLID[item.color]);

    doc
      .fillColor(INK)
      .font("Helvetica-Bold")
      .fontSize(13)
      .text(`${item.value}${max === 100 ? "%" : ""}`, cx - radius, cy - 7, { width: radius * 2, align: "center" });
    doc
      .fillColor(INK)
      .font("Helvetica-Bold")
      .fontSize(8)
      .text(item.label, cx - cellW / 2 + 6, cy + radius + 8, { width: cellW - 12, align: "center" });
    doc
      .fillColor(MUTED)
      .font("Helvetica")
      .fontSize(7)
      .text(item.caption, cx - cellW / 2 + 6, cy + radius + 19, { width: cellW - 12, align: "center" });

    if (col === cols - 1 || index === items.length - 1) doc.y = rowY + rowH;
  });

  doc.x = PAGE_MARGIN;
}

function drawHBars(doc: PDFDoc, section: Extract<ReportPdfSection, { kind: "hbars" }>, contentWidth: number) {
  drawSectionTitle(doc, section.title, contentWidth);

  const [g1, g2] = GRADIENT[section.color];
  const labelW = 150;
  const valueW = 46;
  const trackW = contentWidth - labelW - valueW - 12;
  const rowH = 20;

  if (section.items.length === 0) {
    ensureSpace(doc, 16);
    doc.fillColor(MUTED).font("Helvetica").fontSize(8).text("No data yet.", PAGE_MARGIN, doc.y, { width: contentWidth });
    doc.y += 16;
    return;
  }

  section.items.forEach((item) => {
    ensureSpace(doc, rowH + 4);
    const max = item.max ?? 100;
    const pct = max > 0 ? Math.min(1, item.value / max) : 0;
    const y = doc.y;

    doc
      .fillColor(INK)
      .font("Helvetica")
      .fontSize(8)
      .text(item.label, PAGE_MARGIN, y + 4, { width: labelW - 8, height: 12, ellipsis: true, lineBreak: false });

    doc.roundedRect(PAGE_MARGIN + labelW, y + 3, trackW, 10, 5).fill(HBAR_TRACK);
    const fillW = Math.max(6, trackW * pct);
    const gradient = doc.linearGradient(PAGE_MARGIN + labelW, 0, PAGE_MARGIN + labelW + fillW, 0);
    gradient.stop(0, g1).stop(1, g2);
    doc.roundedRect(PAGE_MARGIN + labelW, y + 3, fillW, 10, 5).fill(gradient);

    doc
      .fillColor(INK)
      .font("Helvetica-Bold")
      .fontSize(8)
      .text(`${item.value}${max === 100 ? "%" : ""}`, PAGE_MARGIN + labelW + trackW + 6, y + 4, {
        width: valueW,
        align: "right"
      });

    doc.y = y + rowH;
  });

  doc.x = PAGE_MARGIN;
  doc.y += 6;
}

function drawMetrics(doc: PDFDoc, section: Extract<ReportPdfSection, { kind: "metrics" }>, contentWidth: number) {
  if (section.title) drawSectionTitle(doc, section.title, contentWidth);

  const cols = 3;
  const gap = 10;
  const cellW = (contentWidth - gap * (cols - 1)) / cols;
  const cellH = 46;

  let rowY = doc.y;

  section.items.forEach((item, index) => {
    const col = index % cols;
    if (col === 0) {
      ensureSpace(doc, cellH + 8);
      rowY = doc.y;
    }

    const x = PAGE_MARGIN + col * (cellW + gap);
    const y = rowY;

    doc.roundedRect(x, y, cellW, cellH, 4).fillAndStroke(ROW_SHADE, TRACK);
    doc.rect(x, y, 3, cellH).fill(RULE);
    doc
      .fillColor(MUTED)
      .font("Helvetica")
      .fontSize(7)
      .text(item.label.toUpperCase(), x + 10, y + 9, { width: cellW - 18, characterSpacing: 0.3 });
    doc.fillColor(INK).font("Helvetica-Bold").fontSize(13).text(item.value, x + 10, y + 22, { width: cellW - 18 });

    if (col === cols - 1 || index === section.items.length - 1) doc.y = rowY + cellH + 8;
  });

  doc.x = PAGE_MARGIN;
}

function drawTable(doc: PDFDoc, section: Extract<ReportPdfSection, { kind: "table" }>, contentWidth: number) {
  if (section.title) drawSectionTitle(doc, section.title, contentWidth);

  const columns = section.columns;
  const widths =
    section.widths && section.widths.length === columns.length
      ? section.widths
      : columns.map(() => contentWidth / columns.length);
  const rowH = 17;

  function drawHeaderRow() {
    ensureSpace(doc, rowH + 4);
    const y = doc.y;
    doc.rect(PAGE_MARGIN, y, contentWidth, rowH).fill(INK);
    let x = PAGE_MARGIN;
    doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(7);
    columns.forEach((column, index) => {
      doc.text(column, x + 4, y + 5, { width: widths[index] - 6, height: rowH - 4, ellipsis: true, lineBreak: false });
      x += widths[index];
    });
    doc.y = y + rowH;
    doc.x = PAGE_MARGIN;
  }

  drawHeaderRow();

  if (section.rows.length === 0) {
    ensureSpace(doc, 16);
    doc.fillColor(MUTED).font("Helvetica").fontSize(8).text("No evidence yet.", PAGE_MARGIN, doc.y, { width: contentWidth });
    doc.y += 16;
    return;
  }

  section.rows.forEach((row, rowIndex) => {
    if (doc.y + rowH > doc.page.height - doc.page.margins.bottom) {
      doc.addPage();
      drawHeaderRow();
    }

    const y = doc.y;
    if (rowIndex % 2 === 1) doc.rect(PAGE_MARGIN, y, contentWidth, rowH).fill(ROW_SHADE);

    let x = PAGE_MARGIN;
    doc.fillColor(BODY).font("Helvetica").fontSize(7);
    row.forEach((value, index) => {
      doc.text(value, x + 4, y + 5, { width: widths[index] - 6, height: rowH - 4, ellipsis: true, lineBreak: false });
      x += widths[index];
    });
    doc.y = y + rowH;
  });

  doc.x = PAGE_MARGIN;
  doc.y += 6;
}

function drawPageFooters(doc: PDFDoc, title: string) {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i += 1) {
    doc.switchToPage(i);
    doc
      .fillColor(MUTED)
      .font("Helvetica")
      .fontSize(7)
      .text(`CyberAw3h  ·  ${title}  ·  Page ${i + 1} of ${range.count}`, PAGE_MARGIN, doc.page.height - 26, {
        width: doc.page.width - PAGE_MARGIN * 2,
        height: 14,
        lineBreak: false,
        align: "center"
      });
  }
}

function safeFileBaseName(value: string) {
  return (
    value
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^[.-]+|[.-]+$/g, "")
      .slice(0, 120) || "cyberaw3h-report"
  );
}
