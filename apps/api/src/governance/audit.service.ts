import { randomUUID } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Injectable, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { sha256 } from "../auth/crypto.ts";
import { logger } from "../common/logger.ts";
import type { AuditEntry } from "../domain.ts";
import { AuditRepository } from "../repositories/audit-repository.ts";
import { redactValue } from "./redact.ts";

const BATCH_SIZE = 100;
const FLUSH_INTERVAL_MS = 2000;

@Injectable()
export class AuditService implements OnModuleInit, OnModuleDestroy {
  private queue: AuditEntry[] = [];
  private readonly timer: NodeJS.Timeout;
  private readonly fallbackPath =
    process.env.AUDIT_FALLBACK_PATH ?? join(tmpdir(), "mgw-audit-fallback.jsonl");

  constructor(private readonly repo: AuditRepository) {
    this.timer = setInterval(() => void this.flush(), FLUSH_INTERVAL_MS);
    this.timer.unref();
  }

  async onModuleInit(): Promise<void> {
    await this.replay();
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.timer);
    await this.flush();
  }

  newRequestId(): string {
    return randomUUID();
  }

  log(entry: AuditEntry): void {
    this.queue.push(this.redact(entry));
    if (this.queue.length >= BATCH_SIZE) void this.flush();
  }

  // Redaction before the row is written, never at query time: otherwise the
  // audit database itself becomes the largest PII leak in the system.
  private redact(entry: AuditEntry): AuditEntry {
    let args: unknown = null;
    if (entry.argsFull !== null) {
      try {
        args = JSON.parse(entry.argsFull);
      } catch {
        args = entry.argsFull;
      }
    }
    const result = redactValue(args);
    const serialized = result.value === null ? null : JSON.stringify(result.value);
    return {
      ...entry,
      argsFull: serialized,
      argsDigest: serialized === null ? null : sha256(serialized).slice(0, 16),
      redacted: entry.redacted || result.redacted,
    };
  }

  async flush(): Promise<void> {
    if (this.queue.length === 0) return;
    const batch = this.queue;
    this.queue = [];
    try {
      await this.repo.insertMany(batch);
    } catch (error) {
      // Write failure must never take down a tool call: append to JSONL and
      // replay on the next boot.
      for (const entry of batch) appendFileSync(this.fallbackPath, `${JSON.stringify(entry)}\n`);
      logger.error("audit flush failed, appended to JSONL", {
        count: batch.length,
        error: String(error),
      });
    }
  }

  async replay(): Promise<void> {
    if (!existsSync(this.fallbackPath)) return;
    const lines = readFileSync(this.fallbackPath, "utf8")
      .split("\n")
      .filter((line) => line.trim().length > 0);
    if (lines.length === 0) return;
    const entries = lines.map((line) => JSON.parse(line) as AuditEntry);
    await this.repo.insertMany(entries);
    unlinkSync(this.fallbackPath);
    logger.info("audit JSONL replayed", { count: entries.length });
  }

  get pending(): number {
    return this.queue.length;
  }
}
