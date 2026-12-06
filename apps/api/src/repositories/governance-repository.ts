import { Inject, Injectable } from "@nestjs/common";
import { and, desc, eq, gte, ilike, lte, sql, type SQL } from "drizzle-orm";
import { DATABASE, type Database } from "../db/database.module.ts";
import { changeLogs, circuitBreakerEvents } from "../db/schema.ts";
import type {
  BreakerEventQuery,
  BreakerEventQueryFilters,
  BreakerEventRecord,
  ChangeQuery,
  ChangeQueryFilters,
  ChangeRecord,
} from "../domain.ts";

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

  async listBreakerEvents(query: BreakerEventQuery): Promise<BreakerEventRecord[]> {
    const rows = await this.db
      .select()
      .from(circuitBreakerEvents)
      .where(breakerConditions(query.filters))
      .orderBy(desc(circuitBreakerEvents.ts), desc(circuitBreakerEvents.id))
      .limit(query.limit)
      .offset((query.page - 1) * query.limit);
    return rows.map(toBreakerEvent);
  }

  /** Totals over the filtered set; the pager needs more than the visible page. */
  async countBreakerEvents(filters: BreakerEventQueryFilters): Promise<number> {
    const [row] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(circuitBreakerEvents)
      .where(breakerConditions(filters));
    return row?.total ?? 0;
  }

  /**
   * Newest persisted transition per upstream. The page's cards show a "last
   * event" line, and fetching the whole history would grow with uptime.
   */
  async latestBreakerEvents(): Promise<Map<string, BreakerEventRecord>> {
    const rows = await this.db
      .selectDistinctOn([circuitBreakerEvents.upstream], {
        upstream: circuitBreakerEvents.upstream,
        ts: circuitBreakerEvents.ts,
        fromState: circuitBreakerEvents.fromState,
        toState: circuitBreakerEvents.toState,
        reason: circuitBreakerEvents.reason,
      })
      .from(circuitBreakerEvents)
      .orderBy(
        circuitBreakerEvents.upstream,
        desc(circuitBreakerEvents.ts),
        desc(circuitBreakerEvents.id),
      );
    return new Map(
      rows.map((row) => [
        row.upstream,
        {
          ts: row.ts,
          upstream: row.upstream,
          from: row.fromState,
          to: row.toState,
          reason: row.reason,
        },
      ]),
    );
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
    return row ? toChangeRecord(row) : null;
  }

  async listChanges(query: ChangeQuery): Promise<Array<ChangeRecord & { id: number }>> {
    const rows = await this.db
      .select()
      .from(changeLogs)
      .where(changeConditions(query.filters))
      .orderBy(desc(changeLogs.id))
      .limit(query.limit)
      .offset((query.page - 1) * query.limit);
    return rows.map(toChangeRecord);
  }

  /** Totals over the filtered set; the pager needs more than the visible page. */
  async countChanges(filters: ChangeQueryFilters): Promise<number> {
    const [row] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(changeLogs)
      .where(changeConditions(filters));
    return row?.total ?? 0;
  }
}

function breakerConditions(filters: BreakerEventQueryFilters): SQL | undefined {
  const conditions: SQL[] = [];
  if (filters.upstream) conditions.push(eq(circuitBreakerEvents.upstream, filters.upstream));
  if (filters.state) conditions.push(eq(circuitBreakerEvents.toState, filters.state));
  if (filters.from !== undefined) conditions.push(gte(circuitBreakerEvents.ts, filters.from));
  if (filters.to !== undefined) conditions.push(lte(circuitBreakerEvents.ts, filters.to));
  return conditions.length ? and(...conditions) : undefined;
}

function toBreakerEvent(row: typeof circuitBreakerEvents.$inferSelect): BreakerEventRecord {
  return {
    ts: row.ts,
    upstream: row.upstream,
    from: row.fromState,
    to: row.toState,
    reason: row.reason,
  };
}

function changeConditions(filters: ChangeQueryFilters): SQL | undefined {
  const conditions: SQL[] = [];
  if (filters.actor) conditions.push(ilike(changeLogs.actor, likePattern(filters.actor)));
  if (filters.targetType) conditions.push(eq(changeLogs.targetType, filters.targetType));
  if (filters.action) conditions.push(eq(changeLogs.action, filters.action));
  if (filters.from !== undefined) conditions.push(gte(changeLogs.ts, filters.from));
  if (filters.to !== undefined) conditions.push(lte(changeLogs.ts, filters.to));
  return conditions.length ? and(...conditions) : undefined;
}

/** ILIKE pattern with the user's wildcards escaped, so `%` stays literal. */
function likePattern(value: string): string {
  return `%${value.replace(/[\\%_]/g, "\\$&")}%`;
}

function toChangeRecord(row: typeof changeLogs.$inferSelect): ChangeRecord & { id: number } {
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

function parseJson(raw: string | null): unknown {
  if (raw === null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
