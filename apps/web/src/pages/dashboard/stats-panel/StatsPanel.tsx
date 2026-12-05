// Dashboard summary presentation.
//
// Six metric cards + the 24h trend + the top-tools table. All data arrives as
// props so the story can pin loading / empty / error without a network; the
// connector (index.tsx) is the only file that fetches.
//
// Thresholds are presentation policy, not business rules: they decide when a
// number earns the "需关注" marker, never whether a call is allowed.

import type { StatsOverview, TimeseriesPoint } from "../../../api/types.ts";
import { cn } from "../../../lib/cn.ts";
import { MetricCard } from "../../../components/composites/MetricCard/MetricCard.tsx";
import { ChartCard } from "../../../components/composites/ChartCard/ChartCard.tsx";
import { Chart } from "../../../components/composites/Chart/Chart.tsx";
import {
  DataTable,
  type DataTableColumn,
} from "../../../components/composites/DataTable/DataTable.tsx";
import { ErrorBanner } from "../../../components/composites/ErrorBanner/ErrorBanner.tsx";
import { Skeleton } from "../../../components/composites/Skeleton/Skeleton.tsx";
import { failureRatePct, maxP95Ms, toTrendData, trendSummary } from "./compute.ts";

const FAILURE_RATE_ALERT_PCT = 5;
const P95_ALERT_MS = 1000;

export interface StatsPanelProps {
  overview?: StatsOverview;
  timeseries?: TimeseriesPoint[];
  activeKeys?: number;
  toolCount?: number;
  breakerUpstreams?: number;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

interface TopToolRow {
  tool: string;
  count: number;
  failPct: number;
}

const TOP_TOOL_COLUMNS: DataTableColumn<TopToolRow>[] = [
  {
    id: "tool",
    header: "工具",
    truncate: true,
    title: (row) => row.tool,
    render: (row) => <span className="font-mono text-xs">{row.tool}</span>,
  },
  {
    id: "count",
    header: "调用",
    numeric: true,
    width: "w-[24%]",
    render: (row) => <span className="font-mono text-xs tabular-nums">{row.count}</span>,
  },
  {
    id: "fails",
    header: "失败率",
    numeric: true,
    width: "w-[24%]",
    render: (row) => (
      <span
        className={cn(
          "font-mono text-xs tabular-nums",
          row.failPct >= FAILURE_RATE_ALERT_PCT
            ? "text-status-error-6"
            : "text-neutral-text-secondary",
        )}
      >
        {row.failPct}%
      </span>
    ),
  },
];

function dash(value: number | undefined, formatter?: (value: number) => string): string {
  if (value === undefined) return "—";
  return formatter ? formatter(value) : String(value);
}

export function StatsPanel({
  overview,
  timeseries,
  activeKeys,
  toolCount,
  breakerUpstreams,
  loading = false,
  error,
  onRetry,
}: StatsPanelProps) {
  const failure = failureRatePct(overview);
  const p95 = maxP95Ms(overview);
  const trend = toTrendData(timeseries);
  const topTools = overview?.topTools ?? [];

  if (loading) {
    return (
      <div className="flex flex-col gap-lg" aria-busy="true">
        <div className="grid grid-cols-1 gap-md sm:grid-cols-2 xl:grid-cols-3">
          {["calls", "failure", "keys", "tools", "breaker", "p95"].map((key) => (
            <Skeleton key={key} variant="card" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-lg xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Skeleton variant="chart" label="近 24h 调用趋势加载中" />
          <Skeleton variant="table" label="Top 工具加载中" lines={3} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-lg">
      {error ? <ErrorBanner title="仪表盘数据加载失败" message={error} onRetry={onRetry} /> : null}

      <div className="grid grid-cols-1 gap-md sm:grid-cols-2 xl:grid-cols-3">
        <MetricCard
          label="今日调用"
          value={overview ? overview.totalCalls.toLocaleString("en-US") : "—"}
          hint="近 24 小时"
        />
        <MetricCard
          label="失败率"
          value={overview ? `${failure}%` : "—"}
          alert={Boolean(overview) && failure >= FAILURE_RATE_ALERT_PCT}
          hint={`失败 ${overview?.totalFails.toLocaleString("en-US") ?? "—"} 次`}
        />
        <MetricCard label="活跃 Key" value={dash(activeKeys)} hint="当前账号" />
        <MetricCard label="工具" value={dash(toolCount)} hint="注册表快照" />
        <MetricCard
          label="熔断上游"
          value={dash(breakerUpstreams)}
          alert={(breakerUpstreams ?? 0) > 0}
          hint="状态为 down 的上游"
        />
        <MetricCard
          label="P95 耗时"
          value={overview ? p95.toLocaleString("en-US") : "—"}
          unit="ms"
          alert={Boolean(overview) && p95 >= P95_ALERT_MS}
          hint="跨上游最大分位"
        />
      </div>

      <div className="grid grid-cols-1 gap-lg xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <ChartCard
          title="近 24h 调用趋势"
          description="按 2 小时聚合；失败桶用危险色标出"
          empty={trend.length === 0}
          emptyLabel="暂无调用"
          footnote={trendSummary(timeseries)}
        >
          <Chart variant="bar" data={trend} label="近 24 小时调用趋势" />
        </ChartCard>

        <ChartCard title="Top 工具" description="按近 24h 调用量排序">
          <DataTable
            label="Top 工具"
            columns={TOP_TOOL_COLUMNS}
            rows={topTools}
            rowKey={(row) => row.tool}
            renderMobileRow={(row) => (
              <div className="border-neutral-border bg-neutral-bg-container flex flex-col gap-1 rounded-md border p-sm">
                <p
                  className="text-neutral-text-primary truncate font-mono text-xs"
                  title={row.tool}
                >
                  {row.tool}
                </p>
                <div className="flex items-center justify-between gap-sm font-mono text-xs">
                  <span className="text-neutral-text-secondary">调用 {row.count}</span>
                  <span
                    className={cn(
                      "tabular-nums",
                      row.failPct >= FAILURE_RATE_ALERT_PCT
                        ? "text-status-error-6"
                        : "text-neutral-text-secondary",
                    )}
                  >
                    失败率 {row.failPct}%
                  </span>
                </div>
              </div>
            )}
            empty={{
              title: "暂无工具调用",
              description: "有 Key 调用上游工具后，这里会出现热点排名。",
            }}
          />
        </ChartCard>
      </div>
    </div>
  );
}
