// Stats module connector — the dashboard's only fetch point for the metrics,
// trend and top-tools block. Counts for keys/tools/upstreams arrive through
// their own query hooks but feed this same block; a failure there degrades one
// card to "—" instead of blanking the dashboard.

import { useBreakerState } from "../../../api/breaker.ts";
import { useKeys } from "../../../api/keys.ts";
import { useStatsOverview, useTimeseries } from "../../../api/stats.ts";
import { useTools } from "../../../api/tools.ts";
import { activeKeyCount, breakerUpstreamCount } from "./compute.ts";
import { StatsPanel } from "./StatsPanel.tsx";

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : "请求失败，请稍后重试";
}

export function StatsPanelConnector() {
  const overview = useStatsOverview(1);
  const timeseries = useTimeseries(1, "hour");
  const keys = useKeys();
  const tools = useTools();
  const breaker = useBreakerState();

  const error = overview.error ?? timeseries.error;

  return (
    <StatsPanel
      overview={overview.data}
      timeseries={timeseries.data}
      activeKeys={keys.data ? activeKeyCount(keys.data) : undefined}
      toolCount={tools.data?.length}
      breakerUpstreams={breaker.data ? breakerUpstreamCount(breaker.data.items) : undefined}
      loading={overview.isPending || timeseries.isPending}
      error={error ? errorText(error) : null}
      onRetry={() => {
        void overview.refetch();
        void timeseries.refetch();
        void breaker.refetch();
      }}
    />
  );
}
