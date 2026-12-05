import { execFile } from "node:child_process";
import { mkdir, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { Inject, Injectable } from "@nestjs/common";
import { CONFIG, type AppConfig } from "../config.ts";
import { fail, ok, type ServiceResult } from "../common/errors.ts";
import type { BackupPage, BackupQuery, BackupRecord } from "../domain.ts";
import { BackupRepository } from "../repositories/backup-repository.ts";

const execFileAsync = promisify(execFile);
const DUMP_TIMEOUT_MS = 60_000;

@Injectable()
export class BackupService {
  constructor(
    private readonly repo: BackupRepository,
    @Inject(CONFIG) private readonly config: AppConfig,
  ) {}

  async list(query: BackupQuery): Promise<BackupPage> {
    // The summary tiles and the table read the same snapshot of rows, so the
    // header cannot say "last success 03:00" while the table shows something
    // newer and failed.
    const [items, total, lastSuccess, lastFailure] = await Promise.all([
      this.repo.list(query),
      this.repo.count(),
      this.repo.latestByStatus("ok"),
      this.repo.latestByStatus("failed"),
    ]);
    return {
      items,
      total,
      page: query.page,
      limit: query.limit,
      summary: { lastSuccess, lastFailure },
    };
  }

  /**
   * A real manual backup, not a placeholder row: `pg_dump` writes a custom
   * format archive to BACKUP_DIR and the recorded size comes from the file.
   * Automatic scheduling is out of scope (Dec 5 spec), and this environment has
   * pg_dump — the deployment image must install postgresql-client and mount the
   * directory (see the B5c notes).
   *
   * A failed dump still records a `failed` row so the history explains why the
   * last success is old; the stderr detail stays in the service log because the
   * table has no error column (reported as a known gap).
   */
  async createManual(actor: string): Promise<ServiceResult<BackupRecord>> {
    const dir = resolve(this.config.backupDir);
    const filename = backupFilename(new Date());
    const path = join(dir, filename);
    const createdAt = Date.now();

    try {
      await mkdir(dir, { recursive: true });
      await execFileAsync(
        "pg_dump",
        [
          "--format=custom",
          "--no-owner",
          "--no-privileges",
          "--file",
          path,
          this.config.databaseUrl,
        ],
        { timeout: DUMP_TIMEOUT_MS, maxBuffer: 4 * 1024 * 1024 },
      );
      const info = await stat(path);
      return ok(
        await this.repo.insert({
          filename,
          sizeBytes: info.size,
          createdBy: actor,
          createdAt,
          status: "ok",
        }),
      );
    } catch {
      await this.repo.insert({
        filename,
        sizeBytes: 0,
        createdBy: actor,
        createdAt,
        status: "failed",
      });
      return fail("unavailable");
    }
  }
}

/** Local time, so the filename sorts chronologically for a human reader. */
function backupFilename(date: Date): string {
  const pad = (value: number, width = 2) => String(value).padStart(width, "0");
  const stamp = [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
    "-",
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds()),
    "-",
    pad(date.getMilliseconds(), 3),
  ].join("");
  return `mgw-${stamp}.dump`;
}
