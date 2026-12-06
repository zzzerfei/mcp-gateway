import { Test } from "@nestjs/testing";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiKeyService } from "../src/auth/apikey.service.ts";
import type { TokenPayload } from "../src/auth/auth.service.ts";
import { CONFIG, loadConfig } from "../src/config.ts";
import type { ApiKeyRecord, ApiKeyWithOwner, DomainUser } from "../src/domain.ts";
import { IdentityRepository } from "../src/repositories/identity-repository.ts";
import { RegistryRepository } from "../src/repositories/registry-repository.ts";

interface StoredKey extends ApiKeyRecord {
  keyHash: string;
}

const ownerUser: DomainUser = {
  id: 7,
  email: "owner@example.com",
  passwordHash: "",
  mustChangePassword: false,
  adminRole: "owner",
  toolRole: "admin",
  kind: "human",
  isDemo: false,
  status: "active",
  createdAt: 1,
  updatedAt: 1,
};
const adminUser: DomainUser = {
  ...ownerUser,
  id: 8,
  email: "admin@example.com",
  adminRole: "admin",
};
const viewerUser: DomainUser = {
  ...ownerUser,
  id: 9,
  email: "viewer@example.com",
  adminRole: "viewer",
  toolRole: "restricted",
};
const inactiveUser: DomainUser = {
  ...ownerUser,
  id: 10,
  email: "gone@example.com",
  adminRole: "viewer",
  status: "disabled",
};

function actor(user: DomainUser): TokenPayload {
  return {
    sub: user.id,
    email: user.email,
    adminRole: user.adminRole,
    toolRole: user.toolRole,
    mustChangePassword: false,
    kind: "access",
  };
}

const ownerActor = actor(ownerUser);
const adminActor = actor(adminUser);
const viewerActor = actor(viewerUser);

const state = {
  users: new Map<number, DomainUser>([
    [ownerUser.id, ownerUser],
    [adminUser.id, adminUser],
    [viewerUser.id, viewerUser],
    [inactiveUser.id, inactiveUser],
  ]),
  roles: new Set(["admin", "support", "intern", "restricted"]),
  keys: new Map<number, StoredKey>(),
  nextId: 1,
};

function stripHash(row: StoredKey): ApiKeyRecord {
  const { keyHash: _hash, ...record } = row;
  return record;
}

const repo = {
  insertKey: vi.fn(
    async (input: {
      userId: number;
      keyHash: string;
      keyPrefix: string;
      name: string;
      toolRole: string;
      expiresAt: number | null;
    }) => {
      const id = state.nextId++;
      state.keys.set(id, {
        id,
        userId: input.userId,
        keyHash: input.keyHash,
        keyPrefix: input.keyPrefix,
        name: input.name,
        team: "",
        toolRole: input.toolRole,
        profile: "",
        expiresAt: input.expiresAt,
        revoked: false,
        revokedAt: null,
        lastUsedAt: null,
        createdAt: Date.now(),
      });
      return id;
    },
  ),
  keyByHash: vi.fn(async (hash: string) => {
    const found = [...state.keys.values()].find((key) => key.keyHash === hash);
    return found ?? null;
  }),
  keyById: vi.fn(async (id: number) => state.keys.get(id) ?? null),
  keyWithOwnerById: vi.fn(async (id: number): Promise<ApiKeyWithOwner | null> => {
    const row = state.keys.get(id);
    if (!row) return null;
    const user = state.users.get(row.userId);
    return {
      key: stripHash(row),
      userEmail: user?.email ?? "",
      userAdminRole: user?.adminRole ?? "",
    };
  }),
  keysForUser: vi.fn(async (userId: number) =>
    [...state.keys.values()].filter((key) => key.userId === userId).map((key) => stripHash(key)),
  ),
  listKeysWithOwner: vi.fn(
    async (): Promise<ApiKeyWithOwner[]> =>
      [...state.keys.values()].map((row) => ({
        key: stripHash(row),
        userEmail: state.users.get(row.userId)?.email ?? "",
        userAdminRole: state.users.get(row.userId)?.adminRole ?? "",
      })),
  ),
  findUserById: vi.fn(async (id: number) => state.users.get(id) ?? null),
  revokeKey: vi.fn(async (id: number) => {
    const key = state.keys.get(id);
    if (key) {
      key.revoked = true;
      key.revokedAt = Date.now();
    }
  }),
  setKeyExpiry: vi.fn(async (id: number, expiresAt: number | null) => {
    const key = state.keys.get(id);
    if (key) key.expiresAt = expiresAt;
  }),
  touchKey: vi.fn(async () => {}),
};

const registryRepo = {
  roleExists: vi.fn(async (name: string) => state.roles.has(name)),
};

