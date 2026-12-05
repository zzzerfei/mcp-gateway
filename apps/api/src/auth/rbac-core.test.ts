import { describe, expect, it } from "vitest";
import {
  compilePattern,
  computeAllowedSet,
  firstMatch,
  type MatchableRule,
  normalizeSort,
} from "./rbac-core.ts";

const ALL_TOOLS = [
  "crm__customer.get",
  "crm__customer.list",
  "crm__secret.token",
  "wiki__search",
  "finance__refund",
];

describe("RBAC · 通配符编译与首条命中", () => {
  it("compilePattern 把 * 编译成可跨段的 .*，并复用缓存里的同一个 RegExp", () => {
    const cache = new Map<string, RegExp>();
    const first = compilePattern("crm__*", cache);
    expect(first.test("crm__customer.get")).toBe(true);
    expect(first.test("wiki__search")).toBe(false);
    expect(compilePattern("crm__*", cache)).toBe(first);
  });

  it("无命中 = 默认拒绝", () => {
    const rules: MatchableRule[] = [{ effect: "deny", pattern: "never__*", sort: 10 }];
    expect(firstMatch(rules, "crm__customer.get")).toBeNull();
  });

  it("sort 更小的 deny 挡住后面的 allow（首条命中即决定）", () => {
    const rules: MatchableRule[] = [
      { effect: "deny", pattern: "crm__secret.*", sort: 10 },
      { effect: "allow", pattern: "crm__*", sort: 20 },
    ];
    expect(firstMatch(rules, "crm__secret.token")?.effect).toBe("deny");
    expect(firstMatch(rules, "crm__customer.get")?.effect).toBe("allow");
  });

  it("normalizeSort 把 deny 组排到 allow 组之前，组内保持原顺序", () => {
    const out = normalizeSort([
      { effect: "allow", pattern: "crm__*" },
      { effect: "deny", pattern: "crm__secret.*" },
      { effect: "allow", pattern: "wiki__*" },
      { effect: "deny", pattern: "finance__*" },
    ]);
    expect(out.map((r) => r.effect)).toEqual(["deny", "deny", "allow", "allow"]);
    expect(out.map((r) => r.pattern)).toEqual(["crm__secret.*", "finance__*", "crm__*", "wiki__*"]);
    expect(out.map((r) => r.sort)).toEqual([...out.map((r) => r.sort)].sort((a, b) => a - b));
  });

  it("长度 > 200 或嵌套量词的规则在编译前被拒绝", () => {
    expect(() => compilePattern("a".repeat(201))).toThrow(/非法 pattern/);
    expect(() => compilePattern("(a+)+")).toThrow(/非法 pattern/);
    expect(() =>
      computeAllowedSet([{ effect: "allow", pattern: "(a*)*", sort: 10 }], ["aaa"]),
    ).toThrow(/非法 pattern/);
  });
});

describe("RBAC · 可见即可调 / 预览即所得", () => {
  const rules: MatchableRule[] = [
    { effect: "deny", pattern: "crm__secret.*", sort: 10 },
    { effect: "allow", pattern: "crm__*", sort: 20 },
    { effect: "allow", pattern: "wiki__*", sort: 30 },
  ];

  it("computeAllowedSet 只包含首条命中为 allow 的工具", () => {
    const allowed = computeAllowedSet(rules, ALL_TOOLS);
    expect([...allowed].sort()).toEqual([
      "crm__customer.get",
      "crm__customer.list",
      "wiki__search",
    ]);
  });

  it("预览函数与线上判定走同一个 firstMatch，结果一致且不改传入规则", () => {
    const copy = rules.map((r) => ({ ...r }));
    const allowed = computeAllowedSet(rules, ALL_TOOLS);
    expect(computeAllowedSet([...rules].reverse(), ALL_TOOLS)).toEqual(allowed);
    expect(rules).toEqual(copy);
  });
});
