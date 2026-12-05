// Audit ledger connector — the page's only fetch point.
//
// Applied filters live in the URL (the route owns them); this file translates
// that state into query params, maps rows into the frozen table/drawer
// contracts, and runs the export through the same filter object. The drawer
// reads the row already in memory: GET /api/audit returns argsFull and
// errorMsg, so a second "detail" request would add a loading state that buys
// nothing.
//
// The CSV is fetched through api/client.ts (the single fetch site) and handed
// to a Blob download; the bytes the server produced for this exact filter are
// what the operator saves.

import { useMemo, useState } from "react";
import { useExportAudit, useAuditPage, type AuditListParams } from "../../../api/audit.ts";
import { ApiRequestError } from "../../../api/client.ts";
import type { AuditEntryDto } from "../../../api/types.ts";
import { Toast } from "../../../components/composites/Toast/Toast.tsx";
import { useToasts } from "../../../components/composites/Toast/useToasts.ts";
import { downloadText } from "../../../lib/download.ts";
import { AuditLedger } from "./AuditLedger.tsx";
import {
  AUDIT_PAGE_SIZE,
  eventFilterValue,
  rangeToFrom,
  toAuditDetail,
  toAuditRecord,
  type AuditFilterState,
} from "./map.ts";

function errorText(error: unknown): string {
  return error instanceof ApiRequestError || error instanceof Error
    ? error.message
    : "请求失败，请稍后重试";
}

export interface AuditLedgerConnectorProps {
  search: AuditFilterState;
  onSearchChange: (next: AuditFilterState) => void;
}

export function AuditLedgerConnector({ search, onSearchChange }: AuditLedgerConnectorProps) {
  const toasts = useToasts();
  const [detailOpen, setDetailOpen] = useState(false);
  const [selected, setSelected] = useState<AuditEntryDto | null>(null);

  // A range is an interval from "now"; freeze the window per range so paging
  // and refetching do not silently move the lower bound between requests.
  const from = useMemo(() => rangeToFrom(search.range), [search.range]);

  const params: AuditListParams = useMemo(
    () => ({
      page: search.page,
      limit: AUDIT_PAGE_SIZE,
      from,
      user: search.user || undefined,
      tool: search.tool || undefined,
      event: eventFilterValue(search.event),
      result: search.result || undefined,
      q: search.q || undefined,
    }),
    [search.page, from, search.user, search.tool, search.event, search.result, search.q],
  );

  const audit = useAuditPage(params);
  const exportCsv = useExportAudit();

  const records = useMemo(() => (audit.data?.items ?? []).map(toAuditRecord), [audit.data]);

  const openDetail = (record: { requestId: string }) => {
    const entry = audit.data?.items.find((item) => item.requestId === record.requestId);
    if (!entry) return;
    setSelected(entry);
    setDetailOpen(true);
  };

  const runExport = () => {
    if (exportCsv.isPending) return;
    exportCsv.mutate(
      {
        from,
        user: search.user || undefined,
        tool: search.tool || undefined,
        event: eventFilterValue(search.event),
        result: search.result || undefined,
        q: search.q || undefined,
      },
      {
        onSuccess: (data) => {
          downloadText(data.filename, data.csv);
          toasts.show("success", "CSV 已开始下载（沿用当前筛选）");
        },
        onError: (error) => {
          toasts.show("error", errorText(error));
        },
      },
    );
  };

  return (
    <>
      <AuditLedger
        filter={search}
        onApply={onSearchChange}
        onPageChange={(page) => onSearchChange({ ...search, page })}
        onRefresh={() => void audit.refetch()}
        onExport={runExport}
        exporting={exportCsv.isPending}
        records={records}
        page={audit.data}
        loading={audit.isPending}
        error={audit.error ? errorText(audit.error) : null}
        onRowSelect={openDetail}
        detail={selected ? toAuditDetail(selected) : null}
        detailOpen={detailOpen}
        onDetailOpenChange={setDetailOpen}
      />
      <Toast messages={toasts.messages} onDismiss={toasts.dismiss} />
    </>
  );
}
