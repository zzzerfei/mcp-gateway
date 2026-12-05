// Pure report arithmetic: range -> API params, timeseries -> the four chart
// variants, and the summary lines under each card.
//
// The timeseries endpoint fills every bucket including the boundaries (25
// hourly points for 1d, 8 daily points for 7d). The charts want a readable
// density: 2-hour bars for a day, one bar per day for a week, and five-day
// groups for a month. Grouping by position is safe because the endpoint
// promises a sorted, contiguous series.

import type { StatsOverview, TimeseriesPoint } from "../../../api/types.ts";
import type { ChartDatum, ChartTone } from "../../../components/composites/Chart/Chart.tsx";

export type ReportRange = "1d" | "7d" | "30d";

export const DEFAULT_REPORT_RANGE: ReportRange = "7d";

export const REPORT_RANGE_OPTIONS: Array<{ value: ReportRange; label: string }> = [
  { value: "1d", label: "1天" },
  { value: "7d", label: "7天" },
  { value: "30d", label: "30天" },
];

export interface ReportParams {
  days: number;
  bucket: "hour" | "day";
}

export function reportParams(range: ReportRange): ReportParams {
  if (range === "1d") return { days: 1, bucket: "hour" };
  if (range === "30d") return { days: 30, bucket: "day" };
  return { days: 7, bucket: "day" };
}

export function rangeLabel(range: ReportRange): string {
  if (range === "1d") return "近 1 天";
  if (range === "30d") return "近 30 天";
  return "近 7 天";
}

export interface ReportBucket {
  label: string;
  total: number;
  fails: number;
  sensitive: number;
}

function hourLabel(ts: number): string {
  return String(new Date(ts).getHours()).padStart(2, "0");
}

function dayLabel(ts: number): string {
  const date = new Date(ts);
  return `${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function sumGroup(points: TimeseriesPoint[]): Omit<ReportBucket, "label"> {
  return points.reduce(
    (total, point) => ({
      total: total.total + point.total,
      fails: total.fails + point.fails,
      sensitive: total.sensitive + point.sensitive,
    }),
    { total: 0, fails: 0, sensitive: 0 },
  );
}

/** Group the contiguous API series into the chart's buckets. */
export function bucketSeries(
  points: TimeseriesPoint[] | undefined,
  range: ReportRange,
): ReportBucket[] {
  const series = points ?? [];
  if (series.length === 0) return [];

  if (range === "1d") {
    const recent = series.slice(-24);
    const out: ReportBucket[] = [];
    for (let index = 0; index < recent.length; index += 2) {
      out.push({ label: hourLabel(recent[index].ts), ...sumGroup(recent.slice(index, index + 2)) });
    }
    return out;
  }

  if (range === "7d") {
    return series.slice(-7).map((point) => ({ label: dayLabel(point.ts), ...sumGroup([point]) }));
  }

  const recent = series.slice(-30);
  const out: ReportBucket[] = [];
  for (let index = 0; index < recent.length; index += 5) {
    const group = recent.slice(index, index + 5);
    out.push({ label: dayLabel(group[0].ts), ...sumGroup(group) });
  }
  return out;
}

function failPctOf(bucket: Pick<ReportBucket, "total" | "fails">): number {
  return bucket.total ? Number(((100 * bucket.fails) / bucket.total).toFixed(1)) : 0;
}

const DANGER_FAILURE_PCT = 10;

export function toTrendData(
  points: TimeseriesPoint[] | undefined,
  range: ReportRange,
): ChartDatum[] {
  return bucketSeries(points, range).map((bucket) => ({
    label: bucket.label,
    value: bucket.total,
    tone: (failPctOf(bucket) >= DANGER_FAILURE_PCT ? "danger" : "default") as ChartTone,
  }));
}

export function toFailureData(
  points: TimeseriesPoint[] | undefined,
  range: ReportRange,
): ChartDatum[] {
  return bucketSeries(points, range).map((bucket) => ({
    label: bucket.label,
    value: failPctOf(bucket),
  }));
}

export function toSensitiveData(
  points: TimeseriesPoint[] | undefined,
  range: ReportRange,
): ChartDatum[] {
  return bucketSeries(points, range).map((bucket) => ({
    label: bucket.label,
    value: bucket.sensitive,
  }));
}

/** Horizontal ranking; the card shows the worst handful, not every upstream. */
export function toP95Data(overview: StatsOverview | undefined): ChartDatum[] {
  return [...(overview?.p95ByUpstream ?? [])]
    .sort((a, b) => b.p95Ms - a.p95Ms)
    .slice(0, 6)
    .map((row) => ({ label: row.upstream, value: row.p95Ms }));
}

export function overallFailurePct(overview: StatsOverview | undefined): number {
  if (!overview || overview.totalCalls === 0) return 0;
  return Number(((100 * overview.totalFails) / overview.totalCalls).toFixed(1));
}

export function trendFootnote(overview: StatsOverview | undefined, range: ReportRange): string {
  if (!overview) return rangeLabel(range);
  return `${rangeLabel(range)} · 共 ${overview.totalCalls.toLocaleString("en-US")} 次调用 · 失败 ${overview.totalFails.toLocaleString("en-US")} 次`;
}

export function failureFootnote(overview: StatsOverview | undefined, range: ReportRange): string {
  const pct = overallFailurePct(overview);
  const fails = overview?.totalFails ?? 0;
  return `${rangeLabel(range)}失败率 ${pct}% · 失败 ${fails.toLocaleString("en-US")} 次`;
}

export function sensitiveTotal(points: TimeseriesPoint[] | undefined): number {
  return (points ?? []).reduce((total, point) => total + point.sensitive, 0);
}

export function sensitiveFootnote(
  points: TimeseriesPoint[] | undefined,
  range: ReportRange,
): string {
  return `${rangeLabel(range)}触达 ${sensitiveTotal(points).toLocaleString("en-US")} 次 · 均为脱敏后统计`;
}

export function p95Footnote(overview: StatsOverview | undefined): string {
  const count = overview?.p95ByUpstream.length ?? 0;
  return count > 0
    ? `按上游聚合 · 取 P95（非均值）· ${count} 个上游`
    : "按上游聚合 · 取 P95（非均值）";
}

/** A range with zero calls gets empty charts, not a flat line at zero. */
export function hasCalls(overview: StatsOverview | undefined): boolean {
  return (overview?.totalCalls ?? 0) > 0;
}

export function toTopToolRows(overview: StatsOverview | undefined): StatsOverview["topTools"] {
  return overview?.topTools ?? [];
}

export function toTopUserRows(overview: StatsOverview | undefined): StatsOverview["topUsers"] {
  return overview?.topUsers ?? [];
}
