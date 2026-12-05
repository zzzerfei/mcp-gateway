// Pure rule-draft helpers for the permissions editor.
//
// The server normalizes on save: every deny comes before every allow, original
// order kept inside each group. The editor mirrors that ordering while drafting
// so what the user sees is what gets stored, and so "dirty" means content
// changed rather than "the array order changed".
//
// Validation mirrors apps/api/src/auth/rbac-core.ts, which rejects patterns
// longer than 200 characters and the classic nested-quantifier ReDoS shape.
// Catching it here turns a 500 into an inline field error.

import type { RoleRuleDto } from "../../../api/types.ts";

export type RuleEffect = "allow" | "deny";

export interface RuleDraft {
  id: string;
  effect: RuleEffect;
  pattern: string;
  memo: string;
  /** New or changed since the last save; RuleRow draws its attention frame. */
  dirty: boolean;
}

export interface SavedRule {
  effect: RuleEffect;
  pattern: string;
  memo?: string;
}

const MAX_PATTERN_LENGTH = 200;
const NESTED_QUANTIFIER = /\([^)]*[+*]\)[+*{]/;

/** `nextId` is supplied by the caller so ids stay unique without Date.now(). */
export function draftFromRules(rules: readonly RoleRuleDto[], nextId: () => string): RuleDraft[] {
  return rules.map((rule) => ({
    id: nextId(),
    effect: rule.effect,
    pattern: rule.pattern,
    memo: rule.memo ?? "",
    dirty: false,
  }));
}

/** Deny group first, allow group after; stable inside each group. */
export function normalizeDraft(draft: readonly RuleDraft[]): RuleDraft[] {
  return [
    ...draft.filter((rule) => rule.effect === "deny"),
    ...draft.filter((rule) => rule.effect === "allow"),
  ];
}

export interface RuleInputShape {
  effect: RuleEffect;
  pattern: string;
  memo?: string;
}

export function toRuleInputs(draft: readonly RuleDraft[]): RuleInputShape[] {
  return normalizeDraft(draft).map((rule) => ({
    effect: rule.effect,
    pattern: rule.pattern,
    ...(rule.memo.trim() ? { memo: rule.memo.trim() } : {}),
  }));
}

function canonical(rules: readonly SavedRule[]): string {
  return JSON.stringify(
    normalizeDraft(
      rules.map((rule, index) => ({
        id: String(index),
        effect: rule.effect,
        pattern: rule.pattern,
        memo: rule.memo ?? "",
        dirty: false,
      })),
    ).map((rule) => [rule.effect, rule.pattern, rule.memo.trim()]),
  );
}

/** Content comparison only: ids and per-row dirty flags do not count. */
export function isDirty(saved: readonly SavedRule[], draft: readonly RuleDraft[]): boolean {
  return canonical(saved) !== canonical(draft);
}

/** Seed memos are plumbing, not explanations; they should not reach the editor. */
export function visibleMemo(memo: string | undefined): string | undefined {
  if (!memo || memo.startsWith("seed-")) return undefined;
  return memo;
}

export function validatePattern(pattern: string): string | null {
  if (!pattern.trim()) return "请输入规则匹配模式";
  if (pattern.length > MAX_PATTERN_LENGTH) return `规则不能超过 ${MAX_PATTERN_LENGTH} 个字符`;
  if (NESTED_QUANTIFIER.test(pattern)) return "疑似 ReDoS 模式（嵌套量词），不支持";
  return null;
}

/** Marks rows that do not exist in the saved set (new or edited patterns). */
export function markDirtyRows(
  draft: readonly RuleDraft[],
  saved: readonly SavedRule[],
): RuleDraft[] {
  const savedKeys = new Set(saved.map((rule) => `${rule.effect}\u0000${rule.pattern}`));
  return draft.map((rule) => ({
    ...rule,
    dirty: !savedKeys.has(`${rule.effect}\u0000${rule.pattern}`),
  }));
}
