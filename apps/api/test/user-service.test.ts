import { describe, expect, it, vi } from "vitest";
import { ApiKeyService } from "../src/auth/apikey.service.ts";
import type { TokenPayload } from "../src/auth/auth.service.ts";
import { UserService } from "../src/auth/user.service.ts";
import type { DomainUser, UserListItem } from "../src/domain.ts";
import { IdentityRepository } from "../src/repositories/identity-repository.ts";
import { RegistryRepository } from "../src/repositories/registry-repository.ts";

// AC-4 / AC-5 / AC-6 / AC-16: the user rules are service-layer decisions. The
// route test covers HTTP mapping; this file pins the last-owner guard and the
// key-cache invalidation without depending on other test files' users.

const target: DomainUser = {
  id: 21,
  email: "target@example.com",
  passwordHash: null,
  mustChangePassword: false,
  adminRole: "owner",
  toolRole: "admin",
  kind: "human",
  isDemo: false,
  status: "active",
  createdAt: 1,
  updatedAt: 1,
};

const owner: TokenPayload = {
  sub: 1,
  email: "owner@example.com",
  adminRole: "owner",
  toolRole: "admin",
  mustChangePassword: false,
  accountKind: "human",
  isDemo: false,
  kind: "access",
};

function listItem(user: DomainUser): UserListItem {
  return {
    id: user.id,
    email: user.email,
    adminRole: user.adminRole,
    toolRole: user.toolRole,
    kind: user.kind,
    isDemo: user.isDemo,
    status: user.status,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function build(overrides: { owners?: number; existingEmail?: DomainUser | null } = {}) {
  const repo = {
    findUserById: vi.fn(async () => target),
    findUserByEmail: vi.fn(async () => overrides.existingEmail ?? null),
    listUsers: vi.fn(async () => [listItem(target)]),
    createUser: vi.fn(async (input: Record<string, unknown>) => ({
      ...target,
      ...input,
      id: 42,
    })),
    updateUser: vi.fn(async (_id: number, input: Partial<DomainUser>) => ({
      ...target,
      ...input,
      updatedAt: 2,
    })),
    countActiveOwners: vi.fn(async () => overrides.owners ?? 1),
  };
  const registry = { roleExists: vi.fn(async (name: string) => name === "restricted") };
  const keys = { invalidateForUser: vi.fn(async () => undefined) };
  const service = new UserService(
    repo as unknown as IdentityRepository,
    registry as unknown as RegistryRepository,
    keys as unknown as ApiKeyService,
  );
  return { service, repo, registry, keys };
}

describe("UserService · 最后 owner 保护", () => {
  it("最后一个 active owner 不能被降级", async () => {
    const { service, repo } = build({ owners: 1 });
    const result = await service.update(owner, target.id, { adminRole: "admin" });
    expect(result).toEqual({ ok: false, reason: "conflict" });
    expect(repo.updateUser).not.toHaveBeenCalled();
  });

  it("还有第二个 owner 时可以降级", async () => {
    const { service, repo } = build({ owners: 2 });
    const result = await service.update(owner, target.id, { adminRole: "admin" });
    expect(result.ok).toBe(true);
    expect(repo.updateUser).toHaveBeenCalledWith(target.id, { adminRole: "admin" });
  });

  it("停用用户会调用 Key 缓存失效", async () => {
    const { service, keys } = build({ owners: 2 });
    const result = await service.update(owner, target.id, { status: "disabled" });
    expect(result.ok).toBe(true);
    expect(keys.invalidateForUser).toHaveBeenCalledWith(target.id);
  });
});

describe("UserService · 邀请与读取权限", () => {
  it("重复邮箱返回 conflict，未知 toolRole 返回 invalid", async () => {
    const duplicate = build({ existingEmail: target });
    expect(
      await duplicate.service.invite(owner, {
        email: target.email,
        adminRole: "viewer",
        toolRole: "restricted",
      }),
    ).toEqual({ ok: false, reason: "conflict" });

    const unknownRole = build();
    expect(
      await unknownRole.service.invite(owner, {
        email: "new@example.com",
        adminRole: "viewer",
        toolRole: "ghost",
      }),
    ).toEqual({ ok: false, reason: "invalid" });
  });

  it("admin 可以读列表但不能邀请；viewer 两者都不行", async () => {
    const { service } = build();
    const admin: TokenPayload = { ...owner, adminRole: "admin" };
    const viewer: TokenPayload = { ...owner, adminRole: "viewer" };
    expect((await service.list(admin)).ok).toBe(true);
    expect((await service.list(viewer)).ok).toBe(false);
    expect(
      (
        await service.invite(viewer, {
          email: "new@example.com",
          adminRole: "viewer",
          toolRole: "restricted",
        })
      ).ok,
    ).toBe(false);
  });
});
