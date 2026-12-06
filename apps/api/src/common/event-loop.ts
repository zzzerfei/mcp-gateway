import { monitorEventLoopDelay } from "node:perf_hooks";

// QPS and error rate cannot tell you the event loop is blocked. The histogram
// measures delay in nanoseconds; p99 is what actually pages a human.
const histogram = monitorEventLoopDelay({ resolution: 10 });
histogram.enable();

function percentile(p: number): number {
  const value = histogram.percentile(p);
  return Number.isFinite(value) ? Math.round(value / 1e6) : 0; // ns -> ms
}

export function eventLoopStats(): { p50Ms: number; p95Ms: number; p99Ms: number; maxMs: number } {
  return {
    p50Ms: percentile(50),
    p95Ms: percentile(95),
    p99Ms: percentile(99),
    maxMs: Math.round(histogram.max / 1e6),
  };
}
