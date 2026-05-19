declare module "pdfkit" {
  import type { Readable } from "node:stream";

  type PdfTextOptions = {
    align?: "left" | "center" | "right" | "justify";
    continued?: boolean;
    width?: number;
  };

  export default class PDFDocument extends Readable {
    constructor(options?: Record<string, unknown>);
    fontSize(size: number): this;
    text(text: string, options?: PdfTextOptions): this;
    text(text: string, x?: number, y?: number, options?: PdfTextOptions): this;
    moveDown(lines?: number): this;
    addPage(): this;
    end(): this;
  }
}
