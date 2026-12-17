import "server-only";
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";

const KEY_LENGTH = 64;
const COST = 16_384;
const BLOCK_SIZE = 8;
const PARALLELIZATION = 1;
const MAX_MEMORY = 64 * 1024 * 1024;
const MIN_PASSWORD_LENGTH = 6;

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, KEY_LENGTH, { N: COST, r: BLOCK_SIZE, p: PARALLELIZATION, maxmem: MAX_MEMORY }, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashEventPassword(password: string): Promise<string> {
  if (password.length < MIN_PASSWORD_LENGTH || Buffer.byteLength(password, "utf8") > 1024) {
    throw new Error("Password must be at least 6 characters and no more than 1024 UTF-8 bytes");
  }
  const salt = randomBytes(16);
  const derived = await deriveKey(password, salt);
  return `scrypt$${COST}$${BLOCK_SIZE}$${PARALLELIZATION}$${salt.toString("base64url")}$${derived.toString("base64url")}`;
}

export async function verifyEventPassword(password: string, encoded: string): Promise<boolean> {
  try {
    const [algorithm, nText, rText, pText, saltText, hashText, ...extra] = encoded.split("$");
    if (algorithm !== "scrypt" || extra.length || !nText || !rText || !pText || !saltText || !hashText) return false;
    if (Number(nText) !== COST || Number(rText) !== BLOCK_SIZE || Number(pText) !== PARALLELIZATION) return false;
    if (Buffer.byteLength(password, "utf8") > 1024) return false;
    const salt = Buffer.from(saltText, "base64url");
    const expected = Buffer.from(hashText, "base64url");
    if (salt.length !== 16 || expected.length !== KEY_LENGTH) return false;
    const actual = await deriveKey(password, salt);
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}
