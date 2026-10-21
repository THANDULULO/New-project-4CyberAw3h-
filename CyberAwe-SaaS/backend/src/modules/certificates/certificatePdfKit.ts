import path from "path";
import { fileURLToPath } from "url";
import PDFDocument from "pdfkit";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { LOGO_UPLOADS_DISK_PATH, LOGO_UPLOADS_URL_PREFIX } from "../tenants/logoUpload.service.js";

type PDFDoc = InstanceType<typeof PDFDocument>;

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
// backend/dist/modules/certificates -> backend/assets/fonts (see
// logoUpload.service.ts for why this walks up from the COMPILED path).
const SIGNATURE_FONT_PATH = path.resolve(MODULE_DIR, "../../../assets/fonts/signature-script.woff");

const INK = "#0f172a";
const BODY = "#334155";
const MUTED = "#64748b";
const PAGE_MARGIN = 36;

export type CertificatePdfInput = {
  recipientName: string;
  tenantName: string;
  programmeLabel: string;
  riskScoreAtIssue: number;
  departmentName: string;
  departmentRank: number;
  topNPerDepartment: number;
  riskThresholdUsed: number;
  issuedAt: Date;
  certificateId: string;
  primaryColor: string;
  accentColor: string;
  tenantLogoUrl: string | null;
  signatureUrl: string | null;
  signerName: string;
  signerTitle: string;
  cosignerName: string;
  cosignerTitle: string;
};

export async function renderCertificatePdf(input: CertificatePdfInput): Promise<Buffer> {
  const doc = new PDFDocument({ margin: PAGE_MARGIN, size: "A4", layout: "landscape" });
  const chunks: Buffer[] = [];

  doc.on("data", (chunk: Buffer) => chunks.push(chunk));
  const finished = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  // Best-effort: a missing/unloadable font or image should degrade the
  // certificate's look, never crash issuance for every learner in the batch.
  let hasSignatureFont = false;
  try {
    doc.registerFont("Signature", SIGNATURE_FONT_PATH);
    hasSignatureFont = true;
  } catch (error) {
    logger.warn({ err: error }, "Certificate signature font unavailable; falling back to italic text");
  }

  drawBorder(doc, input.primaryColor, input.accentColor);
  await drawHeader(doc, input);
  drawBody(doc, input);
  await drawSignatures(doc, input, hasSignatureFont);
  drawFooter(doc, input);

  doc.end();
  return finished;
}

function drawBorder(doc: PDFDoc, primaryColor: string, accentColor: string) {
  const outer = 18;
  const inner = 28;
  doc.save();
  doc.lineWidth(3).strokeColor(primaryColor).rect(outer, outer, doc.page.width - outer * 2, doc.page.height - outer * 2).stroke();
  doc.lineWidth(1).strokeColor(accentColor).rect(inner, inner, doc.page.width - inner * 2, doc.page.height - inner * 2).stroke();
  doc.restore();
}

async function drawHeader(doc: PDFDoc, input: CertificatePdfInput) {
  const top = 46;
  const logoBox = 46;

  if (input.tenantLogoUrl) {
    const image = await loadImageBuffer(input.tenantLogoUrl);
    if (image) {
      try {
        doc.image(image, PAGE_MARGIN + 10, top, { fit: [logoBox, logoBox] });
      } catch (error) {
        logger.warn({ err: error, url: input.tenantLogoUrl }, "Could not embed tenant logo on certificate");
      }
    }
  }

  doc
    .fillColor(input.primaryColor)
    .font("Helvetica-Bold")
    .fontSize(10)
    .text("CYBERAW3H", doc.page.width - PAGE_MARGIN - 160, top + 16, { width: 150, align: "right", characterSpacing: 1.5 });

  doc.fillColor(MUTED).font("Helvetica").fontSize(9).text(input.tenantName, PAGE_MARGIN + 10, top + logoBox + 6, {
    width: 220
  });
}

function drawBody(doc: PDFDoc, input: CertificatePdfInput) {
  const contentWidth = doc.page.width - PAGE_MARGIN * 2;

  doc.y = 130;
  doc
    .fillColor(INK)
    .font("Helvetica-Bold")
    .fontSize(30)
    .text("Certificate of Achievement", PAGE_MARGIN, doc.y, { width: contentWidth, align: "center" });

  doc
    .fillColor(input.accentColor)
    .font("Helvetica")
    .fontSize(12)
    .text("Cybersecurity Awareness Programme", PAGE_MARGIN, doc.y + 6, { width: contentWidth, align: "center", characterSpacing: 1 });

  doc.y += 28;
  doc
    .fillColor(MUTED)
    .font("Helvetica")
    .fontSize(11)
    .text("This certifies that", PAGE_MARGIN, doc.y, { width: contentWidth, align: "center" });

  doc.y += 6;
  doc
    .fillColor(INK)
    .font("Helvetica-Bold")
    .fontSize(26)
    .text(input.recipientName, PAGE_MARGIN, doc.y, { width: contentWidth, align: "center" });

  doc.y += 10;
  doc
    .fillColor(BODY)
    .font("Helvetica")
    .fontSize(12)
    .text(
      `has demonstrated outstanding cybersecurity awareness during the ${input.programmeLabel}, ranking #${input.departmentRank} ` +
        `among the top ${input.topNPerDepartment} lowest-risk learners in ${input.departmentName}, with an average ` +
        `risk score of ${input.riskScoreAtIssue}% — below the ${input.riskThresholdUsed}% recognition threshold.`,
      PAGE_MARGIN + 60,
      doc.y,
      { width: contentWidth - 120, align: "center" }
    );

  doc.y += 18;
  doc
    .fillColor(MUTED)
    .font("Helvetica")
    .fontSize(10)
    .text(`Issued ${input.issuedAt.toLocaleDateString("en-ZA", { year: "numeric", month: "long", day: "numeric" })}`, PAGE_MARGIN, doc.y, {
      width: contentWidth,
      align: "center"
    });
}

