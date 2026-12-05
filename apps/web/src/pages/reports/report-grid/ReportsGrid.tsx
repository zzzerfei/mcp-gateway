// Reports presentation (wireframe S2⑤).
//
// Four ReportCard variants share one grid, then two read-only leaderboards.
// Everything arrives as props: the connector owns the range and the two
// queries, this file only shapes the series for each chart.
//
// The page is deliberately read-only (DESIGN.md §3 / wireframe footnote):
// nothing here mutates gateway state, and the range control lives on the page
// rather than in a form so switching it does not look like a save.

import { FiRefreshCw } from "react-icons/fi";
import type { StatsOverview, TimeseriesPoint } from "../../../api/types.ts";
import { IconButton } from "../../../components/basics/IconButton/IconButton.tsx";
import { SegmentedControl } from "../../../components/basics/SegmentedControl/SegmentedControl.tsx";
import { ReportCard } from "../../../components/business/ReportCard/ReportCard.tsx";
import {
  DataTable,
  type DataTableColumn,
} from "../../../components/composites/DataTable/DataTable.tsx";
import { ErrorBanner } from "../../../components/composites/ErrorBanner/ErrorBanner.tsx";
import { cn } from "../../../lib/cn.ts";
import {
  REPORT_RANGE_OPTIONS,
  failureFootnote,
  hasCalls,
  overallFailurePct,
  p95Footnote,
  rangeLabel,
  sensitiveFootnote,
  toFailureData,
  toP95Data,
  toSensitiveData,
  toTopToolRows,
  toTopUserRows,
  toTrendData,
  trendFootnote,
  type ReportRange,
} from "./map.ts";

