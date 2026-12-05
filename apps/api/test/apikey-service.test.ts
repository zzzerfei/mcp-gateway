import { Test } from "@nestjs/testing";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiKeyService } from "../src/auth/apikey.service.ts";
import { CONFIG, loadConfig } from "../src/config.ts";
import type { ApiKeyRecord, DomainUser } from "../src/domain.ts";
import { IdentityRepository } from "../src/repositories/identity-repository.ts";

interface StoredKey extends ApiKeyRecord {
  keyHash: string;
}

const user: DomainUser = {
  id: 7,
  email: "owner@example.com",
  passwordHash: "salt:hash",
  mustChangePassword: false,
  adminRole: "owner",
  toolRole: "admin",
  status: "active",
  createdAt: 1,
  updatedAt: 1,
};

const state = { keys: new Map<number, StoredKey>(), nextId: 1 };

const repo = {
  insertKey: vi.fn(async (input: { keyHash: string; toolRole: string }) => {
    const id = state.nextId++;
    state.keys.set(id, {
      id,
      userId: user.id,
      keyHash: input.keyHash,
      keyPrefix: "mgw_live_abcd",
      name: "test",
      team: "",
      toolRole: input.toolRole,
      profile: "",
      expiresAt: null,
      revoked: false,
      revokedAt: null,
      lastUsedAt: null,
      createdAt: Date.now(),
    });
  }),
  keyByHash: vi.fn(
    async (hash: string) => [...state.keys.values()].find((k) => k.keyHash === hash) ?? null,
  ),
  keyById: vi.fn(async (id: number) => state.keys.get(id) ?? null),
  findUserById: vi.fn(async () => user),
  keysForUser: vi.fn(async () =>
    [...state.keys.values()].map(({ keyHash: _hash, ...record }) => record),
  ),
  revokeKey: vi.fn(async (id: number) => {
    const key = state.keys.get(id);
    if (key) key.revoked = true;
  }),
  setKeyExpiry: vi.fn(async (id: number, expiresAt: number | null) => {
    const key = state.keys.get(id);
    if (key) key.expiresAt = expiresAt;
  }),
  touchKey: vi.fn(async () => {}),
};

describe("ApiKeyService · 签发 / verify / 吊销 / 轮换", () => {
  let service: ApiKeyService;

  beforeEach(async () => {
    state.keys.clear();
    state.nextId = 1;
    vi.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        ApiKeyService,
        { provide: IdentityRepository, useValue: repo },
        { provide: CONFIG, useValue: loadConfig() },
      ],
    }).compile();
    service = module.get(ApiKeyService);
  });

  it("签发只返回一次明文，查询列表不带哈希字段", async () => {
    const issued = await service.issue({
      userId: user.id,
      userName: user.email,
      name: "test",
      toolRole: "admin",
    });
    expect(issued.raw).toMatch(/^mgw_live_/);
    const listed = await service.listForUser(user.id);
    expect(listed).toHaveLength(1);
    expect(listed[0]).not.toHaveProperty("keyHash");
  });

  it("verify 返回绑定登录用户的 caller，60s 内第二次命中缓存不查 hash", async () => {
    const issued = await service.issue({
      userId: user.id,
      userName: user.email,
      name: "test",
      toolRole: "admin",
    });
    const first = await service.verify(issued.raw);
    expect(first).toMatchObject({ keyId: 1, userId: 7, userName: user.email, toolRole: "admin" });
    await service.verify(issued.raw);
    expect(repo.keyByHash).toHaveBeenCalledTimes(1);
    expect(repo.keyById).toHaveBeenCalled();
    expect(await service.verify("mgw_live_wrong")).toBeNull();
  });

  it("吊销立即失效：清掉 authCache 与 hashToId 双缓存", async () => {
    const issued = await service.issue({
      userId: user.id,
      userName: user.email,
      name: "test",
      toolRole: "admin",
    });
    await service.verify(issued.raw);
    expect((await service.revoke(1, "manual"))?.ok).toBe(true);
    expect(await service.verify(issued.raw)).toBeNull();
  });

  it("轮换带宽限期时旧 Key 仍可用；无宽限期时旧 Key 立即失效", async () => {
    const issued = await service.issue({
      userId: user.id,
      userName: user.email,
      name: "test",
      toolRole: "admin",
    });
    const rotated = await service.rotate(1, 60_000);
    expect(rotated?.raw).toMatch(/^mgw_live_/);
    expect(await service.verify(issued.raw)).not.toBeNull();
    expect(await service.verify(rotated!.raw)).not.toBeNull();

    const second = await service.issue({
      userId: user.id,
      userName: user.email,
      name: "test2",
      toolRole: "admin",
    });
    const immediate = await service.rotate(3, 0);
    expect(immediate?.raw).toMatch(/^mgw_live_/);
    expect(await service.verify(second.raw)).toBeNull();
  });
});
