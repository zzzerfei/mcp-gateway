import { describe, expect, it } from "vitest";
import {
  decryptJson,
  encryptJson,
  generateApiKey,
  generateEmailCode,
  hashEmailCode,
  hashPassword,
  newSalt,
  safeEqual,
  sha256,
  verifyPassword,
} from "./crypto.ts";

describe("crypto · 哈希与密钥", () => {
  it("sha256 产出已知的 64 位 hex（独立已知值）", () => {
    expect(sha256("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("API Key 明文带 mgw_live_ 前缀，库里只存哈希，前缀可识别", () => {
    const { raw, hash, prefix } = generateApiKey();
    expect(raw).toMatch(/^mgw_live_[A-Za-z0-9_-]{32}$/);
    expect(hash).toBe(sha256(raw));
    expect(prefix).toBe(raw.slice(0, 16));
    expect(hash).not.toContain(raw);
  });

  it("验证码是 6 位数字，存储为哈希", () => {
    const code = generateEmailCode();
    expect(code).toMatch(/^\d{6}$/);
    expect(hashEmailCode(code)).toBe(sha256(code));
  });

  it("PBKDF2 密码哈希：同盐同密码可验证，错密码/错盐不通过，明文不入哈希", () => {
    const salt = newSalt();
    const stored = hashPassword("correct horse", salt, 1000);
    expect(stored).not.toContain("correct horse");
    expect(verifyPassword("correct horse", salt, stored, 1000)).toBe(true);
    expect(verifyPassword("wrong horse", salt, stored, 1000)).toBe(false);
    expect(verifyPassword("correct horse", newSalt(), stored, 1000)).toBe(false);
  });

  it("safeEqual 拒绝不同长度，恒定时间比较相同内容", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abcd")).toBe(false);
    expect(safeEqual("abc", "abd")).toBe(false);
  });

  it("上游凭据 AES-GCM 加解密往返，错误主密钥显式失败", () => {
    const payload = { Authorization: "Bearer sk-123" };
    const encrypted = encryptJson("master-key", payload);
    expect(encrypted).not.toContain("sk-123");
    expect(decryptJson("master-key", encrypted)).toEqual(payload);
    expect(() => decryptJson("other-key", encrypted)).toThrow(/解密失败/);
  });
});
