// Audit page: layout only. The module owns the query, the export and the
// drawer, so a failed request leaves the page header and filters usable.

import { PageHeader } from "../../components/composites/PageHeader/PageHeader.tsx";
import { AuditLedgerConnector } from "./audit-ledger/index.tsx";
import type { AuditFilterState } from "./audit-ledger/map.ts";

export interface AuditPageProps {
  search: AuditFilterState;
  onSearchChange: (next: AuditFilterState) => void;
}

export function AuditPage({ search, onSearchChange }: AuditPageProps) {
  return (
    <div className="flex flex-col gap-lg">
      <PageHeader
        title="审计日志"
        breadcrumb="AUDIT / CALL LEDGER"
        description="每次工具调用的完整留痕：谁、何时、调了什么、参数摘要、耗时、结果、是否触敏脱敏。导出沿用当前筛选。"
      />
      <AuditLedgerConnector search={search} onSearchChange={onSearchChange} />
    </div>
  );
}
