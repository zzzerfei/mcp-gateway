import { Inject, Injectable } from "@nestjs/common";
import {
  and,
  desc,
  eq,
  getTableColumns,
  gte,
  ilike,
  inArray,
  isNull,
  lte,
  ne,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { DATABASE, type Database } from "../db/database.module.ts";
import { apiKeys, auditLogs } from "../db/schema.ts";
import type {
  AuditEntry,
  AuditQuery,
  AuditQueryFilters,
  AuditStats,
  ToolCallSample,
} from "../domain.ts";

type AuditRow = typeof auditLogs.$inferInsert;

@Injectable()
export class AuditRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  // One transaction for a whole batch: a crash cannot leave a half-written
  // batch, and the hot path pays one commit instead of one per call.
  async insertMany(entries: AuditEntry[]): Promise<void> {
    if (entries.length === 0) return;
    await this.db.transaction(async (tx) => {
      await tx.insert(auditLogs).values(entries.map(toRow));
    });
  }

  /**
   * The ledger page and its CSV export share this one query builder. Keeping a
   * single `where` is the whole fix for "the export does not match the
   * filters": both paths call `conditions()` with the same object.
   */
  async list(query: AuditQuery): Promise<AuditEntry[]> {
    const rows = await this.db
      .select({
        ...getTableColumns(auditLogs),
        keyPrefix: apiKeys.keyPrefix,
        keyName: apiKeys.name,
      })
      .from(auditLogs)
      .leftJoin(apiKeys, eq(auditLogs.keyId, apiKeys.id))
      .where(this.conditions(query.filters))
      .orderBy(desc(auditLogs.ts), desc(auditLogs.id))
      .limit(query.limit)
      .offset((query.page - 1) * query.limit);
    return rows.map((row) => toEntry(row));
  }

  /** Totals over the filtered set, so the toolbar is not a page-only count. */
  async stats(filters: AuditQueryFilters): Promise<AuditStats> {
    const [row] = await this.db
      .select({
        total: sql<number>`count(*)::int`,
        failed: sql<number>`(count(*) filter (where ${auditLogs.resultOk} = 0))::int`,
        sensitive: sql<number>`(count(*) filter (where ${auditLogs.sensitive} = 1))::int`,
      })
      .from(auditLogs)
      .where(this.conditions(filters));

    return { total: row?.total ?? 0, failed: row?.failed ?? 0, sensitive: row?.sensitive ?? 0 };
  }

  /** Kept for callers that only need the newest rows (the dashboard). */
  async recent(limit = 50): Promise<AuditEntry[]> {
    return this.list({ filters: {}, page: 1, limit: Math.min(200, limit) });
  }

  async count(): Promise<number> {
    return (await this.stats({})).total;
  }

  private conditions(filters: AuditQueryFilters): SQL | undefined {
    const conditions: SQL[] = [];
    if (filters.from !== undefined) conditions.push(gte(auditLogs.ts, filters.from));
    if (filters.to !== undefined) conditions.push(lte(auditLogs.ts, filters.to));
    if (filters.user) conditions.push(ilike(auditLogs.userName, like(filters.user)));
    if (filters.tool) conditions.push(ilike(auditLogs.tool, like(filters.tool)));
    if (filters.event?.length) conditions.push(inArray(auditLogs.event, filters.event));
    if (filters.result) conditions.push(resultFilter(filters.result));
    if (filters.keyword) {
      const pattern = like(filters.keyword);
      conditions.push(
        or(
          ilike(auditLogs.tool, pattern),
          ilike(auditLogs.userName, pattern),
          ilike(auditLogs.upstream, pattern),
          ilike(auditLogs.requestId, pattern),
          ilike(auditLogs.errorCode, pattern),
          ilike(auditLogs.argsDigest, pattern),
        ) as SQL,
      );
    }
    return conditions.length ? and(...conditions) : undefined;
  }

  // Reports deliberately select only the columns they aggregate. Fetching
  // full rows (incl. argsFull) would turn the reporting path into another PII
  // surface.
  async toolCallsSince(since: number): Promise<ToolCallSample[]> {
    const rows = await this.db
      .select({
        ts: auditLogs.ts,
        tool: auditLogs.tool,
        upstream: auditLogs.upstream,
        userName: auditLogs.userName,
        role: auditLogs.role,
        resultOk: auditLogs.resultOk,
        sensitive: auditLogs.sensitive,
        durationMs: auditLogs.durationMs,
        event: auditLogs.event,
      })
      .from(auditLogs)
      .where(gte(auditLogs.ts, since))
      .limit(100_000);
    return rows.map((row) => ({
      ts: row.ts,
      tool: row.tool,
      upstream: row.upstream,
      userName: row.userName,
      role: row.role,
      resultOk: row.resultOk === 1,
      sensitive: row.sensitive === 1,
      durationMs: row.durationMs ?? 0,
      event: row.event,
    }));
  }
}

