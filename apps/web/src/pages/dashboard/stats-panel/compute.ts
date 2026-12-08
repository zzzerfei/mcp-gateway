// Pure dashboard arithmetic, kept out of the component so the basic cases
// (zero calls, empty samples) are cheap node tests rather than stories.

import type {
  ApiKeyDto,
  BreakerUpstreamStateDto,
  StatsOverview,
  TimeseriesPoint,
} from "../../../api/types.ts";
import type { ChartDatum } from "../../../components/composites/Chart/Chart.tsx";

/** Percentage with one decimal; zero calls is 0%, never NaN. */
export function failureRatePct(overview: StatsOverview | undefined): number {
  if (!overview || overview.totalCalls === 0) return 0;
  return Number(((overview.totalFails / overview.totalCalls) * 100).toFixed(1));
}

/**
 * The highest upstream p95. Live metrics cover this process's samples; the
 * audit aggregate covers everything in the range, so fall back to it when the
 * process restarted recently (live samples are in-memory only).
 */
export function maxP95Ms(overview: StatsOverview | undefined): number {
  if (!overview) return 0;
  const values = [
    ...overview.liveMetrics.byUpstream.map((row) => row.p95Ms),
    ...overview.p95ByUpstream.map((row) => row.p95Ms),
  ];
  return values.length > 0 ? Math.round(Math.max(...values)) : 0;
}

/** "熔断上游" counts breaker-open upstreams, not every failed probe. */
export function breakerUpstreamCount(upstreams: BreakerUpstreamStateDto[] | undefined): number {
  return (upstreams ?? []).filter((upstream) => upstream.state === "open").length;
}

/** Keys that are neither revoked nor past their expiry; `now` is injectable. */
export function activeKeyCount(keys: ApiKeyDto[] | undefined, now = Date.now()): number {
  return (keys ?? []).filter(
    (key) => !key.revoked && (key.expiresAt === null || key.expiresAt > now),
  ).length;
}

/**
 * The API returns 24 hourly buckets. The chart shows 2-hour groups (12 bars):
 * 24 axis labels are unreadable at 390px, and the wireframe's density is closer
 * to a dozen bars. Grouping by index is safe because the endpoint promises a
 * sorted, contiguous hourly series. A bucket whose failure share is ≥10% is
 * drawn in the danger tone.
 */
export function toTrendData(points: TimeseriesPoint[] | undefined): ChartDatum[] {
  const series = points ?? [];
  const out: ChartDatum[] = [];

  for (let index = 0; index < series.length; index += 2) {
    const first = series[index];
    const second = series[index + 1];
    const total = first.total + (second?.total ?? 0);
    const fails = first.fails + (second?.fails ?? 0);

    out.push({
      label: String(new Date(first.ts).getHours()).padStart(2, "0"),
      value: total,
      tone: total > 0 && fails / total >= 0.1 ? "danger" : "default",
    });
  }

  return out;
}

/** Footnote for the trend card: peak bucket and failed calls across the range. */
export function trendSummary(points: TimeseriesPoint[] | undefined): string {
  if (!points || points.length === 0) return "暂无调用";
  let peak = 0;
  let fails = 0;
  for (const point of points) {
    peak = Math.max(peak, point.total);
    fails += point.fails;
  }
  return `峰值 ${peak} 次/时 · 失败 ${fails} 次`;
}
