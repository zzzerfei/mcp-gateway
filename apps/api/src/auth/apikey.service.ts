import type { AdminRole } from "@app/shared";
import { can, canGrantToolRole, isAdminRole } from "@app/shared";
import { Injectable } from "@nestjs/common";
import { fail, ok, type ServiceResult } from "../common/errors.ts";
import type { ApiKeyRecord, Caller, ManagedApiKeyRecord } from "../domain.ts";
import { IdentityRepository } from "../repositories/identity-repository.ts";
import { RegistryRepository } from "../repositories/registry-repository.ts";
import type { TokenPayload } from "./auth.service.ts";
import { generateApiKey, sha256 } from "./crypto.ts";

const AUTH_TTL_MS = 60_000;

interface AuthCacheEntry {
  caller: Caller | null;
  expireAt: number;
}

export interface IssueKeyInput {
  /** Defaults to the actor: signing a key for yourself is the common path. */
  userId?: number;
  name: string;
  toolRole: string;
  expiresAt?: number | null;
}

interface PersistKeyInput {
  userId: number;
  name: string;
  toolRole: string;
  expiresAt: number | null;
  createdBy: string;
}

@Injectable()
export class ApiKeyService {
  // Two caches: hash->id avoids hashing/lookup on the hot path, id->caller
  // holds the verified identity. Revocation clears BOTH or the raw key would
  // keep resolving through a stale mapping.
  private readonly hashToId = new Map<string, number>();
  private readonly authCache = new Map<number, AuthCacheEntry>();

  constructor(
    private readonly repo: IdentityRepository,
    private readonly registry: RegistryRepository,
  ) {}

  /**
   * Capability-checked issuance. All the authorization rules live here, not in
   * the controller: who may issue, for whom, and which toolRole they may grant.
   */
  async issueKey(
    actor: TokenPayload,
    input: IssueKeyInput,
  ): Promise<ServiceResult<{ raw: string; key: ApiKeyRecord }>> {
    const role = actorRole(actor);
    if (!role || !can(role, "keys:issue")) return fail("forbidden");

    const target = await this.repo.findUserById(input.userId ?? actor.sub);
    if (!target) return fail("not_found");
    if (target.status !== "active") return fail("conflict");
    if (!(await this.registry.roleExists(input.toolRole))) return fail("invalid");
    if (!canGrantToolRole(role, input.toolRole)) return fail("forbidden");

    return ok(
      await this.persistKey({
        userId: target.id,
        name: input.name,
        toolRole: input.toolRole,
        expiresAt: input.expiresAt ?? null,
        createdBy: actor.email,
      }),
    );
  }

  /** Management list. Never includes a hash; canManage follows ownership. */
  async listKeys(actor: TokenPayload): Promise<ServiceResult<ManagedApiKeyRecord[]>> {
    const role = actorRole(actor);
    if (!role || !can(role, "keys:read")) return fail("forbidden");

    if (role === "viewer") {
      const own = await this.repo.keysForUser(actor.sub);
      return ok(own.map((key) => ({ ...key, userEmail: actor.email, canManage: true })));
    }
    const rows = await this.repo.listKeysWithOwner();
    return ok(
      rows.map((row) => ({
        ...row.key,
        userEmail: row.userEmail,
        canManage: role === "owner" || row.userAdminRole !== "owner",
      })),
    );
  }

  async revokeKey(
    actor: TokenPayload,
    id: number,
    reason: string,
  ): Promise<ServiceResult<boolean>> {
    const role = actorRole(actor);
    if (!role || !can(role, "keys:revoke")) return fail("forbidden");

    const found = await this.repo.keyWithOwnerById(id);
    if (!found) return fail("not_found");
    if (!mayManage(role, actor.sub, found.userAdminRole, found.key.userId)) {
      return fail("forbidden");
    }
    await this.repo.revokeKey(id, reason || "manual");
    this.invalidate(id);
    return ok(true);
  }

