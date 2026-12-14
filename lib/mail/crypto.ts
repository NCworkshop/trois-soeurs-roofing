import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const IV_BYTES = 12;
const TAG_BYTES = 16;

/**
 * 32-byte AES key from EMAIL_ENCRYPTION_KEY.
 * A 64-char hex string or a base64 string that decodes to 32 bytes is used as-is.
 * Any other non-empty string is hashed with SHA-256.
 */
export function encryptionKey(secret: string): Buffer {
  const trimmed = secret.trim();

  if (!trimmed) {
    throw new Error("EMAIL_ENCRYPTION_KEY est requis.");
  }

  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, "hex");
  }

  const decoded = Buffer.from(trimmed, "base64");
  const canonical = decoded.toString("base64").replace(/=+$/, "");

  if (decoded.length === 32 && canonical === trimmed.replace(/=+$/, "")) {
    return decoded;
  }

  return createHash("sha256").update(trimmed, "utf8").digest();
}

/** AES-256-GCM. The result is base64(iv | tag | ciphertext). The plaintext is not part of any error. */
export function encryptSecret(plain: string, secret: string): string {
  const key = encryptionKey(secret);
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return Buffer.concat([iv, tag, ciphertext]).toString("base64");
}

export function decryptSecret(payload: string, secret: string): string {
  const key = encryptionKey(secret);
  const data = Buffer.from(payload, "base64");

  if (data.length < IV_BYTES + TAG_BYTES) {
    throw new Error("Secret illisible.");
  }

  const iv = data.subarray(0, IV_BYTES);
  const tag = data.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
  const ciphertext = data.subarray(IV_BYTES + TAG_BYTES);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);

  try {
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  } catch {
    throw new Error("Secret illisible.");
  }
}
