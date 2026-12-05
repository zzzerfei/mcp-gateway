// Breaker page: layout only. Two modules, two independent data sources —
// runtime state (cards) and persisted history (table) — so a failing history
// query still leaves the current breaker state readable.
//
// The route owns the filter state (upstream / event / range / page); this page
// only passes it through to the events module.

import { PageHeader } from "../../components/composites/PageHeader/PageHeader.tsx";
import { BreakerEventsConnector } from "./breaker-events/index.tsx";
import { BreakerStateConnector } from "./breaker-state/index.tsx";
import type { BreakerFilterState } from "./format.ts";

export interface BreakerPageProps {
  search: BreakerFilterState;
  onSearchChange: (next: BreakerFilterState) => void;
}

export function BreakerPage({ search, onSearchChange }: BreakerPageProps) {
  return (
    <div className="flex flex-col gap-lg">
      <PageHeader
        title="熔断事件"
        breadcrumb="OBSERVABILITY / BREAKERS"
        description="上游健康度趋势：连续失败达阈值自动 open；恢复后半开探测 → 闭合。颜色、数字与下一步动作同时到位。"
      />
      <BreakerStateConnector />
      <BreakerEventsConnector search={search} onSearchChange={onSearchChange} />
    </div>
  );
}
