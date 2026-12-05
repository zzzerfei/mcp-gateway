import { Injectable } from "@nestjs/common";
import { fail, ok, type ServiceResult } from "../common/errors.ts";
import type { ApiKeyRecord, Caller } from "../domain.ts";
import { IdentityRepository } from "../repositories/identity-repository.ts";
import { generateApiKey, sha256 } from "./crypto.ts";

const AUTH_TTL_MS = 60_000;

interface AuthCacheEntry {
  caller: Caller | null;
  expireAt: number;
}

@Injectable()
export class ApiKeyService {
  // Two caches: hash->id avoids hashing/lookup on the hot path, id->caller
  // holds the verified identity. Revocation clears BOTH or the raw key would
  // keep resolving through a stale mapping.
  private readonly hashToId = new Map<string, number>();
  private readonly authCache = new Map<number, AuthCacheEntry>();

  constructor(private readonly repo: IdentityRepository) {}

  async issue(input: {
    userId: number;
    userName: string;
    name: string;
    toolRole: string;
    expiresAt?: number | null;
    createdBy?: string;
  }): Promise<{ raw: string; key: ApiKeyRecord }> {
    const generated = generateApiKey();
    await this.repo.insertKey({
      userId: input.userId,
      keyHash: generated.hash,
      keyPrefix: generated.prefix,
      name: input.name,
      toolRole: input.toolRole,
      expiresAt: input.expiresAt ?? null,
      createdBy: input.createdBy ?? input.userName,
    });
    return {
      raw: generated.raw,
      key: {
        id: -1,
        userId: input.userId,
        keyPrefix: generated.prefix,
        name: input.name,
        team: "",
        toolRole: input.toolRole,
        profile: "",
        expiresAt: input.expiresAt ?? null,
        revoked: false,
        revokedAt: null,
        lastUsedAt: null,
        createdAt: Date.now(),
      },
    };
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

  async revoke(id: number, reason: string): Promise<ServiceResult<boolean>> {
    const row = await this.repo.keyById(id);
    if (!row) return fail("not_found");
    await this.repo.revokeKey(id, reason || "manual");
    this.invalidate(id, undefined);
    return ok(true);
  }

  /** Grace period keeps the old key usable until its new expiry. */
  async rotate(id: number, graceMs: number): Promise<{ raw: string; key: ApiKeyRecord } | null> {
    const old = await this.repo.keyById(id);
    if (!old) return null;
    const issued = await this.issue({
      userId: old.userId,
      userName: `key-${id}`,
      name: old.name,
      toolRole: old.toolRole,
      createdBy: `rotate-${id}`,
    });
    if (graceMs <= 0) {
      await this.revoke(id, "rotate");
    } else {
      await this.repo.setKeyExpiry(id, Date.now() + graceMs);
    }
    return issued;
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

  async listForUser(userId: number): Promise<ApiKeyRecord[]> {
    return this.repo.keysForUser(userId);
  }
}
