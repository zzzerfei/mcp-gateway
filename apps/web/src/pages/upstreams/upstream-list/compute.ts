// Pure upstream-list derivations. The API exposes lastStatus ("unknown" |
// "up" | "down") and enabled, not a live breaker state — the UI maps only what
// it actually receives instead of inventing a "熔断" card it cannot justify.
//
// "unknown" gets a neutral grey dot and the label 未探测. Mapping it to healthy
// would paint a green dot on a fact the API never reported; mapping it to
// offline would claim the upstream is disabled. The grey "offline" dot styling
// is the closest available visual, with the label carrying the real meaning.

import type { UpstreamDto, ToolDto } from "../../../api/types.ts";
import type { UpstreamHealthStatus } from "../../../components/business/UpstreamStatusCard/UpstreamStatusCard.tsx";

export interface UpstreamStatusView {
  status: UpstreamHealthStatus;
  /** Distinguishes "never probed" from a healthy probe without faking it. */
  label?: string;
}

export function upstreamStatusView(upstream: UpstreamDto): UpstreamStatusView {
  if (!upstream.enabled) return { status: "offline" };
  if (upstream.lastStatus === "down") return { status: "degraded" };
  if (upstream.lastStatus === "up") return { status: "healthy" };
  return { status: "offline", label: "未探测" };
}

export interface UpstreamSummary {
  healthy: number;
  degraded: number;
  offline: number;
  unknown: number;
}

export function summarizeUpstreams(upstreams: readonly UpstreamDto[]): UpstreamSummary {
  const summary: UpstreamSummary = { healthy: 0, degraded: 0, offline: 0, unknown: 0 };
  for (const upstream of upstreams) {
    if (upstream.enabled && upstream.lastStatus === "unknown") {
      summary.unknown += 1;
      continue;
    }
    const { status } = upstreamStatusView(upstream);
    if (status === "degraded") summary.degraded += 1;
    else if (status === "offline") summary.offline += 1;
    else summary.healthy += 1;
  }
  return summary;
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
