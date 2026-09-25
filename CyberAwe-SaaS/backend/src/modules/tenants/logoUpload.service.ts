import { randomUUID } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

// Local-disk implementation for dev/local testing. Files are written under
// backend/uploads/tenant-logos and served back via the /api/uploads static
// mount in app.ts, so the returned URL works unchanged in both the Vite dev
// proxy and the production nginx /api/ proxy_pass — no separate host/CDN
// config needed.
//
// This is NOT durable in a horizontally-scaled or ephemeral-filesystem
// deployment (Azure Container Apps instances don't share disk and can be
// recycled). Before this goes to production, swap the two functions below
// for an Azure Blob Storage implementation (@azure/storage-blob) behind the
// same saveTenantLogo(buffer, mimeType, tenantId) signature - nothing above
// this module (the route handlers) needs to change.

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_ROOT = path.resolve(MODULE_DIR, "../../../uploads");
const LOGOS_DIR = path.join(UPLOADS_ROOT, "tenant-logos");
export const LOGO_UPLOADS_URL_PREFIX = "/api/uploads/tenant-logos";
export const LOGO_UPLOADS_DISK_PATH = LOGOS_DIR;

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp"
};

export const ALLOWED_LOGO_MIME_TYPES = Object.keys(ALLOWED_MIME_TO_EXT);
export const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2MB

export class UnsupportedLogoTypeError extends Error {}

export async function saveTenantLogo(buffer: Buffer, mimeType: string, tenantId: string) {
  const ext = ALLOWED_MIME_TO_EXT[mimeType];
  if (!ext) {
    throw new UnsupportedLogoTypeError(
      `Unsupported logo file type "${mimeType}". Upload a PNG, JPEG, or WebP image.`
    );
  }

  const tenantDir = path.join(LOGOS_DIR, tenantId);
  await mkdir(tenantDir, { recursive: true });

  const fileName = `${randomUUID()}.${ext}`;
  await writeFile(path.join(tenantDir, fileName), buffer);

  return { url: `${LOGO_UPLOADS_URL_PREFIX}/${tenantId}/${fileName}` };
}
