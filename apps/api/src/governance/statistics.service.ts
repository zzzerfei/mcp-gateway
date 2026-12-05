import { Injectable } from "@nestjs/common";
import { RbacService } from "../auth/rbac.service.ts";
import { AuditRepository } from "../repositories/audit-repository.ts";
import { MetricsService } from "./metrics.service.ts";

function p95(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
}

@Injectable()
export class StatisticsService {
  constructor(
    private readonly audit: AuditRepository,
    private readonly rbac: RbacService,
    private readonly metrics: MetricsService,
  ) {}

  private clampDays(days: number): number {
    return Math.min(Math.max(Number.isFinite(days) ? days : 7, 1), 90);
  }

  async overview(days = 7) {
    const range = this.clampDays(days);
    const since = Date.now() - range * 86_400_000;
    const samples = await this.audit.toolCallsSince(since);
    const calls = samples.filter((sample) => sample.event === "tool_call");
    const byTool = new Map<string, { total: number; fails: number; durations: number[] }>();
    const byUpstream = new Map<string, { total: number; fails: number; durations: number[] }>();
    // The report table shows a failure rate per user, not just a call count.
    const byUser = new Map<string, { total: number; fails: number }>();
    for (const sample of calls) {
      const tool = sample.tool ?? "unknown";
      const upstream = sample.upstream ?? "unknown";
      const toolRow = byTool.get(tool) ?? { total: 0, fails: 0, durations: [] };
      const upRow = byUpstream.get(upstream) ?? { total: 0, fails: 0, durations: [] };
      for (const row of [toolRow, upRow]) {
        row.total++;
        row.durations.push(sample.durationMs);
        if (!sample.resultOk) row.fails++;
      }
      byTool.set(tool, toolRow);
      byUpstream.set(upstream, upRow);
      if (sample.userName) {
        const userRow = byUser.get(sample.userName) ?? { total: 0, fails: 0 };
        userRow.total++;
        if (!sample.resultOk) userRow.fails++;
        byUser.set(sample.userName, userRow);
      }
    }
    const topTools = [...byTool.entries()]
      .map(([tool, row]) => ({
        tool,
        count: row.total,
        failPct: row.total ? +((100 * row.fails) / row.total).toFixed(1) : 0,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
    const p95ByUpstream = [...byUpstream.entries()].map(([upstream, row]) => ({
      upstream,
      count: row.total,
      p95Ms: p95(row.durations),
    }));
    return {
      days: range,
      totalCalls: calls.length,
      totalFails: calls.filter((sample) => !sample.resultOk).length,
      topTools,
      p95ByUpstream,
      topUsers: [...byUser.entries()]
        .map(([user, row]) => ({
          user,
          count: row.total,
          failPct: row.total ? +((100 * row.fails) / row.total).toFixed(1) : 0,
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10),
      rbacMode: this.rbac.getMode(),
      wouldForbidCount: samples.filter((sample) => sample.event === "rbac_would_forbid").length,
      liveMetrics: this.metrics.snapshot(),
    };
  }

  async timeseries(days = 7, bucket: "hour" | "day" = "hour") {
    const range = this.clampDays(days);
    const bucketMs = bucket === "day" ? 86_400_000 : 3_600_000;
    const now = Date.now();
    const start = Math.floor((now - range * 86_400_000) / bucketMs) * bucketMs;
    const end = Math.floor(now / bucketMs) * bucketMs;
    const samples = await this.audit.toolCallsSince(start);
    const hits = new Map<number, { total: number; fails: number; sensitive: number }>();
    for (const sample of samples) {
      if (sample.event !== "tool_call") continue;
      const key = Math.floor(sample.ts / bucketMs) * bucketMs;
      if (key < start || key > end) continue;
      const row = hits.get(key) ?? { total: 0, fails: 0, sensitive: 0 };
      row.total++;
      if (!sample.resultOk) row.fails++;
      if (sample.sensitive) row.sensitive++;
      hits.set(key, row);
    }
    // Fill every bucket including zeros so the frontend has a fixed x axis.
    // `sensitive` feeds the report's fourth chart; it is a redacted-touch count,
    // never a sample of the arguments.
    const out: Array<{
      ts: number;
      total: number;
      fails: number;
      failPct: number;
      sensitive: number;
    }> = [];
    for (let ts = start; ts <= end; ts += bucketMs) {
      const row = hits.get(ts) ?? { total: 0, fails: 0, sensitive: 0 };
      out.push({
        ts,
        total: row.total,
        fails: row.fails,
        failPct: row.total ? +((100 * row.fails) / row.total).toFixed(1) : 0,
        sensitive: row.sensitive,
      });
    }
    return out;
  }
}
