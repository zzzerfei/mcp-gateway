// Recent-audit module connector. Independent of the stats block: if the ledger
// query fails, the metric cards and chart stay usable (and vice versa).

import { useMemo } from "react";
import { useRecentAudit } from "../../../api/audit.ts";
import { AuditTable } from "../../../components/business/AuditTable/AuditTable.tsx";
import { isToolCallEntry, toAuditRecord } from "./map.ts";

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : "请求失败，请稍后重试";
}

export function RecentAuditConnector() {
  const audit = useRecentAudit(20);

  const records = useMemo(
    () => (audit.data ?? []).filter(isToolCallEntry).map(toAuditRecord),
    [audit.data],
  );

  return (
    <AuditTable
      label="最近审计"
      records={records}
      loading={audit.isPending}
      error={audit.error ? errorText(audit.error) : null}
      onRetry={() => void audit.refetch()}
      summary={`最近 ${records.length} 条工具调用`}
      emptyTitle="暂无工具调用"
      emptyDescription="Agent 调用上游工具后，台账会在这里出现。"
    />
  );
}