/**
 * The filter vocabulary is the same five categories the frozen AuditTable
 * renders. A NULL errorCode (a successful call) must not disappear from the
 * "busy" branch through SQL's three-valued logic, hence the explicit isNull.
 */
function resultFilter(result: NonNullable<AuditQueryFilters["result"]>): SQL {
  switch (result) {
    case "observe":
      return eq(auditLogs.event, "rbac_would_forbid");
    case "success":
      return and(eq(auditLogs.resultOk, 1), ne(auditLogs.event, "rbac_would_forbid")) as SQL;
    case "forbidden":
      return and(eq(auditLogs.resultOk, 0), eq(auditLogs.errorCode, "FORBIDDEN")) as SQL;
    case "timeout":
      return and(eq(auditLogs.resultOk, 0), eq(auditLogs.errorCode, "UPSTREAM_TIMEOUT")) as SQL;
    case "busy":
      return and(
        eq(auditLogs.resultOk, 0),
        ne(auditLogs.event, "rbac_would_forbid"),
        or(
          isNull(auditLogs.errorCode),
          and(ne(auditLogs.errorCode, "FORBIDDEN"), ne(auditLogs.errorCode, "UPSTREAM_TIMEOUT")),
        ),
      ) as SQL;
  }
}

/** ILIKE pattern with the user's wildcards escaped, so `%` stays literal. */
function like(value: string): string {
  return `%${value.replace(/[\\%_]/g, "\\$&")}%`;
}

function toEntry(
  row: typeof auditLogs.$inferSelect & {
    keyPrefix?: string | null;
    keyName?: string | null;
  },
): AuditEntry {
  return {
    ts: row.ts,
    requestId: row.requestId,
    event: row.event,
    channel: row.channel,
    keyId: row.keyId,
    userId: row.userId,
    userName: row.userName,
    role: row.role,
    sessionId: row.sessionId,
    tool: row.tool,
    upstream: row.upstream,
    argsDigest: row.argsDigest,
    argsFull: row.argsFull,
    resultOk: row.resultOk === 1,
    errorCode: row.errorCode,
    errorMsg: row.errorMsg,
    durationMs: row.durationMs,
    queueMs: row.queueMs,
    sensitive: row.sensitive === 1,
    redacted: row.redacted === 1,
    callerIp: row.callerIp,
    keyPrefix: row.keyPrefix ?? null,
    keyName: row.keyName ?? null,
  };
}

function toRow(entry: AuditEntry): AuditRow {
  return {
    ts: entry.ts,
    requestId: entry.requestId,
    event: entry.event,
    channel: entry.channel,
    keyId: entry.keyId,
    userId: entry.userId,
    userName: entry.userName,
    role: entry.role,
    sessionId: entry.sessionId,
    tool: entry.tool,
    upstream: entry.upstream,
    argsDigest: entry.argsDigest ?? null,
    argsFull: entry.argsFull,
    resultOk: entry.resultOk ? 1 : 0,
    errorCode: entry.errorCode ?? null,
    errorMsg: entry.errorMsg ?? null,
    durationMs: entry.durationMs,
    queueMs: entry.queueMs ?? null,
    sensitive: entry.sensitive ? 1 : 0,
    redacted: entry.redacted ? 1 : 0,
    callerIp: entry.callerIp,
  };
}
