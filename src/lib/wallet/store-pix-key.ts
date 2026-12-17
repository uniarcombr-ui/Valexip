import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";

/**
 * Resolve the configured secret to an AES-256 key.
 *
 * Backward compatibility:
 * - 64 hexadecimal characters are decoded as 32 raw bytes (existing format).
 * - Base64 is accepted only when it decodes to exactly 32 bytes (existing format).
 * - A 32-byte UTF-8 secret is accepted as raw bytes.
 * - Any other non-empty secret is deterministically SHA-256-derived to 32 bytes.
 *
 * This avoids rejecting valid high-entropy secrets merely because they were
 * generated in a different textual format. Existing valid hex/base64 keys keep
 * their exact bytes, so previously encrypted Pix keys remain decryptable.
 */
function encryptionKey() {
  const raw = process.env.STORE_PIX_KEY_ENCRYPTION_KEY?.trim();
  if (!raw) throw new Error("STORE_PIX_KEY_ENCRYPTION_KEY_MISSING");

  if (/^[0-9a-f]{64}$/i.test(raw)) {
    return Buffer.from(raw, "hex");
  }

  const base64 = Buffer.from(raw, "base64");
  if (base64.length === 32 && base64.toString("base64").replace(/=+$/, "") === raw.replace(/=+$/, "")) {
    return base64;
  }

  const utf8 = Buffer.from(raw, "utf8");
  if (utf8.length === 32) return utf8;

  return createHash("sha256").update(raw, "utf8").digest();
}

/** Authenticated encryption for stored Pix keys. Never log plaintext or ciphertext. */
export function encryptStorePixKey(value: string) {
  const plaintext = value.trim();
  if (!plaintext) throw new Error("STORE_PIX_KEY_EMPTY");
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, encrypted].map((part) => part.toString("base64url")).join(".");
}

export function decryptStorePixKey(payload: string) {
  const parts = payload.split(".");
  if (parts.length !== 3) throw new Error("STORE_PIX_KEY_CIPHERTEXT_INVALID");
  const [iv, tag, encrypted] = parts.map((part) => Buffer.from(part, "base64url"));
  if (iv.length !== 12 || tag.length !== 16 || encrypted.length === 0) {
    throw new Error("STORE_PIX_KEY_CIPHERTEXT_INVALID");
  }
  const decipher = createDecipheriv(ALGORITHM, encryptionKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}
