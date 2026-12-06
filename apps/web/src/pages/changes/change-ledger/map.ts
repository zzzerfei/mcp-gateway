// ChangeDto -> the frozen ChangeTable / SidePanelDetail / DiffSummary
// contracts, plus the filter vocabulary the URL and the form share.
//
// The backend records target types in snake_case (`role_rules`, `api_key`, …)
// and actions as free text. The table knows three action variants and five
// object types, so the mapping is explicit here rather than leaking a second
// vocabulary into the page. Summaries are composed in Chinese from the
// before/after snapshots; `diffSummary` remains the fallback for shapes this
// page does not know how to phrase.

import type { ChangeDto, ChangePageDto } from "../../../api/types.ts";
import type {
  ChangeAction,
  ChangeObjectType,
  ChangeRecord,
} from "../../../components/business/ChangeTable/ChangeTable.tsx";
import type { DiffEntry } from "../../../components/composites/DiffSummary/DiffSummary.tsx";
import type { KeyValueItem } from "../../../components/composites/KeyValueList/KeyValueList.tsx";

export type ChangeObjectFilter =
  | ""
  | "role_rules"
  | "api_key"
  | "upstream"
  | "tool_override"
  | "settings";

export type ChangeActionFilter = "" | "create" | "update" | "revoke" | "rollback" | "disable";

export type ChangeRange = "24h" | "7d" | "30d" | "all";

export interface ChangeFilterState {
  actor: string;
  objectType: ChangeObjectFilter;
  action: ChangeActionFilter;
  range: ChangeRange;
  page: number;
}

export const DEFAULT_CHANGE_FILTER: ChangeFilterState = {
  actor: "",
  objectType: "",
  action: "",
  range: "7d",
  page: 1,
};

export const CHANGE_PAGE_SIZE = 20;

export const CHANGE_OBJECT_OPTIONS: Array<{ value: ChangeObjectFilter; label: string }> = [
  { value: "", label: "全部对象" },
  { value: "role_rules", label: "权限规则" },
  { value: "api_key", label: "API Key" },
  { value: "upstream", label: "上游服务" },
  { value: "tool_override", label: "工具覆写" },
  { value: "settings", label: "系统设置" },
];

export const CHANGE_ACTION_OPTIONS: Array<{ value: ChangeActionFilter; label: string }> = [
  { value: "", label: "全部动作" },
  { value: "create", label: "新建" },
  { value: "update", label: "更新" },
  { value: "revoke", label: "吊销" },
  { value: "rollback", label: "回滚" },
  { value: "disable", label: "下线" },
];

export const CHANGE_RANGE_OPTIONS: Array<{ value: ChangeRange; label: string }> = [
  { value: "24h", label: "近 24 小时" },
  { value: "7d", label: "近 7 天" },
  { value: "30d", label: "近 30 天" },
  { value: "all", label: "全部时间" },
];

const RANGE_MS: Record<Exclude<ChangeRange, "all">, number> = {
  "24h": 86_400_000,
  "7d": 7 * 86_400_000,
  "30d": 30 * 86_400_000,
};

export function rangeLabel(range: ChangeRange): string {
  return CHANGE_RANGE_OPTIONS.find((option) => option.value === range)?.label ?? "近 7 天";
}

/** `now` is injectable so the URL mapping can be tested without a clock. */
export function rangeToFrom(range: ChangeRange, now = Date.now()): number | undefined {
  if (range === "all") return undefined;
  return now - RANGE_MS[range];
}

export function hasActiveFilters(filter: ChangeFilterState): boolean {
  return Boolean(filter.actor || filter.objectType || filter.action);
}

const OBJECT_TYPE_LABEL: Record<string, string> = {
  role_rules: "权限规则",
  api_key: "API Key",
  upstream: "上游服务",
  tool_override: "工具覆写",
  settings: "系统设置",
};

export function objectTypeLabel(targetType: string): string {
  return OBJECT_TYPE_LABEL[targetType] ?? targetType;
}

const OBJECT_TYPE_TO_CHANGE: Record<string, ChangeObjectType> = {
  role_rules: "role-rule",
  api_key: "key",
  upstream: "upstream",
  tool_override: "tool",
  settings: "setting",
};

export function toChangeObjectType(targetType: string): ChangeObjectType {
  // Unknown types borrow the setting shape: it never offers rollback, which is
  // the safe default for a snapshot the page cannot interpret.
  return OBJECT_TYPE_TO_CHANGE[targetType] ?? "setting";
}

