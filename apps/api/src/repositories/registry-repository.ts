import { Inject, Injectable } from "@nestjs/common";
import { asc, count, eq } from "drizzle-orm";
import { DATABASE, type Database } from "../db/database.module.ts";
import {
  roleRules,
  roles,
  settings,
  toolOverrides,
  toolsSnapshot,
  upstreams,
} from "../db/schema.ts";
import type {
  RoleRecord,
  Rule,
  ToolOverrideRecord,
  ToolSnapshotRecord,
  UpstreamRecord,
} from "../domain.ts";

type SnapshotInput = { name: string; description: string; inputSchema: string };

@Injectable()
export class RegistryRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async rulesForRole(role: string): Promise<Rule[]> {
    const rows = await this.db
      .select()
      .from(roleRules)
      .where(eq(roleRules.role, role))
      .orderBy(asc(roleRules.sort));
    return rows.map((row) => ({
      effect: row.effect as Rule["effect"],
      pattern: row.pattern,
      sort: row.sort,
    }));
  }

  async allRules(): Promise<Map<string, Rule[]>> {
    const rows = await this.db
      .select()
      .from(roleRules)
      .orderBy(asc(roleRules.role), asc(roleRules.sort));
    const byRole = new Map<string, Rule[]>();
    for (const row of rows) {
      const list = byRole.get(row.role) ?? [];
      list.push({ effect: row.effect as Rule["effect"], pattern: row.pattern, sort: row.sort });
      byRole.set(row.role, list);
    }
    return byRole;
  }

  async listRoles(): Promise<RoleRecord[]> {
    const rows = await this.db.select().from(roles).orderBy(asc(roles.createdAt));
    return rows.map((row) => ({
      name: row.name,
      description: row.description,
      isBuiltin: row.isBuiltin === 1,
      createdAt: row.createdAt,
    }));
  }

  /** Keys may only bind a data-plane role that actually exists. */
  async roleExists(name: string): Promise<boolean> {
    const [row] = await this.db
      .select({ name: roles.name })
      .from(roles)
      .where(eq(roles.name, name))
      .limit(1);
    return Boolean(row);
  }

  async roleByName(name: string): Promise<RoleRecord | null> {
    const [row] = await this.db.select().from(roles).where(eq(roles.name, name)).limit(1);
    return row ? toRole(row) : null;
  }

  async createRole(name: string, description: string): Promise<RoleRecord> {
    const [row] = await this.db
      .insert(roles)
      .values({ name, description, isBuiltin: 0, createdAt: Date.now() })
      .returning();
    return toRole(row);
  }

  async deleteRole(name: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.delete(roleRules).where(eq(roleRules.role, name));
      await tx.delete(roles).where(eq(roles.name, name));
    });
  }

  async roleRulesWithMeta(role: string): Promise<Rule[]> {
    const rows = await this.db
      .select()
      .from(roleRules)
      .where(eq(roleRules.role, role))
      .orderBy(asc(roleRules.sort));
    return rows.map((row) => ({
      effect: row.effect as Rule["effect"],
      pattern: row.pattern,
      sort: row.sort,
      memo: row.memo,
    }));
  }

  async saveRules(role: string, rules: Rule[]): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.delete(roleRules).where(eq(roleRules.role, role));
      if (rules.length === 0) return;
      await tx.insert(roleRules).values(
        rules.map((rule, i) => ({
          role,
          effect: rule.effect,
          pattern: rule.pattern,
          sort: rule.sort || (i + 1) * 10,
          memo: rule.memo ?? "",
        })),
      );
    });
  }

  async upstreamByName(name: string): Promise<UpstreamRecord | null> {
    const [row] = await this.db.select().from(upstreams).where(eq(upstreams.name, name)).limit(1);
    return row ? this.toUpstream(row) : null;
  }

  async listUpstreams(): Promise<UpstreamRecord[]> {
    const rows = await this.db.select().from(upstreams).orderBy(asc(upstreams.id));
    return rows.map((row) => this.toUpstream(row));
  }

  async upsertUpstream(
    name: string,
    url: string,
    sensitivity: "normal" | "high",
    headersEnc?: string | null,
  ): Promise<void> {
    const now = Date.now();
    const update: Partial<typeof upstreams.$inferInsert> = {
      url,
      sensitivity,
      enabled: 1,
      updatedAt: now,
    };
    // undefined means "keep the existing headers"; null means "clear them".
    if (headersEnc !== undefined) update.headersEnc = headersEnc;
    await this.db
      .insert(upstreams)
      .values({
        name,
        displayName: name,
        transport: "http",
        url,
        sensitivity,
        headersEnc: headersEnc ?? null,
        enabled: 1,
        lastStatus: "unknown",
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: upstreams.name,
        set: update,
      });
  }

  async headersEncFor(name: string): Promise<string | null> {
    const [row] = await this.db
      .select({ headersEnc: upstreams.headersEnc })
      .from(upstreams)
      .where(eq(upstreams.name, name))
      .limit(1);
    return row?.headersEnc ?? null;
  }

  async setUpstreamStatus(
    name: string,
    status: "up" | "down",
    error: string,
    checkedAt = Date.now(),
  ): Promise<void> {
    await this.db
      .update(upstreams)
      .set({ lastStatus: status, lastError: error, lastCheckedAt: checkedAt })
      .where(eq(upstreams.name, name));
  }

  /** Number of tool snapshots an upstream currently owns; kept on clear. */
  async countSnapshotsFor(upstream: string): Promise<number> {
    const [row] = await this.db
      .select({ value: count() })
      .from(toolsSnapshot)
      .where(eq(toolsSnapshot.upstream, upstream));
    return Number(row?.value ?? 0);
  }

  async setUpstreamEnabled(name: string, enabled: boolean): Promise<void> {
    await this.db
      .update(upstreams)
      .set({ enabled: enabled ? 1 : 0, updatedAt: Date.now() })
      .where(eq(upstreams.name, name));
  }

  private toUpstream(row: typeof upstreams.$inferSelect): UpstreamRecord {
    return {
      id: row.id,
      name: row.name,
      displayName: row.displayName,
      transport: row.transport,
      url: row.url,
      enabled: row.enabled === 1,
      sensitivity: row.sensitivity === "high" ? "high" : "normal",
      timeoutMs: row.timeoutMs,
      concurrency: row.concurrency,
      // Legacy rows may hold arbitrary text; the read model only ever exposes
      // the three states the console and OpenAPI promise.
      lastStatus: row.lastStatus === "up" || row.lastStatus === "down" ? row.lastStatus : "unknown",
      lastError: row.lastError,
      lastCheckedAt: row.lastCheckedAt,
      hasHeaders: row.headersEnc !== null,
    };
  }

  async snapshots(): Promise<ToolSnapshotRecord[]> {
    const rows = await this.db.select().from(toolsSnapshot).orderBy(asc(toolsSnapshot.fullName));
    return rows.map((row) => ({
      fullName: row.fullName,
      upstream: row.upstream,
      originalName: row.originalName,
      title: row.title,
      description: row.description,
      inputSchema: this.parseJson(row.inputSchema),
    }));
  }

  async replaceSnapshots(upstream: string, tools: SnapshotInput[], now: number): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.delete(toolsSnapshot).where(eq(toolsSnapshot.upstream, upstream));
      if (tools.length === 0) return;
      await tx.insert(toolsSnapshot).values(
        tools.map((tool) => ({
          fullName: `${upstream}__${tool.name}`,
          upstream,
          originalName: tool.name,
          title: "",
          description: tool.description,
          inputSchema: tool.inputSchema,
          firstSeenAt: now,
          lastSeenAt: now,
        })),
      );
    });
  }

  async removeSnapshots(upstream: string): Promise<void> {
    await this.db.delete(toolsSnapshot).where(eq(toolsSnapshot.upstream, upstream));
  }

  async overrides(): Promise<Map<string, ToolOverrideRecord>> {
    const rows = await this.db.select().from(toolOverrides);
    return new Map(
      rows.map((row) => [
        row.fullName,
        {
          fullName: row.fullName,
          description: row.description,
          enabled: row.enabled === 1,
          rateQpm: row.rateQpm,
        },
      ]),
    );
  }

  async saveOverride(fullName: string, patch: Partial<ToolOverrideRecord>): Promise<void> {
    const values = {
      description: patch.description,
      enabled: patch.enabled === undefined ? undefined : patch.enabled ? 1 : 0,
      rateQpm: patch.rateQpm,
      updatedAt: Date.now(),
    };
    await this.db
      .insert(toolOverrides)
      .values({ fullName, ...values })
      .onConflictDoUpdate({ target: toolOverrides.fullName, set: values });
  }

  async getSetting(key: string): Promise<string | null> {
    const [row] = await this.db.select().from(settings).where(eq(settings.key, key)).limit(1);
    return row?.value ?? null;
  }

  async setSetting(key: string, value: string, actor: string): Promise<void> {
    await this.db
      .insert(settings)
      .values({ key, value, updatedBy: actor, updatedAt: Date.now() })
      .onConflictDoUpdate({
        target: settings.key,
        set: { value, updatedBy: actor, updatedAt: Date.now() },
      });
  }

  private parseJson(raw: string): unknown {
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }
}

function toRole(row: typeof roles.$inferSelect): RoleRecord {
  return {
    name: row.name,
    description: row.description,
    isBuiltin: row.isBuiltin === 1,
    createdAt: row.createdAt,
  };
}
