import { Test } from "@nestjs/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthService } from "../src/auth/auth.service.ts";
import { hashPassword, newSalt } from "../src/auth/crypto.ts";
import { CONFIG, loadConfig } from "../src/config.ts";
import type { DomainUser } from "../src/domain.ts";
import { IdentityRepository } from "../src/repositories/identity-repository.ts";

const salt = newSalt();
// Stored shape: <iterations>:<salt>:<hash> so the cost is part of the record.
const passwordRecord = (password: string) => `1000:${salt}:${hashPassword(password, salt, 1000)}`;
const user: DomainUser = {
  id: 1,
  email: "owner@example.com",
  passwordHash: passwordRecord("temporary-password"),
  mustChangePassword: true,
  adminRole: "owner",
  toolRole: "admin",
  kind: "human",
  isDemo: false,
  status: "active",
  createdAt: 1,
  updatedAt: 1,
};

const codeState = { codeHash: "", expiresAt: 0, attempts: 0, used: false };
const repo = {
  findUserByEmail: vi.fn(async () => user),
  findUserById: vi.fn(async () => user),
  insertEmailCode: vi.fn(async (_email: string, hash: string, expiresAt: number) => {
    codeState.codeHash = hash;
    codeState.expiresAt = expiresAt;
    codeState.used = false;
    codeState.attempts = 0;
  }),
  latestEmailCode: vi.fn(async () => ({ ...codeState })),
  markEmailCodeUsed: vi.fn(async () => {
    codeState.used = true;
  }),
  incEmailCodeAttempts: vi.fn(async () => {
    codeState.attempts++;
  }),
  updatePassword: vi.fn(async (_id: number, hash: string, mustChange: boolean) => {
    user.passwordHash = hash;
    user.mustChangePassword = mustChange;
  }),
};

describe("AuthService · 验证码与密码登录", () => {
  let service: AuthService;

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-05T10:00:00Z"));
    codeState.codeHash = "";
    codeState.expiresAt = 0;
    codeState.attempts = 0;
    codeState.used = false;
    user.mustChangePassword = true;
    user.passwordHash = passwordRecord("temporary-password");
    vi.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: IdentityRepository, useValue: repo },
        { provide: CONFIG, useValue: loadConfig() },
      ],
    }).compile();
    service = module.get(AuthService);
  });

  afterEach(() => vi.useRealTimers());

  it("错误码被拒，正确码登录成功并拿到可验证的 JWT", async () => {
    const sent = await service.sendCode("owner@example.com");
    expect(sent.ok).toBe(true);
    if (!sent.ok) return;
    expect(await service.loginWithCode("owner@example.com", "000000")).toMatchObject({ ok: false });

    const devCode = sent.value.devCode ?? "";
    const logged = await service.loginWithCode("owner@example.com", devCode);
    expect(logged.ok).toBe(true);
    if (!logged.ok) return;
    expect(logged.value.token).toBeTruthy();
    expect((await service.verifyToken(logged.value.token))?.email).toBe("owner@example.com");
  });

  it("验证码 5 分钟过期且只能使用一次", async () => {
    const sent = await service.sendCode("owner@example.com");
    if (!sent.ok) return;
    vi.setSystemTime(Date.now() + 5 * 60_000 + 1);
    expect(await service.loginWithCode("owner@example.com", devCodeFor(sent))).toMatchObject({
      ok: false,
      reason: "expired",
    });

    vi.setSystemTime(new Date("2026-12-05T10:00:00Z"));
    await service.sendCode("owner@example.com");
    const second = await service.sendCode("owner@example.com");
    if (!second.ok) return;
    const secondCode = second.value.devCode ?? "";
    expect((await service.loginWithCode("owner@example.com", secondCode)).ok).toBe(true);
    expect(await service.loginWithCode("owner@example.com", secondCode)).toMatchObject({
      ok: false,
    });
  });

  it("密码登录校验哈希；首登强制改密后旧密码失效、新密码可用", async () => {
    expect((await service.loginWithPassword("owner@example.com", "wrong")).ok).toBe(false);
    const logged = await service.loginWithPassword("owner@example.com", "temporary-password");
    expect(logged.ok).toBe(true);

    const changed = await service.changePassword(1, "temporary-password", "brand-new-password");
    expect(changed.ok).toBe(true);
    expect((await service.loginWithPassword("owner@example.com", "temporary-password")).ok).toBe(
      false,
    );
    expect((await service.loginWithPassword("owner@example.com", "brand-new-password")).ok).toBe(
      true,
    );
  });
});

function devCodeFor(result: { value: { devCode?: string } }): string {
  return result.value.devCode ?? "";
}
