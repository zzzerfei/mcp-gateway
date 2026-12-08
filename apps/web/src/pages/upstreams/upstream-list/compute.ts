// Pure upstream-list derivations.
//
// Health is three axes, not one: `enabled`, the probe result `lastStatus`, and
// the in-process breaker state. The page merges them into the five labels the
// console speaks (健康 / 降级 / 熔断 / 已下线 / 未探测). Keeping the merge here —
// pure, node-testable — is what lets the table, the drawer, the summary cards
// and the Dashboard count agree on the same word for the same row (AC-12).
//
// Precedence: offline → breaker → degraded → unknown → healthy. Offline wins
// because a disabled upstream has no running state to report; breaker wins over
// degraded because "waiting for the half-open probe" is a stronger fact than a
// stale down probe.

import type { BreakerStateDto, ToolDto, UpstreamDto } from "../../../api/types.ts";
import type { UpstreamHealthStatus } from "../../../components/business/UpstreamStatusCard/UpstreamStatusCard.tsx";

export interface UpstreamCompositeInput {
  enabled: boolean;
  /** Wire values are "unknown" | "up" | "down"; typed loosely so an unmapped
   *  future value degrades to 未探测 instead of silently claiming healthy. */
  lastStatus: string;
  /** Absent while the breaker query is still loading or has failed. */
  breaker?: BreakerStateDto | null;
}

export function compositeUpstreamStatus({
  enabled,
  lastStatus,
  breaker,
}: UpstreamCompositeInput): UpstreamHealthStatus {
  if (!enabled) return "offline";
  if (breaker === "open") return "breaker";
  if (breaker === "half-open" || lastStatus === "down") return "degraded";
  if (lastStatus !== "up") return "unknown";
  return "healthy";
}

export interface UpstreamStatusView {
  status: UpstreamHealthStatus;
  /** Optional label override; the composite states now carry their own words. */
  label?: string;
}

export function upstreamStatusView(
  upstream: UpstreamDto,
  breaker?: BreakerStateDto | null,
): UpstreamStatusView {
  return {
    status: compositeUpstreamStatus({
      enabled: upstream.enabled,
      lastStatus: upstream.lastStatus,
      breaker,
    }),
  };
}

export interface UpstreamSummary {
  healthy: number;
  degraded: number;
  breaker: number;
  offline: number;
  unknown: number;
}

export const UPSTREAM_STATUS_LABEL: Record<UpstreamHealthStatus, string> = {
  healthy: "健康",
  degraded: "降级",
  breaker: "熔断",
  offline: "已下线",
  unknown: "未探测",
};

export function summarizeUpstreams(
  upstreams: readonly UpstreamDto[],
  breakerByUpstream?: ReadonlyMap<string, BreakerStateDto | null | undefined>,
): UpstreamSummary {
  const summary: UpstreamSummary = {
    healthy: 0,
    degraded: 0,
    breaker: 0,
    offline: 0,
    unknown: 0,
  };
  for (const upstream of upstreams) {
    const { status } = upstreamStatusView(upstream, breakerByUpstream?.get(upstream.name));
    if (status === "unknown") summary.unknown += 1;
    else if (status === "degraded") summary.degraded += 1;
    else if (status === "breaker") summary.breaker += 1;
    else if (status === "offline") summary.offline += 1;
    else summary.healthy += 1;
  }
  return summary;
}

/** Human relative time for the "最近探测" cell / drawer. */
export function formatRelativeTime(ts: number | null, now = Date.now()): string {
  if (ts === null) return "尚未探测";
  const seconds = Math.max(0, Math.round((now - ts) / 1000));
  if (seconds < 60) return `${seconds}s 前`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m 前`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h 前`;
  return `${Math.round(hours / 24)}d 前`;
}

/**
 * Five-segment visual for the breaker card. The API exposes current state and
 * failure count, not a persisted five-probe history; this is a deterministic
 * illustration of "how close to open / how recently it opened", not a claim
 * that the last five probes were exactly these states.
 */
export function breakerTimelineFor(
  state: BreakerStateDto | null | undefined,
  failures = 0,
): BreakerStateDto[] {
  if (state === "open") return ["closed", "closed", "half-open", "open", "open"];
  if (state === "half-open") return ["closed", "closed", "closed", "half-open", "half-open"];
  if (state === "closed" && failures > 0) {
    return ["closed", "closed", "closed", "closed", "half-open"];
  }
  return ["closed", "closed", "closed", "closed", "closed"];
}

/** Tool snapshots are namespaced `upstream__tool`; count by prefix. */
export function toolCountsByUpstream(tools: readonly ToolDto[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const tool of tools) {
    const index = tool.name.indexOf("__");
    if (index === -1) continue;
    const upstream = tool.name.slice(0, index);
    counts.set(upstream, (counts.get(upstream) ?? 0) + 1);
  }
  return counts;
}
