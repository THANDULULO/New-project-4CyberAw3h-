import assert from "node:assert/strict";
import { describe, it } from "node:test";
import ExcelJS from "exceljs";
import {
  UnsupportedExportFormatError,
  parseExportFormat,
  renderTabularExport,
  sanitizeSpreadsheetCell,
  toCsv
} from "./exportFormats.js";

describe("exportFormats", () => {
  it("accepts supported formats and rejects unsupported formats", () => {
    assert.equal(parseExportFormat(undefined), "csv");
    assert.equal(parseExportFormat("PDF"), "pdf");
    assert.equal(parseExportFormat(" xlsx "), "xlsx");
    assert.throws(() => parseExportFormat("html"), UnsupportedExportFormatError);
  });

  it("neutralizes spreadsheet formulas in CSV output", () => {
    const csv = toCsv([
      ["Name", "Value"],
      ["Display name", "=HYPERLINK(\"https://attacker.example\")"],
      ["Department", "+SUM(A1:A2)"],
      ["Risk delta", "-10"],
      ["Handle", "@finance"]
    ]);

    assert.match(csv, /"'=HYPERLINK\(""https:\/\/attacker\.example""\)"/);
    assert.match(csv, /'\+SUM\(A1:A2\)/);
    assert.match(csv, /'-10/);
    assert.match(csv, /'@finance/);
  });

  it("neutralizes spreadsheet formulas in XLSX cells", async () => {
    const workbook = new ExcelJS.Workbook();
    const buffer = await renderTabularExport(
      {
        title: "Formula Safety",
        fileBaseName: "formula-safety",
        rows: [
          ["Value"],
          ["=cmd|' /C calc'!A0"],
          ["Normal text"]
        ]
      },
      "xlsx"
    );

    await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]);
    const worksheet = workbook.worksheets[0];

    assert.equal(worksheet.getCell("A2").value, "'=cmd|' /C calc'!A0");
    assert.equal(worksheet.getCell("A3").value, "Normal text");
  });

  it("sanitizes null bytes without altering safe values", () => {
    assert.equal(sanitizeSpreadsheetCell("Safe value"), "Safe value");
    assert.equal(sanitizeSpreadsheetCell("\0=unsafe"), "'=unsafe");
  });
});