const ACTION_LABEL: Record<string, string> = {
  create: "新建",
  update: "更新",
  revoke: "吊销",
  rotate: "轮换",
  rollback: "回滚",
  disable: "下线",
  refresh: "刷新",
};

export function actionLabel(action: string): string {
  return ACTION_LABEL[action] ?? action;
}

export function toChangeAction(action: string): ChangeAction {
  if (action === "revoke") return "revoke";
  if (action === "rollback") return "rollback";
  return "update";
}

export function formatChangeTime(ts: number): string {
  const date = new Date(ts);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${month}-${day} ${hours}:${minutes}`;
}

/**
 * The table cell is narrow and the actor is usually an email; the local part
 * fits and still distinguishes operators in a single-tenant console. The
 * detail drawer keeps the full address.
 */
export function shortActor(actor: string): string {
  const at = actor.indexOf("@");
  return at > 0 ? actor.slice(0, at) : actor;
}

export function objectLabel(change: ChangeDto): string {
  if (change.targetType === "api_key") {
    const after = asRecord(change.after);
    // The issue response only has a placeholder row id, but the snapshot
    // carries the key prefix — that is the stable, human-readable identity.
    const prefix = typeof after?.keyPrefix === "string" ? after.keyPrefix : undefined;
    if (change.action === "create" && prefix) return `API Key · ${prefix}`;
    return `API Key · #${change.targetId}`;
  }
  return `${objectTypeLabel(change.targetType)} · ${change.targetId}`;
}

export interface SnapshotRule {
  effect: "allow" | "deny";
  pattern: string;
  memo?: string;
}

function isRule(
  value: unknown,
): value is { effect: "allow" | "deny"; pattern: string; memo?: string } {
  if (value === null || typeof value !== "object") return false;
  const rule = value as Record<string, unknown>;
  return (rule.effect === "allow" || rule.effect === "deny") && typeof rule.pattern === "string";
}

