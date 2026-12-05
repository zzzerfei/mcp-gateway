import { describe, expect, it } from "vitest";
import type { AuditEntryDto } from "../../../api/types.ts";
import {
  countRedactions,
  DEFAULT_AUDIT_FILTER,
  eventFilterValue,
  formatClock,
  pageCount,
  rangeLabel,
  rangeToFrom,
  summaryText,
  toAuditDetail,
  toAuditRecord,
} from "./map.ts";

function entry(patch: Partial<AuditEntryDto> = {}): AuditEntryDto {
  return {
    ts: new Date(2026, 11, 5, 9, 7, 3).getTime(),
    requestId: "req-1",
    event: "tool_call",
    channel: "mcp",
    keyId: 7,
    userId: 1,
    userName: "bot-support",
    role: "intern",
    sessionId: "s-1",
    tool: "crm__secret.export",
    upstream: "crm",
    argsDigest: "digest",
    argsFull: '{"customer_id":"C-1024","phone":"138****0000"}',
    resultOk: false,
    errorCode: "FORBIDDEN",
    errorMsg: "RBAC deny: crm__secret.*",
    durationMs: 3,
    queueMs: 0,
    sensitive: true,
    redacted: true,
    callerIp: "10.0.8.12",
    keyPrefix: "mgw_7f3a",
    keyName: "客服中台",
    ...patch,
  };
}

describe("audit filter helpers", () => {
  it("时间范围转成 from（全部时间没有下界）", () => {
    const now = 1_000_000_000;
    expect(rangeToFrom("1h", now)).toBe(now - 3_600_000);
    expect(rangeToFrom("24h", now)).toBe(now - 86_400_000);
    expect(rangeToFrom("7d", now)).toBe(now - 7 * 86_400_000);
    expect(rangeToFrom("all", now)).toBeUndefined();
  });

  it("默认事件筛选是冻结表格能渲染的两种事件", () => {
    expect(eventFilterValue("")).toBe("tool_call,rbac_would_forbid");
    expect(eventFilterValue("rbac_would_forbid")).toBe("rbac_would_forbid");
  });

  it("汇总文案来自全筛选集，不是当前页", () => {
    expect(summaryText({ total: 2391, failed: 97, sensitive: 18 }, "1h")).toBe(
      "近 1h · 2,391 条 · 失败 97 · 敏感 18",
    );
    expect(rangeLabel("all")).toBe("全部时间");
    expect(DEFAULT_AUDIT_FILTER.range).toBe("24h");
  });

  it("分页页数至少为 1", () => {
    expect(pageCount(0, 20)).toBe(1);
    expect(pageCount(21, 20)).toBe(2);
  });
});

describe("audit row mapping", () => {
  it("表格行使用 HH:mm:ss，并映射执行结果", () => {
    expect(formatClock(entry().ts)).toBe("09:07:03");
    expect(toAuditRecord(entry())).toMatchObject({
      event: "tool_call",
      user: "bot-support",
      tool: "crm__secret.export",
      result: { status: "forbidden", code: "FORBIDDEN" },
      sensitive: true,
      sourceIp: "10.0.8.12",
    });
  });

  it("成功的影子拒绝映射为 observe，而不是失败", () => {
    expect(toAuditRecord(entry({ event: "rbac_would_forbid", resultOk: true })).result).toEqual({
      status: "observe",
    });
  });

  it("未知错误码保留真实代码，只借用失败色", () => {
    expect(toAuditRecord(entry({ errorCode: "UPSTREAM_ERROR" })).result).toEqual({
      status: "busy",
      code: "UPSTREAM_ERROR",
    });
  });

  it("详情抽屉拿到 Key 前缀、参数摘要、脱敏计数与内部错误原文", () => {
    const detail = toAuditDetail(entry());
    expect(detail).toMatchObject({
      requestId: "req-1",
      occurredAt: "2026-12-05 09:07:03",
      user: "bot-support",
      role: "intern",
      keyName: "mgw_7f3a",
      keyLabel: "客服中台",
      durationMs: 3,
      queueMs: 0,
      result: { status: "forbidden" },
      sourceIp: "10.0.8.12",
      redactedCount: 1,
      originalError: "RBAC deny: crm__secret.*",
    });
    expect(detail.argsSummary).toContain("C-1024");
  });

  it("没有 key 前缀时回落到 key id，没有敏感时计数为 0", () => {
    const detail = toAuditDetail(
      entry({ keyPrefix: null, keyName: null, redacted: false, argsFull: null }),
    );
    expect(detail.keyName).toBe("key#7");
    expect(detail.redactedCount).toBe(0);
    expect(detail.argsSummary).toBeUndefined();
  });
});

describe("countRedactions", () => {
  it("统计掩码段数", () => {
    expect(countRedactions(null)).toBe(0);
    expect(countRedactions('{"phone":"138****0000"}')).toBe(1);
    expect(countRedactions('{"a":"138****0000","b":"ab***@x.com"}')).toBe(2);
    expect(countRedactions('{"plain":"value"}')).toBe(0);
  });
});
