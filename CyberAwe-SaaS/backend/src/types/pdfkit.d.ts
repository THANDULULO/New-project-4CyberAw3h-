declare module "pdfkit" {
  import type { Readable } from "node:stream";

  type PdfTextOptions = {
    align?: "left" | "center" | "right" | "justify";
    continued?: boolean;
    width?: number;
    height?: number;
    ellipsis?: boolean | string;
    characterSpacing?: number;
    lineBreak?: boolean;
  };

  type PDFPageMargins = { top: number; bottom: number; left: number; right: number };
  type PDFPage = { width: number; height: number; margins: PDFPageMargins };
  type PdfImageOptions = { width?: number; height?: number; fit?: [number, number]; align?: "left" | "center" | "right" };

  interface PDFGradient {
    stop(offset: number, color: string): PDFGradient;
  }

  export default class PDFDocument extends Readable {
    constructor(options?: Record<string, unknown>);
    readonly page: PDFPage;
    x: number;
    y: number;
    fontSize(size: number): this;
    font(name: string): this;
    registerFont(name: string, src: string | Buffer): this;
    image(src: string | Buffer, x?: number, y?: number, options?: PdfImageOptions): this;
    image(src: string | Buffer, options?: PdfImageOptions): this;
    text(text: string, options?: PdfTextOptions): this;
    text(text: string, x?: number, y?: number, options?: PdfTextOptions): this;
    widthOfString(text: string): number;
    moveDown(lines?: number): this;
    addPage(): this;
    end(): this;
    rect(x: number, y: number, width: number, height: number): this;
    roundedRect(x: number, y: number, width: number, height: number, radius: number): this;
    circle(x: number, y: number, radius: number): this;
    moveTo(x: number, y: number): this;
    lineTo(x: number, y: number): this;
    fill(color?: string | PDFGradient): this;
    fillAndStroke(fillColor: string, strokeColor: string): this;
    stroke(color?: string): this;
    fillColor(color: string): this;
    strokeColor(color: string): this;
    lineWidth(width: number): this;
    lineCap(style: "butt" | "round" | "square"): this;
    save(): this;
    restore(): this;
    linearGradient(x1: number, y1: number, x2: number, y2: number): PDFGradient;
    bufferedPageRange(): { start: number; count: number };
    switchToPage(index: number): this;
  }
}
