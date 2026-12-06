import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq, sql } from "drizzle-orm";
import { DATABASE, type Database } from "../db/database.module.ts";
import { apiKeys, emailCodes, users } from "../db/schema.ts";
import type {
  ApiKeyRecord,
  ApiKeyWithOwner,
  DomainUser,
  EmailCode,
  UserKind,
  UserListItem,
} from "../domain.ts";

@Injectable()
export class IdentityRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async findUserByEmail(email: string): Promise<DomainUser | null> {
    const [row] = await this.db.select().from(users).where(eq(users.email, email)).limit(1);
    return row ? this.toUser(row) : null;
  }

  async findUserById(id: number): Promise<DomainUser | null> {
    const [row] = await this.db.select().from(users).where(eq(users.id, id)).limit(1);
    return row ? this.toUser(row) : null;
  }

  async createUser(input: {
    email: string;
    passwordHash: string | null;
    adminRole: string;
    toolRole: string;
    kind?: UserKind;
    isDemo?: boolean;
    mustChangePassword: boolean;
  }): Promise<DomainUser> {
    const now = Date.now();
    const [row] = await this.db
      .insert(users)
      .values({
        email: input.email,
        passwordHash: input.passwordHash,
        adminRole: input.adminRole,
        toolRole: input.toolRole,
        kind: input.kind ?? "human",
        isDemo: input.isDemo ? 1 : 0,
        mustChangePassword: input.mustChangePassword ? 1 : 0,
        status: "active",
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    return this.toUser(row);
  }

  /** Control-plane list; deliberately selects no password hash. */
  async listUsers(): Promise<UserListItem[]> {
    const rows = await this.db
      .select({
        id: users.id,
        email: users.email,
        adminRole: users.adminRole,
        toolRole: users.toolRole,
        kind: users.kind,
        isDemo: users.isDemo,
        status: users.status,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt));
    return rows.map((row) => ({
      ...row,
      kind: toUserKind(row.kind),
      isDemo: row.isDemo === 1,
    }));
  }

  async updateUser(
    id: number,
    input: { adminRole?: string; toolRole?: string; status?: string },
  ): Promise<DomainUser | null> {
    const patch: Record<string, string | number> = { updatedAt: Date.now() };
    if (input.adminRole !== undefined) patch.adminRole = input.adminRole;
    if (input.toolRole !== undefined) patch.toolRole = input.toolRole;
    if (input.status !== undefined) patch.status = input.status;
    const [row] = await this.db.update(users).set(patch).where(eq(users.id, id)).returning();
    return row ? this.toUser(row) : null;
  }

  /** Used by the last-owner guard before a role/status change. */
  async countActiveOwners(): Promise<number> {
    const rows = await this.db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.adminRole, "owner"), eq(users.status, "active")));
    return rows.length;
  }

  async updatePassword(
    id: number,
    passwordHash: string,
    mustChangePassword: boolean,
  ): Promise<void> {
    await this.db
      .update(users)
      .set({ passwordHash, mustChangePassword: mustChangePassword ? 1 : 0, updatedAt: Date.now() })
      .where(eq(users.id, id));
  }

  private toUser(row: typeof users.$inferSelect): DomainUser {
    return {
      id: row.id,
      email: row.email,
      passwordHash: row.passwordHash,
      mustChangePassword: row.mustChangePassword === 1,
      adminRole: row.adminRole,
      toolRole: row.toolRole,
      kind: toUserKind(row.kind),
      isDemo: row.isDemo === 1,
      status: row.status,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  async insertEmailCode(email: string, codeHash: string, expiresAt: number): Promise<void> {
    await this.db.insert(emailCodes).values({ email, codeHash, expiresAt, createdAt: Date.now() });
  }

  async latestEmailCode(email: string): Promise<EmailCode | null> {
    const [row] = await this.db
      .select()
      .from(emailCodes)
      .where(eq(emailCodes.email, email))
      .orderBy(desc(emailCodes.id))
      .limit(1);
    if (!row) return null;
    return {
      id: row.id,
      email: row.email,
      codeHash: row.codeHash,
      expiresAt: row.expiresAt,
      attempts: row.attempts,
      used: row.used === 1,
    };
  }

  async markEmailCodeUsed(id: number): Promise<void> {
    await this.db.update(emailCodes).set({ used: 1 }).where(eq(emailCodes.id, id));
  }

  async incEmailCodeAttempts(id: number): Promise<void> {
    await this.db
      .update(emailCodes)
      .set({ attempts: sqlInc(emailCodes.attempts) })
      .where(eq(emailCodes.id, id));
  }

  async insertKey(input: {
    userId: number;
    keyHash: string;
    keyPrefix: string;
    name: string;
    toolRole: string;
    expiresAt: number | null;
    createdBy: string;
  }): Promise<number> {
    const [row] = await this.db
      .insert(apiKeys)
      .values({
        userId: input.userId,
        keyHash: input.keyHash,
        keyPrefix: input.keyPrefix,
        name: input.name,
        toolRole: input.toolRole,
        expiresAt: input.expiresAt,
        createdBy: input.createdBy,
        createdAt: Date.now(),
      })
      .returning({ id: apiKeys.id });
    return row.id;
  }

  async keyByHash(hash: string): Promise<(ApiKeyRecord & { keyHash: string }) | null> {
    const [row] = await this.db.select().from(apiKeys).where(eq(apiKeys.keyHash, hash)).limit(1);
    return row ? { ...this.toKey(row), keyHash: row.keyHash } : null;
  }

  async keyById(id: number): Promise<(ApiKeyRecord & { keyHash: string }) | null> {
    const [row] = await this.db.select().from(apiKeys).where(eq(apiKeys.id, id)).limit(1);
    return row ? { ...this.toKey(row), keyHash: row.keyHash } : null;
  }

  async keysForUser(userId: number): Promise<ApiKeyRecord[]> {
    const rows = await this.db
      .select()
      .from(apiKeys)
      .where(and(eq(apiKeys.userId, userId)))
      .orderBy(desc(apiKeys.createdAt));
    return rows.map((row) => this.toKey(row));
  }

  /** Admin/owner list: every key plus the owner's email and control-plane role. */
  async listKeysWithOwner(): Promise<ApiKeyWithOwner[]> {
    const rows = await this.db
      .select({ key: apiKeys, userEmail: users.email, userAdminRole: users.adminRole })
      .from(apiKeys)
      .innerJoin(users, eq(apiKeys.userId, users.id))
      .orderBy(desc(apiKeys.createdAt));
    return rows.map((row) => this.toKeyWithOwner(row));
  }

  async keyWithOwnerById(id: number): Promise<ApiKeyWithOwner | null> {
    const [row] = await this.db
      .select({ key: apiKeys, userEmail: users.email, userAdminRole: users.adminRole })
      .from(apiKeys)
      .innerJoin(users, eq(apiKeys.userId, users.id))
      .where(eq(apiKeys.id, id))
      .limit(1);
    return row ? this.toKeyWithOwner(row) : null;
  }

  private toKeyWithOwner(row: {
    key: typeof apiKeys.$inferSelect;
    userEmail: string;
    userAdminRole: string;
  }): ApiKeyWithOwner {
    return {
      key: this.toKey(row.key),
      userEmail: row.userEmail,
      userAdminRole: row.userAdminRole,
    };
  }

  async countActiveKeysByToolRole(role: string): Promise<number> {
    const rows = await this.db
      .select({ id: apiKeys.id })
      .from(apiKeys)
      .where(and(eq(apiKeys.toolRole, role), eq(apiKeys.revoked, 0)));
    return rows.length;
  }

  async revokeKey(id: number, reason: string): Promise<void> {
    await this.db
      .update(apiKeys)
      .set({ revoked: 1, revokedAt: Date.now(), revokeReason: reason })
      .where(eq(apiKeys.id, id));
  }

  async setKeyExpiry(id: number, expiresAt: number | null): Promise<void> {
    await this.db.update(apiKeys).set({ expiresAt }).where(eq(apiKeys.id, id));
  }

  async touchKey(id: number, at: number): Promise<void> {
    await this.db.update(apiKeys).set({ lastUsedAt: at }).where(eq(apiKeys.id, id));
  }

  private toKey(row: typeof apiKeys.$inferSelect): ApiKeyRecord {
    return {
      id: row.id,
      userId: row.userId,
      keyPrefix: row.keyPrefix,
      name: row.name,
      team: row.team,
      toolRole: row.toolRole,
      profile: row.profile,
      expiresAt: row.expiresAt,
      revoked: row.revoked === 1,
      revokedAt: row.revokedAt,
      lastUsedAt: row.lastUsedAt,
      createdAt: row.createdAt,
    };
  }
}

function sqlInc(column: typeof emailCodes.attempts) {
  return sql`${column} + 1`;
}

function toUserKind(value: string): UserKind {
  return value === "service" ? "service" : "human";
}
