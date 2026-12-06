import { describe, expect, it } from "vitest";
import type { ApiKeyDto, StatsOverview, TimeseriesPoint, UpstreamDto } from "../../../api/types.ts";
import {
  activeKeyCount,
  breakerUpstreamCount,
  failureRatePct,
  maxP95Ms,
  toTrendData,
  trendSummary,
} from "./compute.ts";

function key(patch: Partial<ApiKeyDto>): ApiKeyDto {
  return {
    id: 1,
    userId: 1,
    userEmail: "owner@example.com",
    canManage: true,
    keyPrefix: "mgw_abcd",
    name: "demo",
    team: "platform",
    toolRole: "admin",
    profile: "default",
    expiresAt: null,
    revoked: false,
    revokedAt: null,
    lastUsedAt: null,
    createdAt: 0,
    ...patch,
  };
}

function overview(patch: Partial<StatsOverview> = {}): StatsOverview {
  return {
    days: 1,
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

function upstream(patch: Partial<UpstreamDto>): UpstreamDto {
  return {
    id: 1,
    name: "crm",
    displayName: "crm (mock)",
    transport: "http",
    url: "http://127.0.0.1:8788/mcp",
    enabled: true,
    sensitivity: "normal",
    timeoutMs: 20_000,
    concurrency: 20,
    lastStatus: "unknown",
    ...patch,
  };
}

describe("dashboard metrics", () => {
  it("never divides by zero", () => {
    expect(failureRatePct(undefined)).toBe(0);
    expect(failureRatePct(overview())).toBe(0);
  });

  it("rounds the failure rate to one decimal", () => {
    expect(failureRatePct(overview({ totalCalls: 2391, totalFails: 97 }))).toBe(4.1);
    expect(failureRatePct(overview({ totalCalls: 3, totalFails: 1 }))).toBe(33.3);
  });

  it("takes the worst p95 across live and audit samples", () => {
    expect(maxP95Ms(undefined)).toBe(0);

    const value = overview({
      liveMetrics: {
        total: 2,
        fails: 0,
        byUpstream: [
          { upstream: "crm", count: 2, p95Ms: 120 },
          { upstream: "wiki", count: 1, p95Ms: 90 },
        ],
      },
      p95ByUpstream: [{ upstream: "crm", count: 9, p95Ms: 218 }],
    });
    expect(maxP95Ms(value)).toBe(218);
  });

  it("counts down upstreams as breaker events", () => {
    expect(
      breakerUpstreamCount([
        upstream({ name: "a", lastStatus: "down" }),
        upstream({ name: "b", lastStatus: "up" }),
        upstream({ name: "c", lastStatus: "down" }),
      ]),
    ).toBe(2);
    expect(breakerUpstreamCount(undefined)).toBe(0);
  });

  it("counts only live, non-revoked keys", () => {
    const now = 1_000_000;
    expect(
      activeKeyCount(
        [
          key({ id: 1 }),
          key({ id: 2, revoked: true }),
          key({ id: 3, expiresAt: now - 1 }),
          key({ id: 4, expiresAt: now + 1 }),
        ],
        now,
      ),
    ).toBe(2);
    expect(activeKeyCount(undefined, now)).toBe(0);
  });
});

describe("trend chart data", () => {
  const points: TimeseriesPoint[] = [
    { ts: new Date(2026, 11, 5, 0, 0, 0).getTime(), total: 10, fails: 0, failPct: 0, sensitive: 0 },
    { ts: new Date(2026, 11, 5, 1, 0, 0).getTime(), total: 8, fails: 2, failPct: 25, sensitive: 0 },
    { ts: new Date(2026, 11, 5, 2, 0, 0).getTime(), total: 4, fails: 0, failPct: 0, sensitive: 0 },
  ];

  it("groups hourly buckets into 2-hour bars", () => {
    expect(toTrendData(points)).toEqual([
      { label: "00", value: 18, tone: "danger" },
      { label: "02", value: 4, tone: "default" },
    ]);
  });

  it("treats an absent series as empty", () => {
    expect(toTrendData(undefined)).toEqual([]);
  });

  it("summarises peak and failures", () => {
    expect(trendSummary(points)).toBe("峰值 10 次/时 · 失败 2 次");
    expect(trendSummary([])).toBe("暂无调用");
  });
});
