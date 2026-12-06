// AuditEntryDto -> the two frozen component contracts, plus the filter and
// summary helpers the page and its URL search state share.
//
// The table's result vocabulary is deliberately small. Unknown failure codes
// still display their real code via `result.code`; only the colour category is
// borrowed, so a 500 never claims to be a FORBIDDEN.
//
// The ledger stores a boolean `redacted`, not a count. `countRedactions` reads
// the mask runs the redactor wrote into argsFull, so the drawer can say
// "N 处 PII" without inventing a number.

import type { AuditEntryDto, AuditPageDto } from "../../../api/types.ts";
import type { AuditDetail } from "../../../components/business/AuditDetailDrawer/AuditDetailDrawer.tsx";
import type {
  AuditEvent,
  AuditRecord,
  AuditResult,
} from "../../../components/business/AuditTable/AuditTable.tsx";

export type AuditRange = "1h" | "24h" | "7d" | "all";
export type AuditResultFilter = "success" | "forbidden" | "busy" | "timeout" | "observe";

export interface AuditFilterState {
  q: string;
  user: string;
  tool: string;
  event: "" | "tool_call" | "rbac_would_forbid";
  result: "" | AuditResultFilter;
  range: AuditRange;
  page: number;
}

export const DEFAULT_AUDIT_FILTER: AuditFilterState = {
  q: "",
  user: "",
  tool: "",
  event: "",
  result: "",
  range: "24h",
  page: 1,
};

export const AUDIT_PAGE_SIZE = 20;

const RANGE_MS: Record<Exclude<AuditRange, "all">, number> = {
  "1h": 3_600_000,
  "24h": 86_400_000,
  "7d": 7 * 86_400_000,
};

export function rangeLabel(range: AuditRange): string {
  if (range === "all") return "全部时间";
  return `近 ${range}`;
}

/** `now` is injectable so the page can be tested without a moving clock. */
export function rangeToFrom(range: AuditRange, now = Date.now()): number | undefined {
  if (range === "all") return undefined;
  return now - RANGE_MS[range];
}

/** Both ledger events are the page default; the API validates the list. */
export function eventFilterValue(event: AuditFilterState["event"]): string {
  return event || "tool_call,rbac_would_forbid";
}

export function formatClock(ts: number): string {
  const date = new Date(ts);
  return [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}

/** Full date-time for the detail drawer, e.g. 2026-12-05 10:41:58. */
export function formatDateTime(ts: number): string {
  const date = new Date(ts);
  const day = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
  return `${day} ${formatClock(ts)}`;
}

export function toResult(entry: AuditEntryDto): AuditResult {
  if (entry.event === "rbac_would_forbid") return { status: "observe" };
  if (entry.resultOk) return { status: "success", code: "200" };

  switch (entry.errorCode) {
    case "FORBIDDEN":
      return { status: "forbidden", code: "FORBIDDEN" };
    case "UPSTREAM_TIMEOUT":
      return { status: "timeout", code: "UPSTREAM_TIMEOUT" };
    case "UPSTREAM_BUSY":
      return { status: "busy", code: "UPSTREAM_BUSY" };
    case "RATE_LIMITED":
      return { status: "busy", code: "RATE_LIMITED" };
    default:
      return { status: "busy", code: entry.errorCode ?? "ERROR" };
  }
}

function toEvent(event: string): AuditEvent {
  return event === "rbac_would_forbid" ? "rbac_would_forbid" : "tool_call";
}

export function toAuditRecord(entry: AuditEntryDto): AuditRecord {
  return {
    id: `${entry.requestId}-${entry.ts}-${entry.event}`,
    time: formatClock(entry.ts),
    event: toEvent(entry.event),
    user: entry.userName ?? "—",
    tool: entry.tool ?? "—",
    upstream: entry.upstream ?? "—",
    durationMs: entry.durationMs ?? undefined,
    result: toResult(entry),
    sensitive: entry.sensitive,
    sourceIp: entry.callerIp ?? undefined,
    requestId: entry.requestId,
  };
}

/** Counts the mask runs the redactor left behind (`***`, `****`, `abc***@…`). */
export function countRedactions(argsFull: string | null | undefined): number {
  if (!argsFull) return 0;
  return (argsFull.match(/\*{3,}/g) ?? []).length;
}

export function toAuditDetail(entry: AuditEntryDto): AuditDetail {
  const masks = countRedactions(entry.argsFull);
  return {
    requestId: entry.requestId,
    event: toEvent(entry.event),
    occurredAt: formatDateTime(entry.ts),
    user: entry.userName ?? "—",
    role: entry.role ?? undefined,
    // The ledger row carries the key id; the query joins the prefix and label.
    keyName: entry.keyPrefix ?? (entry.keyId === null ? undefined : `key#${entry.keyId}`),
    keyLabel: entry.keyName ?? undefined,
    tool: entry.tool ?? undefined,
    upstream: entry.upstream ?? undefined,
    durationMs: entry.durationMs ?? undefined,
    queueMs: entry.queueMs ?? undefined,
    result: toResult(entry),
    sensitive: entry.sensitive,
    sourceIp: entry.callerIp ?? undefined,
    argsSummary: entry.argsFull ?? undefined,
    redactedCount: entry.redacted ? Math.max(1, masks) : 0,
    originalError: entry.errorMsg ?? undefined,
  };
}

/** "近 24h · 2,391 条 · 失败 97 · 敏感 18" — counts over the filtered set. */
export function summaryText(
  page: Pick<AuditPageDto, "total" | "failed" | "sensitive">,
  range: AuditRange,
): string {
  const format = new Intl.NumberFormat("zh-CN");
  return `${rangeLabel(range)} · ${format.format(page.total)} 条 · 失败 ${format.format(page.failed)} · 敏感 ${format.format(page.sensitive)}`;
}

export function pageCount(total: number, limit: number): number {
  return Math.max(1, Math.ceil(total / limit));
}
