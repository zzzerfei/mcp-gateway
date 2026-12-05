// Pure RBAC primitives. Keeping them free of Nest/DB/HTTP lets every rule
// semantic be asserted in node, and forces list/call/preview to share one
// decision function instead of growing three subtly different filters.
export interface MatchableRule {
  effect: "allow" | "deny";
  pattern: string;
  sort: number;
}

export type RuleInput = { effect: "allow" | "deny"; pattern: string; memo?: string };

const MAX_PATTERN_LENGTH = 200;
// Nested quantifiers are the classic ReDoS shape; reject before compiling.
const NESTED_QUANTIFIER = /\([^)]*[+*]\)[+*{]/;

function escapeRegExp(part: string): string {
  return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function compilePattern(pattern: string, cache?: Map<string, RegExp>): RegExp {
  const hit = cache?.get(pattern);
  if (hit) return hit;
  if (pattern.length > MAX_PATTERN_LENGTH || NESTED_QUANTIFIER.test(pattern)) {
    throw new Error(`非法 pattern（过长或疑似 ReDoS）: ${pattern}`);
  }
  const body = pattern.split("*").map(escapeRegExp).join(".*");
  const regex = new RegExp(`^${body}$`, "s");
  cache?.set(pattern, regex);
  return regex;
}

/** Rules are expected sorted by `sort` ascending; first match decides. */
export function firstMatch(
  rules: readonly MatchableRule[],
  name: string,
  cache?: Map<string, RegExp>,
): MatchableRule | null {
  for (const rule of rules) {
    if (compilePattern(rule.pattern, cache).test(name)) return rule;
  }
  return null;
}

/** Save-time ordering: every deny before every allow, original order kept. */
export function normalizeSort(rules: readonly RuleInput[]): MatchableRule[] {
  const denies = rules.filter((r) => r.effect === "deny");
  const allows = rules.filter((r) => r.effect === "allow");
  return [
    ...denies.map((r, i) => ({ effect: "deny" as const, pattern: r.pattern, sort: (i + 1) * 10 })),
    ...allows.map((r, i) => ({
      effect: "allow" as const,
      pattern: r.pattern,
      sort: (denies.length + i + 1) * 10,
    })),
  ];
}

/** The one implementation behind tools/list, tools/call and rule preview. */
export function computeAllowedSet(
  rules: readonly MatchableRule[],
  allToolNames: readonly string[],
  cache?: Map<string, RegExp>,
): Set<string> {
  const sorted = [...rules].sort((a, b) => a.sort - b.sort);
  const allowed = new Set<string>();
  for (const name of allToolNames) {
    if (firstMatch(sorted, name, cache)?.effect === "allow") allowed.add(name);
  }
  return allowed;
}
