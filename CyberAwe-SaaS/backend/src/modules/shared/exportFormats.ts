import type { Response } from "express";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";

export type ExportFormat = "csv" | "pdf" | "xlsx";

export type TabularExport = {
  title: string;
  fileBaseName: string;
  rows: string[][];
};

const contentTypes: Record<ExportFormat, string> = {
  csv: "text/csv; charset=utf-8",
  pdf: "application/pdf",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
};

export function parseExportFormat(value: unknown): ExportFormat {
  const format = typeof value === "string" ? value.toLowerCase() : "csv";

  if (format === "csv" || format === "pdf" || format === "xlsx") return format;
  return "csv";
}

export function extensionForFormat(format: ExportFormat) {
  return format;
}

export async function renderTabularExport(exportData: TabularExport, format: ExportFormat) {
  if (format === "pdf") return renderPdf(exportData);
  if (format === "xlsx") return renderXlsx(exportData);

  return Buffer.from(toCsv(exportData.rows), "utf8");
}

export async function sendTabularExport(response: Response, exportData: TabularExport, format: ExportFormat) {
  const body = await renderTabularExport(exportData, format);
  const fileName = `${exportData.fileBaseName}.${extensionForFormat(format)}`;

  response.setHeader("Content-Type", contentTypes[format]);
  response.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
  response.send(body);
}

export function toCsv(rows: string[][]) {
  return rows
    .map((row) =>
      row
        .map((value) => {
          const escaped = value.replace(/"/g, '""');
          return /[",\n\r]/.test(escaped) ? `"${escaped}"` : escaped;
        })
        .join(",")
    )
    .join("\n");
}

async function renderPdf({ title, rows }: TabularExport) {
  const document = new PDFDocument({ margin: 36, size: "A4" });
  const chunks: Buffer[] = [];

  document.on("data", (chunk: Buffer) => chunks.push(chunk));

  const finished = new Promise<Buffer>((resolve, reject) => {
    document.on("end", () => resolve(Buffer.concat(chunks)));
    document.on("error", reject);
  });

  document.fontSize(18).text(title);
  document.moveDown();

  rows.forEach((row, index) => {
    if (index > 0 && index % 24 === 0) document.addPage();
    document.fontSize(index === 0 ? 9 : 8).text(row.join(" | "), { width: 520 });
    document.moveDown(0.35);
  });

  document.end();
  return finished;
}

async function renderXlsx({ title, rows }: TabularExport) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "CyberAw3h";
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet(safeWorksheetName(title));
  rows.forEach((row) => worksheet.addRow(row));

  const header = worksheet.getRow(1);
  header.font = { bold: true };
  header.alignment = { vertical: "middle", wrapText: true };

  worksheet.columns.forEach((column) => {
    let maxLength = 12;
    column.eachCell?.((cell) => {
      maxLength = Math.max(maxLength, String(cell.value ?? "").length);
    });
    column.width = Math.min(Math.max(maxLength + 2, 12), 42);
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
}

function safeWorksheetName(value: string) {
  return value.replace(/[\\/*?:[\]]/g, "").slice(0, 31) || "CyberAw3h Export";
}
