import { Inject, Injectable } from "@nestjs/common";
import { desc, gte } from "drizzle-orm";
import { DATABASE, type Database } from "../db/database.module.ts";
import { auditLogs } from "../db/schema.ts";
import type { AuditEntry, ToolCallSample } from "../domain.ts";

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

  async recent(limit = 50): Promise<AuditEntry[]> {
    const rows = await this.db
      .select()
      .from(auditLogs)
      .orderBy(desc(auditLogs.id))
      .limit(Math.min(200, limit));
    return rows.map((row) => ({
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
    }));
  }

  async count(): Promise<number> {
    const rows = await this.db.select({ id: auditLogs.id }).from(auditLogs);
    return rows.length;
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
      durationMs: row.durationMs ?? 0,
      event: row.event,
    }));
  }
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
