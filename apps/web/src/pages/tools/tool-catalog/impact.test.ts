import { describe, expect, it } from "vitest";
import type { AuditEntryDto, ChangeDto, RoleRuleDto, ToolDto } from "../../../api/types.ts";
import {
  computeToolImpact,
  deriveOverrides,
  filterTools,
  formatRateLimit,
  groupToolsByUpstream,
  isOverridden,
  matchPattern,
  summarizeToolAudit,
  upstreamOf,
} from "./impact.ts";

const NOW = 1_796_000_000_000;

function rule(effect: "allow" | "deny", pattern: string, sort = 10, memo = ""): RoleRuleDto {
  return { effect, pattern, sort, memo };
}

function tool(name: string, description = ""): ToolDto {
  return { name, description, inputSchema: {} };
}

function change(id: number, targetId: string, after: unknown): ChangeDto {
  return {
    id,
    ts: NOW - id,
    actor: "owner@example.com",
    actorIp: "",
    targetType: "tool_override",
    targetId,
    action: "update",
    before: null,
    after,
    diffSummary: "",
  };
}

const RULES: Record<string, RoleRuleDto[]> = {
  intern: [rule("deny", "crm__secret.*"), rule("allow", "crm__customer.*")],
  support: [rule("allow", "crm__customer.list")],
  admin: [rule("allow", "*")],
};

describe("matchPattern · 与网关同语义的锚定通配符", () => {
  it("`*` 匹配任意字符，其余元字符按字面量处理", () => {
    expect(matchPattern("crm__customer.*", "crm__customer.get")).toBe(true);
    expect(matchPattern("crm__customer.*", "crm__customer")).toBe(false);
    expect(matchPattern("crm__customer.get", "crmXXcustomerXget")).toBe(false);
    expect(matchPattern("*__search", "wiki__search")).toBe(true);
  });

  it("超长或嵌套量词 pattern 不参与匹配，也不会抛错", () => {
    expect(matchPattern("a".repeat(201), "a".repeat(201))).toBe(false);
    expect(matchPattern("(a+)+$", "aaaa")).toBe(false);
  });
});

describe("computeToolImpact · 徽章与浮层的唯一推导", () => {
  it("跨角色统计命中数，deny 命中给出 warn 与拒绝结论", () => {
    const impact = computeToolImpact("crm__secret.token", RULES);
    expect(impact.ruleCount).toBe(2); // intern deny + admin allow；support 不命中
    expect(impact.hasDeny).toBe(true);
    expect(impact.decision).toBe("denied");
    // deny 排在最前，浮层先解释为什么被拦。
    expect(impact.hits.map((hit) => hit.effect)).toEqual(["deny", "allow"]);
    expect(impact.hits[0]).toMatchObject({ pattern: "crm__secret.*", role: "intern" });
  });

  it("没有 deny 命中时按 allow 判定；完全无命中则默认拒绝", () => {
    const allowed = computeToolImpact("wiki__search", RULES);
    expect(allowed.hasDeny).toBe(false);
    expect(allowed.decision).toBe("allowed");

    const unmatched = computeToolImpact("finance__refund", { support: RULES.support });
    expect(unmatched.ruleCount).toBe(0);
    expect(unmatched.decision).toBe("denied");
  });
});

describe("deriveOverrides · 从变更台账还原每个工具的覆写", () => {
  it("每个字段取最新一条，enabled 补丁不会擦掉旧的描述/限流", () => {
    const overrides = deriveOverrides([
      change(3, "crm__customer.get", { enabled: false }),
      change(2, "crm__customer.get", { rateQpm: 60 }),
      change(1, "crm__customer.get", { description: "查询客户" }),
    ]);
    expect(overrides.get("crm__customer.get")).toEqual({
      description: "查询客户",
      rateQpm: 60,
      enabled: false,
    });
    expect(isOverridden(overrides.get("crm__customer.get"))).toBe(true);
    expect(formatRateLimit(overrides.get("crm__customer.get"))).toBe("60/min");
  });

  it("最新补丁里的显式 null 表示恢复默认，且不再取更旧的值", () => {
    const overrides = deriveOverrides([
      change(2, "wiki__search", { rateQpm: null }),
      change(1, "wiki__search", { rateQpm: 120 }),
    ]);
    expect(overrides.get("wiki__search")?.rateQpm).toBeNull();
    expect(isOverridden(overrides.get("wiki__search"))).toBe(false);
  });

  it("忽略非 tool_override 与 rollback 记录", () => {
    const overrides = deriveOverrides([
      { ...change(2, "crm__customer.get", { rateQpm: 5 }), targetType: "role_rules" },
      { ...change(1, "crm__customer.get", { rateQpm: 99 }), action: "rollback" },
    ]);
    expect(overrides.size).toBe(0);
  });
});

describe("filterTools / groupToolsByUpstream", () => {
  const tools = [tool("crm__customer.get", "查询客户"), tool("wiki__search", "全文检索")];
  const overrides = new Map([["wiki__search", { rateQpm: 120 }]]);

  it("按名称/描述搜索、上游过滤与仅看已覆写", () => {
    expect(filterTools(tools, { q: "查询", upstream: "", overridden: false }, overrides)).toEqual([
      tools[0],
    ]);
    expect(filterTools(tools, { q: "", upstream: "wiki", overridden: false }, overrides)).toEqual([
      tools[1],
    ]);
    expect(filterTools(tools, { q: "", upstream: "", overridden: true }, overrides)).toEqual([
      tools[1],
    ]);
    expect(filterTools(tools, { q: "", upstream: "", overridden: false }, overrides)).toHaveLength(
      2,
    );
  });

  it("按命名空间分组并保留 API 排序", () => {
    const groups = groupToolsByUpstream([...tools, tool("crm__customer.list")]);
    expect(groups.map((group) => group.upstream)).toEqual(["crm", "wiki"]);
    expect(groups[0]?.tools).toHaveLength(2);
    expect(upstreamOf("noseparator")).toBe("");
  });
});

describe("summarizeToolAudit · 近 1h 浮层计数", () => {
  const entry = (overrides: Partial<AuditEntryDto>): AuditEntryDto => ({
    ts: NOW - 1000,
    requestId: "r",
    event: "tool_call",
    channel: "mcp",
    keyId: 1,
    userId: 1,
    userName: "bot",
    role: "intern",
    sessionId: null,
    tool: "crm__secret.token",
    upstream: "crm",
    argsFull: null,
    resultOk: true,
    durationMs: 1,
    sensitive: false,
    redacted: false,
    callerIp: null,
    ...overrides,
  });

  it("只统计该工具近 1h 的调用、失败与拦截", () => {
    const entries = [
      entry({}),
      entry({ resultOk: false, errorCode: "UPSTREAM_ERROR" }),
      entry({ event: "rbac_would_forbid", errorCode: "WOULD_FORBID" }),
      entry({ errorCode: "FORBIDDEN", resultOk: false }),
      entry({ tool: "wiki__search" }),
      entry({ ts: NOW - 7_200_000 }),
    ];
    expect(summarizeToolAudit(entries, "crm__secret.token", NOW)).toEqual({
      blockedLastHour: 2,
      callsLastHour: 3,
      failuresLastHour: 2,
    });
  });
});
