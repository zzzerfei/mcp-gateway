// Pure catalog derivations: RBAC impact per tool, override state, audit window
// and filtering. Kept out of the component so the arithmetic and the matching
// semantics are asserted in node (the component story only proves rendering).
//
// The wildcard compiler mirrors apps/api/src/auth/rbac-core.ts: `*` is the only
// metacharacter, everything else is escaped, and matching is anchored. The API
// has already validated patterns, so an invalid one here can only mean the API
// contract changed — treating it as "no match" keeps the catalog renderable.

import type { AuditEntryDto, ChangeDto, RoleRuleDto, ToolDto } from "../../../api/types.ts";

export interface ImpactHit {
  id: string;
  effect: "allow" | "deny";
  pattern: string;
  role: string;
  memo?: string;
}

export interface ToolImpactDetail {
  /** Matching rules across every role, not the decision for one caller. */
  ruleCount: number;
  /** Any deny rule hits the tool: the badge turns warn. */
  hasDeny: boolean;
  /** First hit wins per role; across roles a single deny is the warning. */
  decision: "allowed" | "denied";
  hits: ImpactHit[];
}

const MAX_PATTERN_LENGTH = 200;
const NESTED_QUANTIFIER = /\([^)]*[+*]\)[+*{]/;

function escapeRegExp(part: string): string {
  return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Anchored wildcard match, same semantics as the gateway's RBAC engine. */
export function matchPattern(pattern: string, name: string): boolean {
  if (pattern.length > MAX_PATTERN_LENGTH || NESTED_QUANTIFIER.test(pattern)) return false;
  const body = pattern.split("*").map(escapeRegExp).join(".*");
  try {
    return new RegExp(`^${body}$`, "s").test(name);
  } catch {
    return false;
  }
}

/**
 * Compute the catalog's read-only impact view for one namespaced tool.
 *
 * Hits are ordered deny-first so the popover explains "why is this blocked"
 * before it lists allows; a tool with no matching rule is denied by default,
 * which is the same default-deny the gateway applies.
 */
export function computeToolImpact(
  toolName: string,
  rulesByRole: Record<string, RoleRuleDto[]>,
): ToolImpactDetail {
  const hits: ImpactHit[] = [];
  for (const [role, rules] of Object.entries(rulesByRole)) {
    for (const rule of rules) {
      if (!matchPattern(rule.pattern, toolName)) continue;
      hits.push({
        id: `${role}:${rule.sort}:${rule.pattern}`,
        effect: rule.effect,
        pattern: rule.pattern,
        role,
        memo: rule.memo,
      });
    }
  }

  hits.sort((a, b) => {
    if (a.effect !== b.effect) return a.effect === "deny" ? -1 : 1;
    if (a.role !== b.role) return a.role.localeCompare(b.role);
    return a.pattern.localeCompare(b.pattern);
  });

  const hasDeny = hits.some((hit) => hit.effect === "deny");
  return {
    ruleCount: hits.length,
    hasDeny,
    decision: hasDeny || hits.length === 0 ? "denied" : "allowed",
    hits,
  };
}

export interface ToolAuditSummary {
  blockedLastHour: number;
  callsLastHour: number;
  failuresLastHour: number;
}

/** Last-hour counters for one tool, from the loaded audit window. */
export function summarizeToolAudit(
  entries: readonly AuditEntryDto[],
  toolName: string,
  now: number,
): ToolAuditSummary {
  const since = now - 3_600_000;
  let blockedLastHour = 0;
  let callsLastHour = 0;
  let failuresLastHour = 0;

  for (const entry of entries) {
    if (entry.ts < since || entry.tool !== toolName) continue;
    if (entry.event === "rbac_would_forbid" || entry.errorCode === "FORBIDDEN") {
      blockedLastHour += 1;
    }
    if (entry.event === "tool_call") {
      callsLastHour += 1;
      if (!entry.resultOk) failuresLastHour += 1;
    }
  }

  return { blockedLastHour, callsLastHour, failuresLastHour };
}

export interface DerivedOverride {
  description?: string | null;
  rateQpm?: number | null;
  enabled?: boolean;
}

/**
 * Rebuild each tool's latest override from the change ledger. The API's tool
 * list does not expose overrides; every override write records its patch as
 * `after`, so the newest record per field is the effective value. Records are
 * newest-first, and a patch that only toggled `enabled` must not erase an
 * older description/rate-limit override — hence per-field first-seen.
 */
export function deriveOverrides(changes: readonly ChangeDto[]): Map<string, DerivedOverride> {
  const byTool = new Map<string, DerivedOverride>();
  const seenFields = new Map<string, Set<keyof DerivedOverride>>();

  for (const change of changes) {
    if (change.targetType !== "tool_override" || change.action !== "update") continue;
    if (!change.after || typeof change.after !== "object" || Array.isArray(change.after)) continue;

    const patch = change.after as Record<string, unknown>;
    const current = byTool.get(change.targetId) ?? {};
    const seen = seenFields.get(change.targetId) ?? new Set<keyof DerivedOverride>();

    if (!seen.has("description") && "description" in patch) {
      const value = patch.description;
      if (value === null || typeof value === "string") {
        current.description = value;
        seen.add("description");
      }
    }
    if (!seen.has("rateQpm") && "rateQpm" in patch) {
      const value = patch.rateQpm;
      if (value === null || typeof value === "number") {
        current.rateQpm = value;
        seen.add("rateQpm");
      }
    }
    if (!seen.has("enabled") && typeof patch.enabled === "boolean") {
      current.enabled = patch.enabled;
      seen.add("enabled");
    }

    byTool.set(change.targetId, current);
    seenFields.set(change.targetId, seen);
  }

  return byTool;
}

export function isOverridden(override: DerivedOverride | undefined): boolean {
  if (!override) return false;
  const hasDescription = override.description !== undefined && override.description !== null;
  const hasRate = override.rateQpm !== undefined && override.rateQpm !== null;
  return hasDescription || hasRate;
}

export function formatRateLimit(override: DerivedOverride | undefined): string | undefined {
  const qpm = override?.rateQpm;
  return qpm === undefined || qpm === null ? undefined : `${qpm}/min`;
}

export interface ToolFilterState {
  q: string;
  upstream: string;
  overridden: boolean;
}

/** Search covers name and description; a namespaced tool belongs to its prefix. */
export function filterTools(
  tools: readonly ToolDto[],
  filter: ToolFilterState,
  overrides: ReadonlyMap<string, DerivedOverride>,
): ToolDto[] {
  const q = filter.q.trim().toLowerCase();
  const overriddenOnly = filter.overridden;

  return tools.filter((tool) => {
    if (filter.upstream && upstreamOf(tool.name) !== filter.upstream) return false;
    if (overriddenOnly && !isOverridden(overrides.get(tool.name))) return false;
    if (!q) return true;
    return (
      tool.name.toLowerCase().includes(q) || (tool.description ?? "").toLowerCase().includes(q)
    );
  });
}

export function upstreamOf(toolName: string): string {
  const index = toolName.indexOf("__");
  return index === -1 ? "" : toolName.slice(0, index);
}

export interface ToolGroupShape {
  upstream: string;
  tools: ToolDto[];
}

/** Group in the API's sorted order; each group keeps that order too. */
export function groupToolsByUpstream(tools: readonly ToolDto[]): ToolGroupShape[] {
  const groups = new Map<string, ToolDto[]>();
  for (const tool of tools) {
    const upstream = upstreamOf(tool.name);
    const bucket = groups.get(upstream) ?? [];
    bucket.push(tool);
    groups.set(upstream, bucket);
  }
  return [...groups.entries()].map(([upstream, list]) => ({ upstream, tools: list }));
}