async function drawSignatures(doc: PDFDoc, input: CertificatePdfInput, hasSignatureFont: boolean) {
  const lineY = doc.page.height - 110;
  const colWidth = 260;
  const leftX = doc.page.width / 2 - colWidth - 30;
  const rightX = doc.page.width / 2 + 30;
  const imageBoxHeight = 34;

  // Left signatory: a real uploaded image when the tenant admin has provided
  // one, else just the line and printed name - still a valid, honest
  // certificate without it.
  if (input.signatureUrl) {
    const image = await loadImageBuffer(input.signatureUrl);
    if (image) {
      try {
        doc.image(image, leftX + colWidth / 2 - 60, lineY - imageBoxHeight - 4, { fit: [120, imageBoxHeight] });
      } catch (error) {
        logger.warn({ err: error, url: input.signatureUrl }, "Could not embed signature image on certificate");
      }
    }
  }
  drawLine(doc, leftX, lineY, colWidth);
  doc.fillColor(INK).font("Helvetica-Bold").fontSize(11).text(input.signerName, leftX, lineY + 6, { width: colWidth, align: "center" });
  doc.fillColor(MUTED).font("Helvetica").fontSize(9).text(input.signerTitle, leftX, lineY + 20, { width: colWidth, align: "center" });

  // Right signatory: no real image on file for this persona, so the name
  // itself is rendered in a script font as the "signature" - exactly how
  // most real digital certificates (Coursera, LinkedIn Learning, etc.)
  // already represent a second signatory, not a fabricated scan. The font
  // size is shrunk to fit on one line - an admin-configurable name can be
  // long, and a script font that wraps to two lines collides with the
  // printed name block below it.
  const signatureFontName = hasSignatureFont ? "Signature" : "Helvetica-Oblique";
  const signatureFontSize = fitFontSize(doc, input.cosignerName, signatureFontName, colWidth - 20, hasSignatureFont ? 26 : 16, 12);
  doc
    .fillColor(INK)
    .font(signatureFontName)
    .fontSize(signatureFontSize)
    .text(input.cosignerName, rightX, lineY - signatureFontSize - 8, {
      width: colWidth,
      height: signatureFontSize + 6,
      lineBreak: false,
      ellipsis: true,
      align: "center"
    });
  drawLine(doc, rightX, lineY, colWidth);
  doc.fillColor(INK).font("Helvetica-Bold").fontSize(11).text(input.cosignerName, rightX, lineY + 6, { width: colWidth, align: "center" });
  doc.fillColor(MUTED).font("Helvetica").fontSize(9).text(input.cosignerTitle, rightX, lineY + 20, { width: colWidth, align: "center" });
}

// Shrinks in 1pt steps until the text fits maxWidth on a single line, down to
// minSize. Used so a long admin-typed co-signer name never wraps onto a
// second line and collides with the elements below it. widthOfString()
// measures at the document's CURRENT font size (pdfkit has no per-call size
// override), so fontSize() must be set before each measurement.
function fitFontSize(doc: PDFDoc, text: string, font: string, maxWidth: number, maxSize: number, minSize: number): number {
  doc.font(font);
  for (let size = maxSize; size > minSize; size -= 1) {
    doc.fontSize(size);
    if (doc.widthOfString(text) <= maxWidth) return size;
  }
  doc.fontSize(minSize);
  return minSize;
}

function drawLine(doc: PDFDoc, x: number, y: number, width: number) {
  doc.save();
  doc.lineWidth(1).strokeColor(MUTED).moveTo(x, y).lineTo(x + width, y).stroke();
  doc.restore();
}

function drawFooter(doc: PDFDoc, input: CertificatePdfInput) {
  // height + lineBreak:false stop pdfkit's auto-pagination from silently
  // adding a second, near-blank page when text this close to the bottom
  // margin would otherwise need to wrap (see reportPdfKit.ts for the same
  // fix - a known pdfkit quirk, not specific to this layout).
  doc
    .fillColor(MUTED)
    .font("Helvetica")
    .fontSize(7)
    .text(`Certificate ID: ${input.certificateId}`, PAGE_MARGIN, doc.page.height - 30, {
      width: doc.page.width - PAGE_MARGIN * 2,
      height: 14,
      lineBreak: false,
      align: "center"
    });
}

// Tenant logos are either a backend-uploaded file (served from local disk)
// or a frontend-bundled static asset (seed data, e.g. "/institutions/ump-logo.png")
// - resolved by URL shape rather than always going over HTTP, since the
// uploaded case is just a local file the backend already has on disk.
async function loadImageBuffer(url: string): Promise<Buffer | null> {
  try {
    if (url.startsWith(LOGO_UPLOADS_URL_PREFIX)) {
      const { readFile } = await import("fs/promises");
      const relative = url.slice(LOGO_UPLOADS_URL_PREFIX.length);
      return await readFile(path.join(LOGO_UPLOADS_DISK_PATH, relative));
    }

    if (url.startsWith("data:")) {
      const base64 = url.split(",")[1];
      return base64 ? Buffer.from(base64, "base64") : null;
    }

    const absoluteUrl = new URL(url, env.frontendUrl).toString();
    const response = await fetch(absoluteUrl);
    if (!response.ok) return null;
    return Buffer.from(await response.arrayBuffer());
  } catch (error) {
    logger.warn({ err: error, url }, "Could not load certificate image asset");
    return null;
  }
}
