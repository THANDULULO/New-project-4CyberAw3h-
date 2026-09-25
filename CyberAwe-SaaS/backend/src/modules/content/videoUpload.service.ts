import { randomUUID } from "crypto";
import { mkdirSync } from "fs";
import { unlink } from "fs/promises";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";

// Local-disk storage for educational module videos. Files stream straight to
// disk (multer diskStorage, NOT memoryStorage) because a 2-5 minute video can
// be 20-200MB and must not be buffered in RAM per concurrent upload.
//
// Served back via the /api/uploads/module-videos static mount in app.ts.
// express.static handles HTTP Range requests natively, so seeking/scrubbing
// works without downloading the whole file first.
//
// Same production caveat as tenant logos: Azure Container Apps' filesystem is
// ephemeral and not shared across replicas. Before this runs multi-replica in
// production, move storage to Azure Blob Storage - only this module (the
// storage destination + deleteModuleVideoFile) needs to change; the routes and
// the ContentModule.videoUrl contract stay the same.

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_ROOT = path.resolve(MODULE_DIR, "../../../uploads");
export const MODULE_VIDEOS_DISK_PATH = path.join(UPLOADS_ROOT, "module-videos");
export const MODULE_VIDEOS_URL_PREFIX = "/api/uploads/module-videos";

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm"
};

export const MAX_VIDEO_BYTES = 200 * 1024 * 1024; // 200MB

export class UnsupportedUploadTypeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsupportedUploadTypeError";
  }
}

mkdirSync(MODULE_VIDEOS_DISK_PATH, { recursive: true });

export const moduleVideoUpload = multer({
  storage: multer.diskStorage({
    destination: (_request, _file, callback) => callback(null, MODULE_VIDEOS_DISK_PATH),
    filename: (_request, file, callback) => {
      const ext = ALLOWED_MIME_TO_EXT[file.mimetype] ?? "bin";
      callback(null, `${randomUUID()}.${ext}`);
    }
  }),
  limits: { fileSize: MAX_VIDEO_BYTES, files: 1 },
  fileFilter: (_request, file, callback) => {
    if (!ALLOWED_MIME_TO_EXT[file.mimetype]) {
      callback(new UnsupportedUploadTypeError("Unsupported video type. Upload an MP4 or WebM file."));
      return;
    }
    callback(null, true);
  }
});

export function buildModuleVideoUrl(fileName: string) {
  return `${MODULE_VIDEOS_URL_PREFIX}/${fileName}`;
}

// Only ever deletes files this service wrote (URL under our own prefix).
// path.basename blocks traversal even if a crafted videoUrl reached here.
export async function deleteModuleVideoFile(videoUrl: string | null | undefined) {
  if (!videoUrl || !videoUrl.startsWith(`${MODULE_VIDEOS_URL_PREFIX}/`)) return;

  const fileName = path.basename(videoUrl);
  await unlink(path.join(MODULE_VIDEOS_DISK_PATH, fileName)).catch(() => undefined);
}

export async function deleteUploadedTempFile(filePath: string | undefined) {
  if (!filePath) return;
  await unlink(filePath).catch(() => undefined);
}
