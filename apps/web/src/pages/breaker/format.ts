// Breaker page view model.
//
// The page owns the clock: cards and rows receive pre-formatted strings, and the
// recovery countdown is computed once per response from the server's
// `generatedAt`. No component starts a timer, so a fixed story keeps testing the
// same branch forever and the page never drifts from the server's clock.
//
// The table's migration column deliberately keeps the raw state names
// (`closed → open`) while the event badge is Chinese — the same split the
// wireframe uses, and it matches circuit_breaker_events.from_state/to_state.

import type { BreakerStateDto, BreakerEventDto, BreakerUpstreamStateDto } from "../../api/types.ts";
import type { TagVariant } from "../../components/basics/Tag/Tag.tsx";
import type {
  BreakerLastEvent,
  BreakerState,
  BreakerStateCardProps,
} from "../../components/business/BreakerStateCard/BreakerStateCard.tsx";

export type BreakerRange = "7d" | "30d";

export type BreakerEventStateFilter = "" | BreakerStateDto;

/** The URL-backed filter state the route and the event table share. */
export interface BreakerFilterState {
  upstream: string;
  state: BreakerEventStateFilter;
  range: BreakerRange;
  page: number;
}

export const DEFAULT_BREAKER_FILTER: BreakerFilterState = {
  upstream: "",
  state: "",
  range: "7d",
  page: 1,
};

export function hasActiveEventFilters(filter: BreakerFilterState): boolean {
  return Boolean(filter.upstream || filter.state);
}

export const BREAKER_PAGE_SIZE = 20;

export const BREAKER_RANGE_OPTIONS: Array<{ value: BreakerRange; label: string }> = [
  { value: "7d", label: "7天" },
  { value: "30d", label: "30天" },
];

export const BREAKER_EVENT_STATE_OPTIONS: Array<{
  value: BreakerEventStateFilter;
  label: string;
}> = [
  { value: "", label: "全部事件" },
  { value: "open", label: "熔断" },
  { value: "half-open", label: "半开" },
  { value: "closed", label: "闭合" },
];

const RANGE_MS: Record<BreakerRange, number> = {
  "7d": 7 * 86_400_000,
  "30d": 30 * 86_400_000,
};

export function rangeToFrom(range: BreakerRange, now = Date.now()): number {
  return now - RANGE_MS[range];
}

export function rangeLabel(range: BreakerRange): string {
  return BREAKER_RANGE_OPTIONS.find((option) => option.value === range)?.label ?? "7天";
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** HH:mm:ss — the event table's 时间 column. */
export function formatClock(ts: number): string {
  const date = new Date(ts);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/** HH:mm — the card's "10:38 恢复" line. */
export function formatMinute(ts: number): string {
  const date = new Date(ts);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** MM-DD HH:mm:ss — a full timestamp for tooltips and mobile cards. */
export function formatFullTime(ts: number): string {
  const date = new Date(ts);
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${formatClock(ts)}`;
}

/** "刚刚" / "45s 前" / "1m 前" / "2h 前" / "3d 前"; `now` is injected. */
export function formatRelative(ts: number, now: number): string {
  const seconds = Math.max(0, Math.floor((now - ts) / 1000));
  if (seconds < 5) return "刚刚";
  if (seconds < 60) return `${seconds}s 前`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m 前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h 前`;
  return `${Math.floor(hours / 24)}d 前`;
}

/**
 * Seconds until the half-open probe, computed from the response's server clock.
 * `undefined` when the breaker is not open or the timestamp is missing.
 */
export function recoverySeconds(retryAt: number | null, generatedAt: number): number | undefined {
  if (retryAt === null) return undefined;
  return Math.max(0, Math.ceil((retryAt - generatedAt) / 1000));
}

export function stateLabel(state: BreakerStateDto): string {
  if (state === "closed") return "闭合";
  if (state === "half-open") return "半开";
  return "熔断";
}

export function stateTagVariant(state: BreakerStateDto): TagVariant {
  if (state === "closed") return "success";
  if (state === "half-open") return "warning";
  return "danger";
}

function asState(value: string): BreakerState | undefined {
  return value === "closed" || value === "half-open" || value === "open" ? value : undefined;
}

function lastEvent(event: BreakerEventDto | null): BreakerLastEvent | undefined {
  if (!event) return undefined;
  const to = asState(event.to);
  if (!to) return undefined;
  return {
    time: formatClock(event.ts),
    from: asState(event.from),
    to,
    reason: event.reason || undefined,
  };
}

/** `now` is the response's `generatedAt`, not the browser clock. */
export function toBreakerCard(entry: BreakerUpstreamStateDto, now: number): BreakerStateCardProps {
  const event = lastEvent(entry.lastEvent);
  const recoveredAt =
    entry.state === "closed" && entry.lastEvent?.to === "closed"
      ? formatMinute(entry.lastEvent.ts)
      : undefined;

  return {
    name: entry.upstream,
    state: entry.state,
    consecutiveFailures: entry.consecutiveFailures,
    failureThreshold: entry.failureThreshold,
    recoverySeconds: entry.state === "open" ? recoverySeconds(entry.retryAt, now) : undefined,
    probeAgo:
      entry.state === "half-open" && entry.lastProbeAt !== null
        ? formatRelative(entry.lastProbeAt, now)
        : undefined,
    recoveredAt,
    lastEvent: event,
    note: entry.enabled ? undefined : "上游已下线，熔断状态仅供参考",
  };
}

export interface BreakerEventRow {
  id: string;
  time: string;
  timestamp: number;
  state: BreakerStateDto;
  stateLabel: string;
  upstream: string;
  transition: string;
  reason: string;
}

export function toEventRow(event: BreakerEventDto, index: number): BreakerEventRow {
  const to = asState(event.to) ?? "closed";
  return {
    id: `${event.ts}-${event.upstream}-${event.to}-${index}`,
    time: formatClock(event.ts),
    timestamp: event.ts,
    state: to,
    stateLabel: stateLabel(to),
    upstream: event.upstream,
    transition: `${event.from || "?"} → ${event.to || "?"}`,
    reason: event.reason || "—",
  };
}

export function pageCount(total: number, limit = BREAKER_PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / limit));
}

export function eventsSummary(total: number, range: BreakerRange): string {
  return `${rangeLabel(range)} · 共 ${total.toLocaleString("zh-CN")} 条熔断事件`;
}
