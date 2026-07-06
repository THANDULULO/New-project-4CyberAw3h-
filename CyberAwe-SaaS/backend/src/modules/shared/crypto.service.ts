import { createCipheriv, createDecipheriv, randomBytes } from "crypto";
import { env } from "../../config/env.js";

const ALGORITHM = "aes-256-gcm";
const ENCRYPTED_PREFIX = "enc:v1:";

function keyBuffer(): Buffer {
  return Buffer.from(env.fieldEncryptionKey, "hex");
}

export function encryptField(plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, keyBuffer(), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${ENCRYPTED_PREFIX}${iv.toString("hex")}:${authTag.toString("hex")}:${ciphertext.toString("hex")}`;
}

export function decryptField(value: string): string {
  if (!value.startsWith(ENCRYPTED_PREFIX)) {
    // Legacy plaintext — return as-is (will be re-encrypted on next save)
    return value;
  }
  const parts = value.slice(ENCRYPTED_PREFIX.length).split(":");
  if (parts.length !== 3) return value;
  const [ivHex, authTagHex, ciphertextHex] = parts;
  const iv = Buffer.from(ivHex, "hex");
  const authTag = Buffer.from(authTagHex, "hex");
  const ciphertext = Buffer.from(ciphertextHex, "hex");
  const decipher = createDecipheriv(ALGORITHM, keyBuffer(), iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}