/** The rollback endpoint and the preview both consume this shape. */
export function rulesFromSnapshot(value: unknown): SnapshotRule[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRule).map((rule) => ({
    effect: rule.effect,
    pattern: rule.pattern,
    memo: typeof rule.memo === "string" ? rule.memo : undefined,
  }));
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function snapshotText(value: unknown): string {
  if (value === undefined || value === null) return "—";
  if (typeof value === "string") return value || "—";
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

function listPatterns(rules: SnapshotRule[]): string {
  if (rules.length === 0) return "—";
  const shown = rules.slice(0, 2).map((rule) => `${rule.effect} ${rule.pattern}`);
  return rules.length > shown.length
    ? `${shown.join("、")} 等 ${rules.length} 条`
    : shown.join("、");
}

function ruleDelta(change: ChangeDto): { added: SnapshotRule[]; removed: SnapshotRule[] } {
  const before = rulesFromSnapshot(change.before);
  const after = rulesFromSnapshot(change.after);
  const beforeKeys = new Set(before.map((rule) => `${rule.effect}:${rule.pattern}`));
  const afterKeys = new Set(after.map((rule) => `${rule.effect}:${rule.pattern}`));
  return {
    added: after.filter((rule) => !beforeKeys.has(`${rule.effect}:${rule.pattern}`)),
    removed: before.filter((rule) => !afterKeys.has(`${rule.effect}:${rule.pattern}`)),
  };
}

/** One line for the table's summary column. */
export function summarizeChange(change: ChangeDto): string {
  const after = asRecord(change.after);

  if (change.targetType === "role_rules") {
    const { added, removed } = ruleDelta(change);
    const parts: string[] = [];
    if (added.length > 0) parts.push(`新增 ${listPatterns(added)}`);
    if (removed.length > 0) parts.push(`移除 ${listPatterns(removed)}`);
    if (parts.length === 0) {
      parts.push(`规则更新（${rulesFromSnapshot(change.after).length} 条）`);
    }
    return parts.join("；");
  }

  if (change.targetType === "api_key") {
    if (change.action === "create") {
      const name = typeof after?.name === "string" && after.name ? ` · ${after.name}` : "";
      return `签发 Key${name}${after?.toolRole ? `（角色 ${String(after.toolRole)}）` : ""}`;
    }
    if (change.action === "revoke") {
      return `吊销原因：${after?.reason ? String(after.reason) : "—"}`;
    }
    if (change.action === "update") {
      const graceMs = typeof after?.graceMs === "number" ? after.graceMs : null;
      return graceMs ? `轮换 Key，宽限期 ${Math.round(graceMs / 3_600_000)} 小时` : "轮换 Key";
    }
  }

  if (change.targetType === "upstream") {
    if (change.action === "create") {
      const details = [
        after?.url === undefined ? undefined : String(after.url),
        typeof after?.tools === "number" ? `${after.tools} 个工具` : undefined,
      ].filter((part): part is string => part !== undefined);
      return `注册上游${details.length > 0 ? `（${details.join("，")}）` : ""}`;
    }
    if (change.action === "disable") return "下线上游";
  }

  if (change.targetType === "tool_override") {
    if (after?.enabled === false) return "下线工具";
    if (after?.enabled === true) return "恢复工具";
    if (typeof after?.rateQpm === "number") return `设置限流 ${after.rateQpm}/min`;
    if (after && "description" in after) return "覆写工具描述";
  }

  if (change.targetType === "settings") {
    return `${change.targetId}：${snapshotText(change.before)} → ${snapshotText(change.after)}`;
  }

  return change.diffSummary || "—";
}

export function toChangeRecord(change: ChangeDto): ChangeRecord {
  return {
    id: String(change.id),
    time: formatChangeTime(change.ts),
    actor: shortActor(change.actor),
    objectType: toChangeObjectType(change.targetType),
    objectLabel: objectLabel(change),
    action: toChangeAction(change.action),
    summary: summarizeChange(change),
  };
}

/** Metadata block for the detail drawer. */
export function changeMetaItems(change: ChangeDto): KeyValueItem[] {
  const after = asRecord(change.after);
  // The issue endpoint records the placeholder row id (-1) rather than the
  // inserted id; the snapshot's name/prefix is the useful identity there.
  const keyIssue = change.targetType === "api_key" && change.action === "create";
  const idLabel = keyIssue ? "用途名称" : "对象 ID";
  const idValue = keyIssue
    ? String(after?.name ?? after?.keyPrefix ?? change.targetId)
    : change.targetId;

  return [
    { label: "时间", value: formatChangeTime(change.ts) },
    { label: "操作人", value: change.actor },
    { label: "对象", value: objectLabel(change) },
    { label: idLabel, value: idValue },
    { label: "动作", value: actionLabel(change.action) },
    { label: "来源 IP", value: change.actorIp || "—", mono: true },
    { label: "记录摘要", value: change.diffSummary || summarizeChange(change), mono: false },
  ];
}

/**
 * Pairwise before/after rows for DiffSummary. Role rules compare as a set of
 * effect+pattern rules so the drawer answers "what gained / lost"; every other
 * object type compares the snapshot object key by key.
 */
export function detailEntries(change: ChangeDto): DiffEntry[] {
  if (change.targetType === "role_rules") {
    const before = rulesFromSnapshot(change.before);
    const after = rulesFromSnapshot(change.after);
    const { added, removed } = ruleDelta(change);
    return [
      {
        label: "规则数",
        before: String(before.length),
        after: String(after.length),
        changed: before.length !== after.length,
      },
      {
        label: "新增规则",
        before: "—",
        after: listPatterns(added),
        changed: added.length > 0,
      },
      {
        label: "移除规则",
        before: listPatterns(removed),
        after: "—",
        changed: removed.length > 0,
      },
    ];
  }

  const before = asRecord(change.before);
  const after = asRecord(change.after);
  if (!before && !after) {
    const beforeText = snapshotText(change.before);
    const afterText = snapshotText(change.after);
    return [
      {
        label: "值",
        before: beforeText,
        after: afterText,
        changed: beforeText !== afterText,
      },
    ];
  }

  const keys = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])].sort();
  return keys.map((key) => {
    const beforeText = snapshotText(before?.[key]);
    const afterText = snapshotText(after?.[key]);
    return {
      label: key,
      before: beforeText,
      after: afterText,
      changed: beforeText !== afterText,
    };
  });
}

export function isRollbackable(change: ChangeDto): boolean {
  return (
    change.targetType === "role_rules" &&
    (change.action === "update" || change.action === "rollback")
  );
}

export function pageCount(total: number, limit = CHANGE_PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / limit));
}

export function summaryText(
  page: Pick<ChangePageDto, "total"> | undefined,
  filter: ChangeFilterState,
): string {
  const total = page?.total ?? 0;
  const suffix = hasActiveFilters(filter) ? "筛选后" : "共";
  return `${rangeLabel(filter.range)} · ${suffix} ${total.toLocaleString("zh-CN")} 条变更`;
}
