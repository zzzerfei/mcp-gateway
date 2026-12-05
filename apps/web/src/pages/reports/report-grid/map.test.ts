import { describe, expect, it } from "vitest";
import type { StatsOverview, TimeseriesPoint } from "../../../api/types.ts";
import {
  bucketSeries,
  failureFootnote,
  hasCalls,
  overallFailurePct,
  reportParams,
  sensitiveFootnote,
  toFailureData,
  toP95Data,
  toSensitiveData,
  toTrendData,
  trendFootnote,
} from "./map.ts";

function point(patch: Partial<TimeseriesPoint> = {}): TimeseriesPoint {
  return { ts: 0, total: 0, fails: 0, failPct: 0, sensitive: 0, ...patch };
}

function overview(patch: Partial<StatsOverview> = {}): StatsOverview {
  return {
    days: 7,
    totalCalls: 0,
    totalFails: 0,
    topTools: [],
    p95ByUpstream: [],
    topUsers: [],
    rbacMode: "enforce",
    wouldForbidCount: 0,
    liveMetrics: { total: 0, fails: 0, byUpstream: [] },
    ...patch,
  };
}

const HOURS = Array.from({ length: 25 }, (_, index) =>
  point({
    ts: new Date(2026, 11, 5, index % 24, 0).getTime(),
    total: index,
    fails: index % 3 === 0 ? 1 : 0,
    sensitive: index % 4 === 0 ? 2 : 0,
  }),
);

const DAYS = Array.from({ length: 8 }, (_, index) =>
  point({
    ts: new Date(2026, 10, 28 + index).getTime(),
    total: (index + 1) * 10,
    fails: index,
    sensitive: index * 2,
  }),
);

describe("report params", () => {
  it("maps each range to its days/bucket", () => {
    expect(reportParams("1d")).toEqual({ days: 1, bucket: "hour" });
    expect(reportParams("7d")).toEqual({ days: 7, bucket: "day" });
    expect(reportParams("30d")).toEqual({ days: 30, bucket: "day" });
  });
});

describe("bucket series", () => {
  it("groups 24 hourly buckets into 12 two-hour buckets", () => {
    const buckets = bucketSeries(HOURS, "1d");
    expect(buckets).toHaveLength(12);
    // The series starts one hour before the window and ends at the current
    // hour; the oldest partial bucket is dropped, then pairs are grouped.
    expect(buckets[0]).toEqual({ label: "01", total: 3, fails: 0, sensitive: 0 });
    expect(buckets[11]).toEqual({ label: "23", total: 47, fails: 1, sensitive: 2 });
  });

  it("takes the last seven daily buckets for a week and labels by date", () => {
    const buckets = bucketSeries(DAYS, "7d");
    expect(buckets).toHaveLength(7);
    expect(buckets[0].label).toBe("11-29");
    expect(buckets[6].label).toBe("12-05");
  });

  it("groups a month into five-day buckets", () => {
    const month = Array.from({ length: 31 }, (_, index) =>
      point({
        ts: new Date(2026, 10, 5 + index).getTime(),
        total: 1,
        fails: 0,
        sensitive: 1,
      }),
    );
    const buckets = bucketSeries(month, "30d");
    expect(buckets).toHaveLength(6);
    expect(buckets[0]).toEqual({ label: "11-06", total: 5, fails: 0, sensitive: 5 });
    expect(buckets[5].total).toBe(5);
  });

  it("treats an absent series as empty", () => {
    expect(bucketSeries(undefined, "7d")).toEqual([]);
  });
});

describe("chart data", () => {
  it("draws a bucket in the danger tone when its failure share reaches 10%", () => {
    const data = toTrendData(DAYS, "7d");
    expect(data[0]).toMatchObject({ label: "11-29", value: 20, tone: "default" });
    const dangerous = toTrendData(
      [point({ ts: new Date(2026, 11, 5).getTime(), total: 10, fails: 1 })],
      "7d",
    );
    expect(dangerous[0].tone).toBe("danger");
  });

  it("returns one failure percentage per bucket, never NaN", () => {
    const data = toFailureData(DAYS, "7d");
    expect(data[0].value).toBe(5);
    expect(data[6].value).toBe(8.8);
    expect(toFailureData([point()], "7d")[0].value).toBe(0);
  });

  it("returns sensitive counts per bucket", () => {
    expect(toSensitiveData(DAYS, "7d")[6].value).toBe(14);
    expect(toSensitiveData(undefined, "7d")).toEqual([]);
  });

  it("ranks p95 worst-first and caps the list", () => {
    const data = toP95Data(
      overview({
        p95ByUpstream: Array.from({ length: 9 }, (_, index) => ({
          upstream: `up-${index}`,
          count: 10,
          p95Ms: index * 100,
        })),
      }),
    );
    expect(data).toHaveLength(6);
    expect(data[0]).toEqual({ label: "up-8", value: 800 });
    expect(toP95Data(undefined)).toEqual([]);
  });
});

describe("footnotes", () => {
  it("summarises calls and failures for the range", () => {
    const value = overview({ totalCalls: 2391, totalFails: 97 });
    expect(trendFootnote(value, "7d")).toBe("近 7 天 · 共 2,391 次调用 · 失败 97 次");
    expect(overallFailurePct(value)).toBe(4.1);
    expect(failureFootnote(value, "7d")).toBe("近 7 天失败率 4.1% · 失败 97 次");
  });

  it("sums sensitive touches and says they are redacted", () => {
    expect(sensitiveFootnote(DAYS, "7d")).toBe("近 7 天触达 56 次 · 均为脱敏后统计");
  });

  it("distinguishes an empty range from a zero-valued chart", () => {
    expect(hasCalls(overview())).toBe(false);
    expect(hasCalls(overview({ totalCalls: 1 }))).toBe(true);
    expect(hasCalls(undefined)).toBe(false);
  });
});
