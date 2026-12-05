import { Inject, Injectable } from "@nestjs/common";
import { desc, eq } from "drizzle-orm";
import { DATABASE, type Database } from "../db/database.module.ts";
import { changeLogs, circuitBreakerEvents } from "../db/schema.ts";
import type { BreakerEventRecord, ChangeRecord } from "../domain.ts";

@Injectable()
export class GovernanceRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async insertBreakerEvent(event: BreakerEventRecord): Promise<void> {
    await this.db.insert(circuitBreakerEvents).values({
      ts: event.ts,
      upstream: event.upstream,
      fromState: event.from,
      toState: event.to,
      reason: event.reason,
      createdAt: event.ts,
    });
  }

  async listBreakerEvents(limit = 50): Promise<BreakerEventRecord[]> {
    const rows = await this.db
      .select()
      .from(circuitBreakerEvents)
      .orderBy(desc(circuitBreakerEvents.id))
      .limit(limit);
    return rows.map((row) => ({
      ts: row.ts,
      upstream: row.upstream,
      from: row.fromState,
      to: row.toState,
      reason: row.reason,
    }));
  }

  async insertChange(record: ChangeRecord): Promise<number> {
    const [row] = await this.db
      .insert(changeLogs)
      .values({
        ts: record.ts,
        actor: record.actor,
        actorIp: record.actorIp,
        targetType: record.targetType,
        targetId: record.targetId,
        action: record.action,
        beforeJson: record.before === null ? null : JSON.stringify(record.before),
        afterJson: record.after === null ? null : JSON.stringify(record.after),
        diffSummary: record.diffSummary,
      })
      .returning({ id: changeLogs.id });
    return row.id;
  }

  async changeById(id: number): Promise<(ChangeRecord & { id: number }) | null> {
    const [row] = await this.db.select().from(changeLogs).where(eq(changeLogs.id, id)).limit(1);
    if (!row) return null;
    return {
      id: row.id,
      ts: row.ts,
      actor: row.actor,
      actorIp: row.actorIp,
      targetType: row.targetType,
      targetId: row.targetId,
      action: row.action,
      before: parseJson(row.beforeJson),
      after: parseJson(row.afterJson),
      diffSummary: row.diffSummary,
    };
  }

  async listChanges(filter: {
    targetType?: string;
    limit?: number;
  }): Promise<Array<ChangeRecord & { id: number }>> {
    const rows = await this.db
      .select()
      .from(changeLogs)
      .where(filter.targetType ? eq(changeLogs.targetType, filter.targetType) : undefined)
      .orderBy(desc(changeLogs.id))
      .limit(Math.min(200, filter.limit ?? 50));
    return rows.map((row) => ({
      id: row.id,
      ts: row.ts,
      actor: row.actor,
      actorIp: row.actorIp,
      targetType: row.targetType,
      targetId: row.targetId,
      action: row.action,
      before: parseJson(row.beforeJson),
      after: parseJson(row.afterJson),
      diffSummary: row.diffSummary,
    }));
  }
}

function parseJson(raw: string | null): unknown {
  if (raw === null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