export interface ReportsGridProps {
  range: ReportRange;
  onRangeChange: (range: ReportRange) => void;
  overview?: StatsOverview;
  timeseries?: TimeseriesPoint[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

const FAILURE_ALERT_PCT = 5;

const TOOL_COLUMNS: DataTableColumn<StatsOverview["topTools"][number]>[] = [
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
    render: (row) => (
      <span className="font-mono text-xs tabular-nums">{row.count.toLocaleString("en-US")}</span>
    ),
  },
  {
    id: "fail",
    header: "失败率",
    numeric: true,
    width: "w-[22%]",
    render: (row) => (
      <span
        className={cn(
          "font-mono text-xs tabular-nums",
          row.failPct >= FAILURE_ALERT_PCT ? "text-status-error-6" : "text-neutral-text-secondary",
        )}
      >
        {row.failPct}%
      </span>
    ),
  },
];

const USER_COLUMNS: DataTableColumn<StatsOverview["topUsers"][number]>[] = [
  {
    id: "user",
    header: "使用者",
    truncate: true,
    title: (row) => row.user,
    render: (row) => <span className="font-mono text-xs">{row.user}</span>,
  },
  {
    id: "count",
    header: "调用",
    numeric: true,
    width: "w-[24%]",
    render: (row) => (
      <span className="font-mono text-xs tabular-nums">{row.count.toLocaleString("en-US")}</span>
    ),
  },
  {
    id: "fail",
    header: "失败率",
    numeric: true,
    width: "w-[22%]",
    render: (row) => (
      <span
        className={cn(
          "font-mono text-xs tabular-nums",
          row.failPct >= FAILURE_ALERT_PCT ? "text-status-error-6" : "text-neutral-text-secondary",
        )}
      >
        {row.failPct}%
      </span>
    ),
  },
];

function MobileRankRow({
  label,
  count,
  failPct,
}: {
  label: string;
  count: number;
  failPct: number;
}) {
  return (
    <div className="border-neutral-border bg-neutral-bg-container flex flex-col gap-1 rounded-md border p-sm">
      <p className="text-neutral-text-primary truncate font-mono text-xs" title={label}>
        {label}
      </p>
      <div className="flex items-center justify-between gap-sm font-mono text-xs">
        <span className="text-neutral-text-secondary">调用 {count.toLocaleString("en-US")}</span>
        <span
          className={cn(
            "tabular-nums",
            failPct >= FAILURE_ALERT_PCT ? "text-status-error-6" : "text-neutral-text-secondary",
          )}
        >
          失败率 {failPct}%
        </span>
      </div>
    </div>
  );
}

export function ReportsGrid({
  range,
  onRangeChange,
  overview,
  timeseries,
  loading,
  error,
  onRetry,
}: ReportsGridProps) {
  const withCalls = hasCalls(overview);
  const suffix = range;
  const trend = withCalls ? toTrendData(timeseries, range) : [];
  const failure = withCalls ? toFailureData(timeseries, range) : [];
  const sensitive = withCalls ? toSensitiveData(timeseries, range) : [];
  const p95 = toP95Data(overview);
  const topTools = toTopToolRows(overview);
  const topUsers = toTopUserRows(overview);

  return (
    <div className="flex flex-col gap-lg">
      <div className="flex flex-wrap items-center justify-between gap-sm">
        <p className="text-neutral-text-secondary font-sans text-xs">
          报表只读：治理动作回权限 / 工具页
          {overview ? ` · 失败率 ${overallFailurePct(overview)}%` : ""}
        </p>
        <div className="flex items-center gap-sm">
          <SegmentedControl
            label="统计区间"
            options={REPORT_RANGE_OPTIONS}
            value={range}
            onValueChange={(value) => onRangeChange(value as ReportRange)}
            disabled={loading}
          />
          <IconButton
            label="刷新报表"
            icon={<FiRefreshCw aria-hidden />}
            size="sm"
            variant="neutral"
            onClick={onRetry}
          />
        </div>
      </div>

      {error ? <ErrorBanner title="报表数据加载失败" message={error} onRetry={onRetry} /> : null}

      <div className="grid grid-cols-1 gap-lg xl:grid-cols-2">
        <ReportCard
          variant="trend"
          title={`调用量趋势 · ${suffix}`}
          data={trend}
          loading={loading}
          height={160}
          footnote={trendFootnote(overview, range)}
          emptyLabel="该区间暂无调用"
        />
        <ReportCard
          variant="failure"
          title={`失败率趋势 · ${suffix}`}
          data={failure}
          loading={loading}
          height={160}
          footnote={failureFootnote(overview, range)}
          emptyLabel="该区间暂无调用"
        />
        <ReportCard
          variant="sensitive"
          title={`敏感触达 · ${suffix}`}
          data={sensitive}
          loading={loading}
          height={160}
          footnote={sensitiveFootnote(timeseries, range)}
          emptyLabel="该区间暂无调用"
        />
        <ReportCard
          variant="p95"
          title={`上游 P95 耗时 · ${suffix}`}
          data={p95}
          loading={loading}
          footnote={p95Footnote(overview)}
          emptyLabel="该区间暂无上游样本"
        />
      </div>

      <div className="grid grid-cols-1 gap-lg xl:grid-cols-2">
        <section aria-label="热点工具" className="flex min-w-0 flex-col gap-sm">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-neutral-text-primary font-sans text-sm font-medium">热点工具</h2>
            <p className="text-neutral-text-secondary font-sans text-xs">
              按{rangeLabel(range)}调用量排序
            </p>
          </div>
          <DataTable
            label="热点工具"
            columns={TOOL_COLUMNS}
            rows={topTools}
            rowKey={(row) => row.tool}
            loading={loading}
            renderMobileRow={(row) => (
              <MobileRankRow label={row.tool} count={row.count} failPct={row.failPct} />
            )}
            empty={{
              title: "暂无工具调用",
              description: "有 Key 调用上游工具后，这里会出现热点排名。",
            }}
          />
        </section>

        <section aria-label="热点使用者" className="flex min-w-0 flex-col gap-sm">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-neutral-text-primary font-sans text-sm font-medium">热点使用者</h2>
            <p className="text-neutral-text-secondary font-sans text-xs">
              按{rangeLabel(range)}调用量排序
            </p>
          </div>
          <DataTable
            label="热点使用者"
            columns={USER_COLUMNS}
            rows={topUsers}
            rowKey={(row) => row.user}
            loading={loading}
            renderMobileRow={(row) => (
              <MobileRankRow label={row.user} count={row.count} failPct={row.failPct} />
            )}
            empty={{
              title: "暂无使用者样本",
              description: "带调用者身份的审计记录会在这里汇总。",
            }}
          />
        </section>
      </div>
    </div>
  );
}