describe("ApiKeyService · 签发权限与 toolRole 授予规则", () => {
  let service: ApiKeyService;

  beforeEach(async () => {
    state.keys.clear();
    state.nextId = 1;
    state.users.set(inactiveUser.id, { ...inactiveUser, status: "disabled" });
    vi.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        ApiKeyService,
        { provide: IdentityRepository, useValue: repo },
        { provide: RegistryRepository, useValue: registryRepo },
        { provide: CONFIG, useValue: loadConfig() },
      ],
    }).compile();
    service = module.get(ApiKeyService);
  });

  it("owner 签发默认给自己：明文只返回一次，列表不含哈希", async () => {
    const issued = await service.issueKey(ownerActor, { name: "mine", toolRole: "restricted" });
    expect(issued.ok).toBe(true);
    if (!issued.ok) return;
    expect(issued.value.raw).toMatch(/^mgw_live_/);
    expect(issued.value.key).toMatchObject({ userId: ownerUser.id, toolRole: "restricted" });

    const listed = await service.listKeys(ownerActor);
    expect(listed.ok).toBe(true);
    if (!listed.ok) return;
    expect(listed.value).toHaveLength(1);
    expect(listed.value[0]).not.toHaveProperty("keyHash");
    expect(listed.value[0]).toMatchObject({ userEmail: ownerUser.email, canManage: true });
  });

  it("viewer 不能签发，且不会写任何 Key", async () => {
    const result = await service.issueKey(viewerActor, { name: "nope", toolRole: "restricted" });
    expect(result).toEqual({ ok: false, reason: "forbidden" });
    expect(repo.insertKey).not.toHaveBeenCalled();
  });

  it("admin 不能授予 admin toolRole；owner 可以", async () => {
    expect(await service.issueKey(adminActor, { name: "a", toolRole: "admin" })).toEqual({
      ok: false,
      reason: "forbidden",
    });
    const granted = await service.issueKey(adminActor, { name: "a", toolRole: "support" });
    expect(granted.ok).toBe(true);
    const escalated = await service.issueKey(ownerActor, { name: "o", toolRole: "admin" });
    expect(escalated.ok).toBe(true);
  });

  it("目标用户不存在 404、已停用 409、toolRole 不存在 400", async () => {
    expect(
      await service.issueKey(ownerActor, { userId: 999, name: "x", toolRole: "intern" }),
    ).toEqual({ ok: false, reason: "not_found" });
    expect(
      await service.issueKey(ownerActor, {
        userId: inactiveUser.id,
        name: "x",
        toolRole: "intern",
      }),
    ).toEqual({ ok: false, reason: "conflict" });
    expect(await service.issueKey(ownerActor, { name: "x", toolRole: "ghost" })).toEqual({
      ok: false,
      reason: "invalid",
    });
  });
});

describe("ApiKeyService · 可见性与归属", () => {
  let service: ApiKeyService;

  beforeEach(async () => {
    state.keys.clear();
    state.nextId = 1;
    state.users.set(inactiveUser.id, { ...inactiveUser, status: "disabled" });
    vi.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        ApiKeyService,
        { provide: IdentityRepository, useValue: repo },
        { provide: RegistryRepository, useValue: registryRepo },
        { provide: CONFIG, useValue: loadConfig() },
      ],
    }).compile();
    service = module.get(ApiKeyService);
  });

  async function keyFor(user: DomainUser): Promise<number> {
    const issued = await service.issueKey(ownerActor, {
      userId: user.id,
      name: `key-${user.id}`,
      toolRole: "restricted",
    });
    if (!issued.ok) throw new Error("fixture issuance failed");
    return issued.value.key.id;
  }

  it("owner 看到全部且都能管理；admin 看全部但 owner 的 Key 只读；viewer 只看自己", async () => {
    const ownerKeyId = await keyFor(ownerUser);
    const viewerKeyId = await keyFor(viewerUser);

    const ownerView = await service.listKeys(ownerActor);
    if (!ownerView.ok) throw new Error("list failed");
    expect(ownerView.value.map((key) => key.id).sort()).toEqual([ownerKeyId, viewerKeyId].sort());
    expect(ownerView.value.every((key) => key.canManage)).toBe(true);

    const adminView = await service.listKeys(adminActor);
    if (!adminView.ok) throw new Error("list failed");
    expect(adminView.value.find((key) => key.id === ownerKeyId)?.canManage).toBe(false);
    expect(adminView.value.find((key) => key.id === viewerKeyId)?.canManage).toBe(true);

    const viewerView = await service.listKeys(viewerActor);
    if (!viewerView.ok) throw new Error("list failed");
    expect(viewerView.value.map((key) => key.id)).toEqual([viewerKeyId]);
    expect(viewerView.value[0].canManage).toBe(true);
  });

  it("撤销归属：owner 任意，admin 不能动 owner 的，viewer 只能动自己的", async () => {
    const ownerKeyId = await keyFor(ownerUser);
    const viewerKeyId = await keyFor(viewerUser);

    expect(await service.revokeKey(viewerActor, ownerKeyId, "manual")).toEqual({
      ok: false,
      reason: "forbidden",
    });
    expect(await service.revokeKey(adminActor, ownerKeyId, "manual")).toEqual({
      ok: false,
      reason: "forbidden",
    });
    expect((await service.revokeKey(viewerActor, viewerKeyId, "manual")).ok).toBe(true);
    expect((await service.revokeKey(adminActor, viewerKeyId, "manual")).ok).toBe(true);
    expect((await service.revokeKey(ownerActor, 999, "manual")).ok).toBe(false);
  });

  it("轮换归属：viewer 403，admin 不能动 owner 的，owner 任意", async () => {
    const ownerKeyId = await keyFor(ownerUser);
    const viewerKeyId = await keyFor(viewerUser);

    expect(await service.rotateKey(viewerActor, viewerKeyId, 0)).toEqual({
      ok: false,
      reason: "forbidden",
    });
    expect(await service.rotateKey(adminActor, ownerKeyId, 0)).toEqual({
      ok: false,
      reason: "forbidden",
    });
    const rotated = await service.rotateKey(adminActor, viewerKeyId, 0);
    expect(rotated.ok).toBe(true);
    if (rotated.ok) expect(rotated.value.key.toolRole).toBe("restricted");
    expect(await service.rotateKey(ownerActor, 999, 0)).toEqual({ ok: false, reason: "not_found" });
  });
});

