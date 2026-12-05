// Audit ledger presentation (wireframe S2② + S2③).
//
// The table, drawer and filter bar are frozen components; this file only owns
// the draft filter form (so typing does not navigate on every keystroke), the
// summary toolbar and the drawer open state.
//
// Applied filters arrive as props from the URL; the draft is local until the
// operator presses 查询. That split is what makes "back" restore the last
// applied view instead of a half-typed input.

import { useEffect, useState } from "react";
import { FiDownload, FiRefreshCw } from "react-icons/fi";
import type { AuditPageDto } from "../../../api/types.ts";
import type { AuditDetail } from "../../../components/business/AuditDetailDrawer/AuditDetailDrawer.tsx";
import { AuditDetailDrawer } from "../../../components/business/AuditDetailDrawer/AuditDetailDrawer.tsx";
import {
  AuditTable,
  type AuditRecord,
} from "../../../components/business/AuditTable/AuditTable.tsx";
import { Button } from "../../../components/basics/Button/Button.tsx";
import { Select } from "../../../components/basics/Select/Select.tsx";
import { TextInput } from "../../../components/basics/TextInput/TextInput.tsx";
import { FilterBar } from "../../../components/composites/FilterBar/FilterBar.tsx";
import { SearchInput } from "../../../components/composites/SearchInput/SearchInput.tsx";
import {
  AUDIT_PAGE_SIZE,
  DEFAULT_AUDIT_FILTER,
  pageCount,
  summaryText,
  type AuditFilterState,
  type AuditRange,
  type AuditResultFilter,
} from "./map.ts";

export interface AuditLedgerProps {
  /** Filters already committed to the URL. */
  filter: AuditFilterState;
  onApply: (filter: AuditFilterState) => void;
  onPageChange: (page: number) => void;
  onRefresh: () => void;
  onExport: () => void;
  exporting: boolean;
  records: AuditRecord[];
  page: AuditPageDto | undefined;
  loading: boolean;
  error: string | null;
  onRowSelect: (record: AuditRecord) => void;
  detail: AuditDetail | null;
  detailOpen: boolean;
  onDetailOpenChange: (open: boolean) => void;
}

const RANGE_OPTIONS: Array<{ value: AuditRange; label: string }> = [
  { value: "1h", label: "近 1 小时" },
  { value: "24h", label: "近 24 小时" },
  { value: "7d", label: "近 7 天" },
  { value: "all", label: "全部时间" },
];

const EVENT_OPTIONS = [
  { value: "all", label: "全部事件" },
  { value: "tool_call", label: "tool_call" },
  { value: "rbac_would_forbid", label: "rbac_would_forbid" },
];

// Radix reserves "" for "no selection", so "全部" needs a real sentinel value.
const RESULT_OPTIONS: Array<{ value: "all" | AuditResultFilter; label: string }> = [
  { value: "all", label: "全部结果" },
  { value: "success", label: "成功" },
  { value: "forbidden", label: "拒绝 FORBIDDEN" },
  { value: "busy", label: "繁忙" },
  { value: "timeout", label: "超时" },
  { value: "observe", label: "影子观察" },
];

function hasActiveFilters(filter: AuditFilterState): boolean {
  return Boolean(filter.q || filter.user || filter.tool || filter.event || filter.result);
}

export function AuditLedger({
  filter,
  onApply,
  onPageChange,
  onRefresh,
  onExport,
  exporting,
  records,
  page,
  loading,
  error,
  onRowSelect,
  detail,
  detailOpen,
  onDetailOpenChange,
}: AuditLedgerProps) {
  const [draft, setDraft] = useState<AuditFilterState>(filter);
  const { q, user, tool, event, result, range } = filter;

  // Applied filters can change from the URL (back/forward, a page link); the
  // draft must follow, or the form would describe a different query than the
  // table. Page is not part of the form.
  useEffect(() => {
    setDraft({ q, user, tool, event, result, range, page: 1 });
  }, [q, user, tool, event, result, range]);

  const submit = () => onApply({ ...draft, page: 1 });
  const reset = () => {
    setDraft(DEFAULT_AUDIT_FILTER);
    onApply({ ...DEFAULT_AUDIT_FILTER, page: 1 });
  };

  return (
    <div className="flex flex-col gap-lg">
      <FilterBar label="审计筛选" onSubmit={submit} onReset={reset} pending={loading}>
        <div className="sm:w-52">
          <SearchInput
            value={draft.q}
            onChange={(q) => setDraft((current) => ({ ...current, q }))}
            label="关键词"
            placeholder="工具 / 使用者"
          />
        </div>
        <TextInput
          label="使用者"
          size="sm"
          value={draft.user}
          placeholder="如 bot-support"
          onChange={(event) => setDraft((current) => ({ ...current, user: event.target.value }))}
          className="sm:w-36"
        />
        <TextInput
          label="工具"
          size="sm"
          value={draft.tool}
          placeholder="如 crm__secret"
          onChange={(event) => setDraft((current) => ({ ...current, tool: event.target.value }))}
          className="sm:w-40"
        />
        <Select
          label="事件"
          options={EVENT_OPTIONS}
          value={draft.event || "all"}
          onValueChange={(value) =>
            setDraft((current) => ({
              ...current,
              event: value === "all" ? "" : (value as AuditFilterState["event"]),
            }))
          }
          variant="filter"
          size="sm"
          className="sm:w-40"
        />
        <Select
          label="结果"
          options={RESULT_OPTIONS}
          value={draft.result || "all"}
          onValueChange={(value) =>
            setDraft((current) => ({
              ...current,
              result: value === "all" ? "" : (value as AuditResultFilter),
            }))
          }
          variant="filter"
          size="sm"
          className="sm:w-36"
        />
        <Select
          label="时间范围"
          options={RANGE_OPTIONS}
          value={draft.range}
          onValueChange={(value) =>
            setDraft((current) => ({ ...current, range: value as AuditRange }))
          }
          variant="filter"
          size="sm"
          className="sm:w-32"
        />
      </FilterBar>

      <AuditTable
        label="审计日志"
        records={records}
        loading={loading}
        error={error}
        onRetry={onRefresh}
        summary={page ? summaryText(page, filter.range) : undefined}
        actions={
          <span className="flex flex-wrap items-center gap-sm">
            <span className="text-neutral-text-secondary font-sans text-xs">导出沿用当前筛选</span>
            <Button
              variant="secondary"
              size="sm"
              icon={<FiRefreshCw aria-hidden />}
              onClick={onRefresh}
              disabled={loading}
            >
              刷新
            </Button>
            <Button
              size="sm"
              icon={<FiDownload aria-hidden />}
              onClick={onExport}
              loading={exporting}
            >
              导出 CSV
            </Button>
          </span>
        }
        pagination={
          page
            ? {
                page: page.page,
                pageCount: pageCount(page.total, AUDIT_PAGE_SIZE),
                onPageChange,
              }
            : undefined
        }
        onRowSelect={onRowSelect}
        emptyTitle={hasActiveFilters(filter) ? "没有匹配的审计记录" : "暂无审计记录"}
        emptyDescription={
          hasActiveFilters(filter)
            ? "调整时间范围或筛选条件再试。"
            : "Agent 调用上游工具后，台账会在这里出现。"
        }
      />

      <AuditDetailDrawer open={detailOpen} onOpenChange={onDetailOpenChange} detail={detail} />
    </div>
  );
}
