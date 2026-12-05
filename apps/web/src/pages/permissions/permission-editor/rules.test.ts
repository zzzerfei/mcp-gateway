import { describe, expect, it } from "vitest";
import type { RoleRuleDto } from "../../../api/types.ts";
import {
  draftFromRules,
  isDirty,
  markDirtyRows,
  normalizeDraft,
  toRuleInputs,
  validatePattern,
  visibleMemo,
  type RuleDraft,
} from "./rules.ts";

function ids(): () => string {
  let value = 0;
  return () => `r${value++}`;
}

const SAVED: RoleRuleDto[] = [
  { effect: "deny", pattern: "crm__secret.*", sort: 10, memo: "seed-intern-0" },
  { effect: "allow", pattern: "crm__customer.*", sort: 20, memo: "" },
];

describe("draftFromRules / normalizeDraft", () => {
  it("把已保存规则映射成草稿，并把 deny 组放在前", () => {
    const draft = draftFromRules(SAVED, ids());
    expect(draft.map((rule) => [rule.effect, rule.pattern])).toEqual([
      ["deny", "crm__secret.*"],
      ["allow", "crm__customer.*"],
    ]);
    expect(draft[0]?.dirty).toBe(false);

    const mixed: RuleDraft[] = [
      { id: "1", effect: "allow", pattern: "wiki__*", memo: "", dirty: false },
      { id: "2", effect: "deny", pattern: "finance__*", memo: "", dirty: true },
    ];
    expect(normalizeDraft(mixed).map((rule) => rule.pattern)).toEqual(["finance__*", "wiki__*"]);
  });
});

describe("toRuleInputs · 保存时只发送服务端需要的字段", () => {
  it("排序 deny 优先，空 memo 不发送，memo 去首尾空白", () => {
    const draft: RuleDraft[] = [
      { id: "1", effect: "allow", pattern: "wiki__*", memo: " 知识库 ", dirty: false },
      { id: "2", effect: "allow", pattern: "crm__customer.*", memo: " ", dirty: false },
      { id: "3", effect: "deny", pattern: "crm__secret.*", memo: "", dirty: false },
    ];
    expect(toRuleInputs(draft)).toEqual([
      { effect: "deny", pattern: "crm__secret.*" },
      { effect: "allow", pattern: "wiki__*", memo: "知识库" },
      { effect: "allow", pattern: "crm__customer.*" },
    ]);
  });
});

describe("isDirty · 内容比较，不比较 id 与行内 dirty 标记", () => {
  it("只改顺序不算脏；新增/删除/改 pattern 或 memo 算脏", () => {
    const saved = [
      { effect: "deny" as const, pattern: "crm__secret.*", memo: "seed-intern-0" },
      { effect: "allow" as const, pattern: "crm__customer.*", memo: "" },
    ];
    const sameContentReordered: RuleDraft[] = [
      { id: "x", effect: "allow", pattern: "crm__customer.*", memo: "", dirty: true },
      { id: "y", effect: "deny", pattern: "crm__secret.*", memo: "seed-intern-0", dirty: false },
    ];
    expect(isDirty(saved, sameContentReordered)).toBe(false);

    const added: RuleDraft[] = [
      ...draftFromRules(SAVED, ids()),
      { id: "new", effect: "allow", pattern: "wiki__*", memo: "", dirty: true },
    ];
    expect(isDirty(saved, added)).toBe(true);

    const memoChanged = draftFromRules(SAVED, ids()).map((rule, index) =>
      index === 1 ? { ...rule, memo: "客户列表只读" } : rule,
    );
    expect(isDirty(saved, memoChanged)).toBe(true);
  });
});

describe("validatePattern · 与后端编译前校验同源", () => {
  it("空、超长、嵌套量词被拒，普通通配符通过", () => {
    expect(validatePattern("")).toMatch(/请输入/);
    expect(validatePattern("a".repeat(201))).toMatch(/200/);
    expect(validatePattern("(a+)+$")).toMatch(/ReDoS/);
    expect(validatePattern("crm__customer.*")).toBeNull();
    expect(validatePattern("*__delete_*")).toBeNull();
  });
});

describe("markDirtyRows / visibleMemo", () => {
  it("新增的规则行标记未保存，已有行保持默认", () => {
    const draft = draftFromRules(SAVED, ids());
    const withNew = [
      ...draft,
      { id: "n", effect: "allow" as const, pattern: "wiki__*", memo: "", dirty: false },
    ];
    expect(markDirtyRows(withNew, SAVED).map((rule) => rule.dirty)).toEqual([false, false, true]);
  });

  it("seed 占位 memo 不展示，真实说明照常展示", () => {
    expect(visibleMemo("seed-intern-0")).toBeUndefined();
    expect(visibleMemo("客户列表只读")).toBe("客户列表只读");
    expect(visibleMemo("")).toBeUndefined();
  });
});