describe("ApiKeyService · verify 与缓存失效", () => {
  let service: ApiKeyService;

  beforeEach(async () => {
    state.keys.clear();
    state.nextId = 1;
    state.users.set(inactiveUser.id, { ...inactiveUser, status: "disabled" });
    state.users.set(viewerUser.id, { ...viewerUser, status: "active" });
    vi.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        ApiKeyService,
        { provide: IdentityRepository, useValue: repo },
        { provide: RegistryRepository, useValue: registryRepo },
        { provide: CONFIG, useValue: loadConfig() },
      ],
    }).compile();
    service = module.get(ApiKeyService);
  });

  async function issueForViewer(name: string): Promise<string> {
    const issued = await service.issueKey(ownerActor, {
      userId: viewerUser.id,
      name,
      toolRole: "restricted",
    });
    if (!issued.ok) throw new Error("fixture issuance failed");
    return issued.value.raw;
  }

  it("verify 首次查库，60s 内第二次命中缓存", async () => {
    const raw = await issueForViewer("verify");
    const first = await service.verify(raw);
    expect(first).toMatchObject({ userId: viewerUser.id, userName: viewerUser.email });
    await service.verify(raw);
    expect(repo.keyByHash).toHaveBeenCalledTimes(1);
  });

  it("invalidateForUser 清掉该用户所有 Key 的缓存，其他用户的缓存保留", async () => {
    const raw = await issueForViewer("cache-a");
    const secondRaw = await issueForViewer("cache-b");
    const ownerIssued = await service.issueKey(ownerActor, {
      name: "owner-cache",
      toolRole: "restricted",
    });
    if (!ownerIssued.ok) throw new Error("fixture issuance failed");

    await service.verify(raw);
    await service.verify(secondRaw);
    await service.verify(ownerIssued.value.raw);
    expect(repo.keyByHash).toHaveBeenCalledTimes(3);

    await service.invalidateForUser(viewerUser.id);
    await service.verify(raw);
    await service.verify(secondRaw);
    expect(repo.keyByHash).toHaveBeenCalledTimes(5);

    await service.verify(ownerIssued.value.raw);
    expect(repo.keyByHash).toHaveBeenCalledTimes(5);
  });

  it("停用用户后，经 invalidateForUser 的同一 Key 立即失效", async () => {
    const raw = await issueForViewer("deactivated");
    expect(await service.verify(raw)).not.toBeNull();
    state.users.set(viewerUser.id, { ...viewerUser, status: "disabled" });
    await service.invalidateForUser(viewerUser.id);
    expect(await service.verify(raw)).toBeNull();
  });

  it("吊销立即失效：清掉 authCache 与 hashToId 双缓存", async () => {
    const raw = await issueForViewer("revoked");
    const key = await service.verify(raw);
    if (!key) throw new Error("verify failed");
    const result = await service.revokeKey(ownerActor, key.keyId, "manual");
    expect(result.ok).toBe(true);
    expect(await service.verify(raw)).toBeNull();
  });
});
