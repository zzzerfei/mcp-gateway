import { Inject, Injectable } from "@nestjs/common";
import { DATABASE, type Database } from "../db/database.module.ts";
import { auditLogs } from "../db/schema.ts";
import type { AuditEntry } from "../domain.ts";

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

  async count(): Promise<number> {
    const rows = await this.db.select({ id: auditLogs.id }).from(auditLogs);
    return rows.length;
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