  /** Grace period keeps the old key usable until its new expiry. */
  async rotateKey(
    actor: TokenPayload,
    id: number,
    graceMs: number,
  ): Promise<ServiceResult<{ raw: string; key: ApiKeyRecord }>> {
    const role = actorRole(actor);
    if (!role || !can(role, "keys:rotate")) return fail("forbidden");

    const found = await this.repo.keyWithOwnerById(id);
    if (!found) return fail("not_found");
    if (!mayManage(role, actor.sub, found.userAdminRole, found.key.userId)) {
      return fail("forbidden");
    }

    // Rotation mints a new credential with the same toolRole, so it must obey
    // the same grant rule as issuance: an admin cannot refresh an
    // admin-toolRole key into a new one. Only the owner may do that.
    const old = found.key;
    if (!canGrantToolRole(role, old.toolRole)) return fail("forbidden");
    const issued = await this.persistKey({
      userId: old.userId,
      name: old.name,
      toolRole: old.toolRole,
      expiresAt: null,
      createdBy: `rotate-${id}`,
    });
    if (graceMs <= 0) await this.repo.revokeKey(id, "rotate");
    else await this.repo.setKeyExpiry(id, Date.now() + graceMs);
    this.invalidate(id);
    return ok(issued);
  }

  async verify(rawKey: string): Promise<Caller | null> {
    if (!rawKey) return null;
    const hash = sha256(rawKey);
    const cachedId = this.hashToId.get(hash);
    if (cachedId !== undefined) {
      const cached = this.authCache.get(cachedId);
      if (cached && cached.expireAt > Date.now()) {
        if (!cached.caller) return null;
        // A cache hit still rechecks the revoked bit: that is what makes
        // revocation take effect immediately in a single instance.
        const fresh = await this.repo.keyById(cachedId);
        if (!fresh || fresh.revoked || (fresh.expiresAt !== null && fresh.expiresAt < Date.now())) {
          this.invalidate(cachedId, hash);
          return null;
        }
        await this.repo.touchKey(cachedId, Date.now());
        return cached.caller;
      }
    }

    const row = await this.repo.keyByHash(hash);
    if (!row || row.revoked || (row.expiresAt !== null && row.expiresAt < Date.now())) return null;
    const user = await this.repo.findUserById(row.userId);
    if (!user || user.status !== "active") return null;

    const caller: Caller = {
      keyId: row.id,
      userId: row.userId,
      keyPrefix: row.keyPrefix,
      userName: user.email,
      toolRole: row.toolRole,
      profile: row.profile,
    };
    this.hashToId.set(hash, row.id);
    this.authCache.set(row.id, { caller, expireAt: Date.now() + AUTH_TTL_MS });
    await this.repo.touchKey(row.id, Date.now());
    return caller;
  }

  /** Explicit invalidation hook, also used by the admin route and tests. */
  invalidate(id: number, hash?: string): void {
    this.authCache.delete(id);
    if (hash) this.hashToId.delete(hash);
    else {
      for (const [storedHash, storedId] of this.hashToId) {
        if (storedId === id) this.hashToId.delete(storedHash);
      }
    }
  }

  /**
   * Drops every cached key of a user. Called when a user is deactivated so the
   * next verify re-reads the row and sees status !== active (batch 1b).
   */
  async invalidateForUser(userId: number): Promise<void> {
    const keys = await this.repo.keysForUser(userId);
    for (const key of keys) this.invalidate(key.id);
  }

  private async persistKey(input: PersistKeyInput): Promise<{ raw: string; key: ApiKeyRecord }> {
    const generated = generateApiKey();
    const id = await this.repo.insertKey({
      userId: input.userId,
      keyHash: generated.hash,
      keyPrefix: generated.prefix,
      name: input.name,
      toolRole: input.toolRole,
      expiresAt: input.expiresAt,
      createdBy: input.createdBy,
    });
    return {
      raw: generated.raw,
      key: {
        id,
        userId: input.userId,
        keyPrefix: generated.prefix,
        name: input.name,
        team: "",
        toolRole: input.toolRole,
        profile: "",
        expiresAt: input.expiresAt,
        revoked: false,
        revokedAt: null,
        lastUsedAt: null,
        createdAt: Date.now(),
      },
    };
  }
}

function actorRole(actor: TokenPayload): AdminRole | null {
  return isAdminRole(actor.adminRole) ? actor.adminRole : null;
}

/** Owner: any key. Admin: any key not owned by an owner. Viewer: own only. */
function mayManage(
  role: AdminRole,
  actorId: number,
  ownerAdminRole: string,
  ownerUserId: number,
): boolean {
  if (role === "owner") return true;
  if (role === "admin") return ownerAdminRole !== "owner";
  return ownerUserId === actorId;
}
