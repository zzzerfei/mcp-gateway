// Dashboard page: layout only. The two modules below own their own data and
// their own loading/error states, so one failing query cannot blank the page.

import { ChartCard } from "../../components/composites/ChartCard/ChartCard.tsx";
import { PageHeader } from "../../components/composites/PageHeader/PageHeader.tsx";
import { RecentAuditConnector } from "./recent-audit/index.tsx";
import { StatsPanelConnector } from "./stats-panel/index.tsx";

export function DashboardPage() {
  return (
    <div className="flex flex-col gap-lg">
      <PageHeader
        title="仪表盘"
        breadcrumb="OVERVIEW / DAILY"
        description="网关运行总览：调用量、治理健康度、上游连通性与热点工具。只读视图，不在这里堆操作。"
      />

      <StatsPanelConnector />

      <ChartCard title="最近审计" description="时间倒序 · 仅工具调用与影子拒绝">
        <RecentAuditConnector />
      </ChartCard>
    </div>
  );
}
