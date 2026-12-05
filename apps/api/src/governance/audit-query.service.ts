// Audit read side: pagination, aggregates and CSV export.
//
// This is deliberately separate from AuditService (the async batching writer).
// The read path must never touch the write queue, and the export must reuse the
// exact same filter object as the list — the known-fix for the reference
// project's "export ignores the query" bug.
//
// The service returns domain objects and ServiceResult only; status codes and
// headers are the controller's job.

import { Injectable } from "@nestjs/common";
import { fail, ok, type ServiceResult } from "../common/errors.ts";
import type { AuditEntry, AuditPage, AuditQuery, AuditResultFilter } from "../domain.ts";
import { AuditRepository } from "../repositories/audit-repository.ts";

/** Matches the reference's guard rail: shrink the range beyond this. */
export const EXPORT_ROW_LIMIT = 100_000;

export interface AuditCsv {
  filename: string;
  csv: string;
  total: number;
}

@Injectable()
export class AuditQueryService {
  constructor(private readonly repo: AuditRepository) {}

  async list(query: AuditQuery): Promise<AuditPage> {
    const [stats, items] = await Promise.all([
      this.repo.stats(query.filters),
      this.repo.list(query),
    ]);
    return { items, ...stats, page: query.page, limit: query.limit };
  }

  /**
   * The export has no pagination: it must contain every row the current filter
   * matches, or the file contradicts the summary the operator just looked at.
   */
  async exportCsv(query: AuditQuery): Promise<ServiceResult<AuditCsv>> {
    const stats = await this.repo.stats(query.filters);
    if (stats.total > EXPORT_ROW_LIMIT) return fail("invalid");

    const items =
      stats.total === 0
        ? []
        : await this.repo.list({ filters: query.filters, page: 1, limit: stats.total });

    return ok({
      filename: `audit-${Date.now()}.csv`,
      csv: toAuditCsv(items),
      total: stats.total,
    });
  }
}

/** The five categories the ledger table and its result filter share. */
export function auditResultStatus(entry: AuditEntry): AuditResultFilter {
  if (entry.event === "rbac_would_forbid") return "observe";
  if (entry.resultOk) return "success";
  switch (entry.errorCode) {
    case "FORBIDDEN":
      return "forbidden";
    case "UPSTREAM_TIMEOUT":
      return "timeout";
    default:
      // RATE_LIMITED, UPSTREAM_BUSY, UPSTREAM_ERROR, TOOL_NOT_FOUND, … keep
      // their real code in the table but borrow the quick-failure tone.
      return "busy";
  }
}

/** The human-readable result word used by both the table and the CSV. */
export function auditResultLabel(entry: AuditEntry): string {
  const status = auditResultStatus(entry);
  if (status === "success") return "200";
  if (status === "observe") return "observe";
  return entry.errorCode ?? status;
}

const CSV_HEADER = [
  "ts",
  "time",
  "event",
  "user",
  "role",
  "tool",
  "upstream",
  "result",
  "error_code",
  "duration_ms",
  "sensitive",
  "redacted",
  "source_ip",
  "request_id",
  "key_prefix",
  "key_name",
].join(",");

/**
 * UTF-8 BOM is added by the controller (Excel needs it); this function owns
 * only the rows so it stays a pure string transformation.
 */
export function toAuditCsv(entries: readonly AuditEntry[]): string {
  const lines = [CSV_HEADER];

  for (const entry of entries) {
    lines.push(
      [
        entry.ts,
        new Date(entry.ts).toISOString(),
        entry.event,
        entry.userName ?? "",
        entry.role ?? "",
        entry.tool ?? "",
        entry.upstream ?? "",
        auditResultLabel(entry),
        entry.errorCode ?? "",
        entry.durationMs ?? "",
        entry.sensitive ? "1" : "0",
        entry.redacted ? "1" : "0",
        entry.callerIp ?? "",
        entry.requestId,
        entry.keyPrefix ?? "",
        entry.keyName ?? "",
      ]
        .map(csvCell)
        .join(","),
    );
  }

  return `${lines.join("\n")}\n`;
}

/** RFC 4180 quoting. A leading `=`/`+`/`-`/`@` is escaped so Excel won't run it. */
export function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}
