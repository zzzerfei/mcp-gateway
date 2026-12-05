// Reports connector — the page's only fetch point.
//
// Overview and timeseries are separate queries: the cards can render from the
// aggregate while the chart series is still loading, and one failing request
// does not blank the other block. The range comes from the URL (route state),
// so a shared link carries the same window.

import { ApiRequestError } from "../../../api/client.ts";
import { useStatsOverview, useTimeseries } from "../../../api/stats.ts";
import { ReportsGrid } from "./ReportsGrid.tsx";
import { reportParams, type ReportRange } from "./map.ts";

export interface ReportsConnectorProps {
  range: ReportRange;
  onRangeChange: (range: ReportRange) => void;
}

function errorText(error: unknown): string {
  return error instanceof ApiRequestError || error instanceof Error
    ? error.message
    : "请求失败，请稍后重试";
}

export function ReportsConnector({ range, onRangeChange }: ReportsConnectorProps) {
  const { days, bucket } = reportParams(range);
  const overview = useStatsOverview(days);
  const timeseries = useTimeseries(days, bucket);
  const error = overview.error ?? timeseries.error;

  return (
    <ReportsGrid
      range={range}
      onRangeChange={onRangeChange}
      overview={overview.data}
      timeseries={timeseries.data}
      loading={overview.isPending || timeseries.isPending}
      error={error ? errorText(error) : null}
      onRetry={() => {
        void overview.refetch();
        void timeseries.refetch();
      }}
    />
  );
}
