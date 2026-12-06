import { Inject, Injectable } from "@nestjs/common";
import { desc, eq, sql } from "drizzle-orm";
import { DATABASE, type Database } from "../db/database.module.ts";
import { backups } from "../db/schema.ts";
import type { BackupQuery, BackupRecord, BackupStatus } from "../domain.ts";

@Injectable()
export class BackupRepository {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async list(query: BackupQuery): Promise<BackupRecord[]> {
    const rows = await this.db
      .select()
      .from(backups)
      .orderBy(desc(backups.createdAt), desc(backups.id))
      .limit(query.limit)
      .offset((query.page - 1) * query.limit);
    return rows.map(toBackupRecord);
  }

  async count(): Promise<number> {
    const [row] = await this.db.select({ total: sql<number>`count(*)::int` }).from(backups);
    return row?.total ?? 0;
  }

  /** Newest row in one status bucket, for the summary tiles. */
  async latestByStatus(status: BackupStatus): Promise<BackupRecord | null> {
    const [row] = await this.db
      .select()
      .from(backups)
      .where(eq(backups.status, status))
      .orderBy(desc(backups.createdAt), desc(backups.id))
      .limit(1);
    return row ? toBackupRecord(row) : null;
  }

  async insert(record: Omit<BackupRecord, "id">): Promise<BackupRecord> {
    const [row] = await this.db
      .insert(backups)
      .values({
        filename: record.filename,
        sizeBytes: record.sizeBytes,
        createdBy: record.createdBy,
        createdAt: record.createdAt,
        status: record.status,
      })
      .returning();
    return toBackupRecord(row);
  }
}

function toBackupRecord(row: typeof backups.$inferSelect): BackupRecord {
  return {
    id: row.id,
    filename: row.filename,
    sizeBytes: row.sizeBytes,
    createdBy: row.createdBy,
    createdAt: row.createdAt,
    status: row.status === "failed" ? "failed" : "ok",
  };
}
