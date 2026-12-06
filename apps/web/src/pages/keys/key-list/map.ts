// ApiKeyDto -> the row the key table renders.
//
// The status is clock-dependent (an expiry can pass while the page is open),
// so `now` is a parameter with a real-time default. That keeps the branch
// testable at a fixed instant instead of silently ageing out of coverage.

import type { ApiKeyDto } from "../../../api/types.ts";

export type KeyStatus = "active" | "revoked" | "expired";

export interface KeyRow {
  id: number;
  prefix: string;
  name: string;
  team: string;
  /** Joined owner email from GET /api/keys. */
  owner: string;
  /** Whether the current actor may revoke/rotate this key. */
  canManage: boolean;
  toolRole: string;
  status: KeyStatus;
  expiresAt: number | null;
  lastUsedAt: number | null;
  createdAt: number;
}

export interface KeySummary {
  total: number;
  active: number;
  revoked: number;
  expired: number;
}

export function keyStatus(
  key: Pick<ApiKeyDto, "revoked" | "expiresAt">,
  now = Date.now(),
): KeyStatus {
  if (key.revoked) return "revoked";
  if (key.expiresAt !== null && key.expiresAt <= now) return "expired";
  return "active";
}

export function keyStatusLabel(status: KeyStatus): string {
  switch (status) {
    case "active":
      return "有效";
    case "revoked":
      return "已吊销";
    case "expired":
      return "已过期";
  }
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** YYYY-MM-DD in local time; null means "never expires". */
export function formatDate(ts: number | null): string {
  if (ts === null) return "永不过期";
  const date = new Date(ts);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** YYYY-MM-DD HH:mm, or a truthful "never used" instead of an invented date. */
export function formatLastUsed(ts: number | null): string {
  if (ts === null) return "从未使用";
  return `${formatDate(ts)} ${pad(new Date(ts).getHours())}:${pad(new Date(ts).getMinutes())}`;
}

export function toKeyRow(key: ApiKeyDto, now = Date.now()): KeyRow {
  return {
    id: key.id,
    prefix: key.keyPrefix,
    name: key.name,
    team: key.team,
    owner: key.userEmail,
    canManage: key.canManage,
    toolRole: key.toolRole,
    status: keyStatus(key, now),
    expiresAt: key.expiresAt,
    lastUsedAt: key.lastUsedAt,
    createdAt: key.createdAt,
  };
}

export function summarizeKeys(rows: readonly KeyRow[]): KeySummary {
  const summary: KeySummary = { total: rows.length, active: 0, revoked: 0, expired: 0 };
  for (const row of rows) summary[row.status] += 1;
  return summary;
}
