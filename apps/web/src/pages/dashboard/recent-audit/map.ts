// AuditEntryDto -> AuditRecord, the shape the frozen AuditTable renders.
//
// The table's result vocabulary is deliberately small. Unknown failure codes
// still display their real code via `result.code`; only the colour category is
// borrowed, so the row never claims to be a FORBIDDEN when it was, say, a 500.

import type { AuditEntryDto } from "../../../api/types.ts";
import type {
  AuditEvent,
  AuditRecord,
  AuditResult,
} from "../../../components/business/AuditTable/AuditTable.tsx";

/** Local wall-clock HH:mm:ss. Pre-formatted so the component never reads a clock. */
export function formatClock(ts: number): string {
  const date = new Date(ts);
  return [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}

function toResult(entry: AuditEntryDto): AuditResult {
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

/** Dashboard only shows the tool-call ledger; auth failures belong on the audit page. */
export function isToolCallEntry(entry: AuditEntryDto): boolean {
  return entry.event === "tool_call" || entry.event === "rbac_would_forbid";
}
