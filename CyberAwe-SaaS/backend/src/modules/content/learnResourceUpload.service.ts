import { randomUUID } from "crypto";
import { mkdirSync } from "fs";
import { unlink } from "fs/promises";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import { UnsupportedUploadTypeError } from "./videoUpload.service.js";

// Local-disk storage for PDFs and slide decks attached to Learn folders. Same
// single-replica caveat as module videos (see videoUpload.service.ts): move to
// object storage before running more than one server.
//
// The stored name is a random UUID plus a lowercased extension we choose from a
// fixed allow-list - never the uploader's file name - so nothing they send can
// end up as a path or an unexpected file type on disk.

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_ROOT = path.resolve(MODULE_DIR, "../../../uploads");
export const LEARN_RESOURCES_DISK_PATH = path.join(UPLOADS_ROOT, "learn-resources");
export const LEARN_RESOURCES_URL_PREFIX = "/api/uploads/learn-resources";

export const MAX_RESOURCE_BYTES = 50 * 1024 * 1024; // 50MB

type ResourceKind = "PDF" | "SLIDES";

const ALLOWED_BY_EXTENSION: Record<string, { kind: ResourceKind; mimeTypes: string[] }> = {
  ".pdf": { kind: "PDF", mimeTypes: ["application/pdf"] },
  ".pptx": {
    kind: "SLIDES",
    mimeTypes: ["application/vnd.openxmlformats-officedocument.presentationml.presentation"]
  },
  ".ppt": { kind: "SLIDES", mimeTypes: ["application/vnd.ms-powerpoint"] }
};

// Some browsers/OSes send generic octet-stream for Office files; the extension
// allow-list is what actually gates the upload.
const GENERIC_MIME = "application/octet-stream";

mkdirSync(LEARN_RESOURCES_DISK_PATH, { recursive: true });

export function resourceKindForFileName(fileName: string): ResourceKind | null {
  return ALLOWED_BY_EXTENSION[path.extname(fileName).toLowerCase()]?.kind ?? null;
}

export const learnResourceUpload = multer({
  storage: multer.diskStorage({
    destination: (_request, _file, callback) => callback(null, LEARN_RESOURCES_DISK_PATH),
    filename: (_request, file, callback) => {
      const ext = path.extname(file.originalname).toLowerCase();
      callback(null, `${randomUUID()}${ALLOWED_BY_EXTENSION[ext] ? ext : ".bin"}`);
    }
  }),
  limits: { fileSize: MAX_RESOURCE_BYTES, files: 1 },
  fileFilter: (_request, file, callback) => {
    const allowed = ALLOWED_BY_EXTENSION[path.extname(file.originalname).toLowerCase()];
    const mimeOk = allowed && (allowed.mimeTypes.includes(file.mimetype) || file.mimetype === GENERIC_MIME);

    if (!allowed || !mimeOk) {
      callback(new UnsupportedUploadTypeError("Unsupported file. Upload a PDF, PPT or PPTX file."));
      return;
    }
    callback(null, true);
  }
});

// multer decodes multipart file names as latin1, which garbles non-ASCII names
// ("Café.pdf"); re-decode so the display name is what the uploader saw.
export function readableFileName(originalName: string) {
  return Buffer.from(originalName, "latin1").toString("utf8");
}

export function buildLearnResourceUrl(storedFileName: string) {
  return `${LEARN_RESOURCES_URL_PREFIX}/${storedFileName}`;
}

// Only deletes files this service wrote; basename blocks traversal.
export async function deleteLearnResourceFile(url: string | null | undefined) {
  if (!url || !url.startsWith(`${LEARN_RESOURCES_URL_PREFIX}/`)) return;
  await unlink(path.join(LEARN_RESOURCES_DISK_PATH, path.basename(url))).catch(() => undefined);
}

export async function deleteUploadedResourceTempFile(filePath: string | undefined) {
  if (!filePath) return;
  await unlink(filePath).catch(() => undefined);
}
