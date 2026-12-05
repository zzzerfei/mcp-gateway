import {
  createCipheriv,
  createDecipheriv,
  createHash,
  pbkdf2Sync,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";

// Pure cryptographic primitives. Node's crypto keeps the key material inside
// this module; every caller gets hashes or ciphertext, never a shared secret.
export function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

export function generateApiKey(): { raw: string; hash: string; prefix: string } {
  const raw = `mgw_live_${randomBytes(24).toString("base64url")}`;
  return { raw, hash: sha256(raw), prefix: raw.slice(0, 16) };
}

export function generateEmailCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function hashEmailCode(code: string): string {
  return sha256(code);
}

export function newSalt(): string {
  return randomBytes(16).toString("hex");
}

// PBKDF2 with an explicit iteration count keeps the cost tunable. Tests pass
// 1000 to stay fast; the service uses the default (120k).
export function hashPassword(password: string, salt: string, iterations = 120_000): string {
  return pbkdf2Sync(password, salt, iterations, 32, "sha256").toString("hex");
}

export function verifyPassword(
  password: string,
  salt: string,
  stored: string,
  iterations = 120_000,
): boolean {
  return safeEqual(hashPassword(password, salt, iterations), stored);
}

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function masterKey(secret: string): Buffer {
  return /^[0-9a-fA-F]{64}$/.test(secret)
    ? Buffer.from(secret, "hex")
    : createHash("sha256").update(secret).digest();
}

export function encryptJson(secret: string, value: unknown): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", masterKey(secret), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64");
}

export function decryptJson<T>(secret: string, payload: string): T {
  const buffer = Buffer.from(payload, "base64");
  if (buffer.length < 28) throw new Error("密文格式非法");
  const decipher = createDecipheriv("aes-256-gcm", masterKey(secret), buffer.subarray(0, 12));
  decipher.setAuthTag(buffer.subarray(12, 28));
  try {
    return JSON.parse(
      Buffer.concat([decipher.update(buffer.subarray(28)), decipher.final()]).toString("utf8"),
    ) as T;
  } catch {
    throw new Error("凭据解密失败：主密钥可能不匹配或密文损坏");
  }
}
