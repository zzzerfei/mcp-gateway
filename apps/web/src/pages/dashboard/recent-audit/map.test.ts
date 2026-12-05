import { describe, expect, it } from "vitest";
import type { AuditEntryDto } from "../../../api/types.ts";
import { formatClock, isToolCallEntry, toAuditRecord } from "./map.ts";

function entry(patch: Partial<AuditEntryDto> = {}): AuditEntryDto {
  return {
    ts: new Date(2026, 11, 5, 9, 7, 3).getTime(),
    requestId: "req-1",
    event: "tool_call",
    channel: "mcp",
    keyId: 1,
    userId: 1,
    userName: "bot-support",
    role: "support",
    sessionId: "s-1",
    tool: "crm__customer.list",
    upstream: "crm",
    argsFull: "{}",
    resultOk: true,
    durationMs: 12,
    sensitive: false,
    redacted: false,
    callerIp: "127.0.0.1",
    ...patch,
  };
}

describe("recent audit mapping", () => {
  it("formats the pre-computed clock", () => {
    expect(formatClock(entry().ts)).toBe("09:07:03");
  });

  it("maps a successful call", () => {
    expect(toAuditRecord(entry())).toMatchObject({
      event: "tool_call",
      user: "bot-support",
      tool: "crm__customer.list",
      result: { status: "success", code: "200" },
      durationMs: 12,
    });
  });

  it("maps a shadow denial to observe, not a failure", () => {
    expect(toAuditRecord(entry({ event: "rbac_would_forbid" })).result).toEqual({
      status: "observe",
    });
  });

  it("keeps the real error code while borrowing the error tone", () => {
    expect(toAuditRecord(entry({ resultOk: false, errorCode: "UPSTREAM_ERROR" })).result).toEqual({
      status: "busy",
      code: "UPSTREAM_ERROR",
    });
    expect(toAuditRecord(entry({ resultOk: false, errorCode: "FORBIDDEN" })).result).toEqual({
      status: "forbidden",
      code: "FORBIDDEN",
    });
  });

  it("renders missing optional fields as a dash", () => {
    const record = toAuditRecord(
      entry({ userName: null, tool: null, upstream: null, durationMs: null, callerIp: null }),
    );
    expect(record).toMatchObject({
      user: "—",
      tool: "—",
      upstream: "—",
      durationMs: undefined,
      sourceIp: undefined,
    });
  });

  it("only treats the two tool-ledger events as dashboard rows", () => {
    expect(isToolCallEntry(entry())).toBe(true);
    expect(isToolCallEntry(entry({ event: "rbac_would_forbid" }))).toBe(true);
    expect(isToolCallEntry(entry({ event: "auth_fail" }))).toBe(false);
  });
});
