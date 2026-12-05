// Reports page: layout only. The module owns the two queries and the range
// mapping; the header and the read-only note stay usable when a query fails.

import { PageHeader } from "../../components/composites/PageHeader/PageHeader.tsx";
import { ReportsConnector } from "./report-grid/index.tsx";
import type { ReportRange } from "./report-grid/map.ts";

export interface ReportsPageProps {
  range: ReportRange;
  onRangeChange: (range: ReportRange) => void;
}

export function ReportsPage({ range, onRangeChange }: ReportsPageProps) {
  return (
    <div className="flex flex-col gap-lg">
      <PageHeader
        title="数据报表"
        breadcrumb="OBSERVABILITY / REPORTS"
        description="治理成效与运行趋势：调用量、失败率、敏感触达与上游 P95，全部基于审计日志实时聚合。"
      />
      <ReportsConnector range={range} onRangeChange={onRangeChange} />
    </div>
  );
}
