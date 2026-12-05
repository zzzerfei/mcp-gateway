import { describe, expect, it } from "vitest";
import type { AuditEntry } from "../src/domain.ts";
import {
  auditResultLabel,
  auditResultStatus,
  csvCell,
  toAuditCsv,
} from "../src/governance/audit-query.service.ts";
import { parseAuditQuery } from "../src/schemas/audit.ts";

function entry(patch: Partial<AuditEntry> = {}): AuditEntry {
  return {
    ts: new Date("2026-12-05T10:41:58+08:00").getTime(),
    requestId: "req-1",
    event: "tool_call",
    channel: "mcp",
    keyId: 1,
    userId: 1,
    userName: "bot-support",
    role: "intern",
    sessionId: "s-1",
    tool: "crm__secret.export",
    upstream: "crm",
    argsDigest: "abc123",
    argsFull: '{"customer_id":"C-1024"}',
    resultOk: false,
    errorCode: "FORBIDDEN",
    errorMsg: null,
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

describe("parseAuditQuery · 校验后的钳制与清洗", () => {
  it("默认 page=1 limit=20，并去掉空白关键词", () => {
    const query = parseAuditQuery({ user: "  bot-support  ", q: "   " });
    expect(query.page).toBe(1);
    expect(query.limit).toBe(20);
    expect(query.filters.user).toBe("bot-support");
    expect(query.filters.keyword).toBeUndefined();
  });

  it("limit 上限 200，page 不小于 1", () => {
    const clamped = parseAuditQuery({ limit: "1000", page: "0" });
    expect(clamped.limit).toBe(200);
    expect(clamped.page).toBe(1);
  });

  it("event 逗号列表被拆开；from/to 转成 epoch", () => {
    const query = parseAuditQuery({
      event: "tool_call,rbac_would_forbid",
      from: "1000",
      to: "2000",
      result: "observe",
    });
    expect(query.filters.event).toEqual(["tool_call", "rbac_would_forbid"]);
    expect(query.filters.from).toBe(1000);
    expect(query.filters.to).toBe(2000);
    expect(query.filters.result).toBe("observe");
  });
});

describe("auditResultStatus · 与冻结的 AuditTable 结果词汇一致", () => {
  it("成功、影子拒绝、三种失败分类", () => {
    expect(auditResultStatus(entry({ resultOk: true, errorCode: null }))).toBe("success");
    expect(auditResultStatus(entry({ event: "rbac_would_forbid", resultOk: true }))).toBe(
      "observe",
    );
    expect(auditResultStatus(entry())).toBe("forbidden");
    expect(auditResultStatus(entry({ errorCode: "UPSTREAM_TIMEOUT" }))).toBe("timeout");
    expect(auditResultStatus(entry({ errorCode: "RATE_LIMITED" }))).toBe("busy");
    expect(auditResultStatus(entry({ errorCode: "UPSTREAM_ERROR" }))).toBe("busy");
    expect(auditResultStatus(entry({ errorCode: null }))).toBe("busy");
  });

  it("结果列保留真实错误码，成功固定为 200", () => {
    expect(auditResultLabel(entry({ resultOk: true, errorCode: null }))).toBe("200");
    expect(auditResultLabel(entry({ event: "rbac_would_forbid" }))).toBe("observe");
    expect(auditResultLabel(entry({ errorCode: "RATE_LIMITED" }))).toBe("RATE_LIMITED");
  });
});

describe("toAuditCsv · 导出使用当前筛选后的行", () => {
  it("包含表头与完整业务列，时间是可解析的 ISO", () => {
    const csv = toAuditCsv([entry()]);
    const [header, row] = csv.trim().split("\n");
    expect(header).toBe(
      "ts,time,event,user,role,tool,upstream,result,error_code,duration_ms,sensitive,redacted,source_ip,request_id,key_prefix,key_name",
    );
    expect(row).toContain("2026-12-05T02:41:58.000Z");
    expect(row).toContain("FORBIDDEN");
    expect(row).toContain("mgw_7f3a");
    expect(row).toContain("客服中台");
    expect(row).toContain("10.0.8.12");
  });

  it("逗号、引号与换行按 RFC 4180 转义", () => {
    const csv = toAuditCsv([
      entry({ tool: 'crm__x,"quoted"', upstream: "line\nbreak", userName: "=cmd()" }),
    ]);
    const row = csv.trim().split("\n")[1];
    // The embedded newline is quoted, so splitting on "\n" cannot see it; assert
    // the escaped fragments directly instead.
    expect(csv).toContain('"crm__x,""quoted"""');
    expect(csv).toContain('"line\nbreak"');
    expect(row).toContain("'=cmd()");
  });

  it("空结果只输出表头", () => {
    expect(toAuditCsv([]).trim()).toBe(
      "ts,time,event,user,role,tool,upstream,result,error_code,duration_ms,sensitive,redacted,source_ip,request_id,key_prefix,key_name",
    );
  });
});

describe("csvCell · 公式注入防护", () => {
  it("以 = + - @ 开头的值加单引号", () => {
    expect(csvCell("=1+1")).toBe("'=1+1");
    expect(csvCell("+42")).toBe("'+42");
    expect(csvCell("-42")).toBe("'-42");
    expect(csvCell("@cmd")).toBe("'@cmd");
    expect(csvCell("plain")).toBe("plain");
  });
});
