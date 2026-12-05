// Breaker event table presentation (wireframe S4①).
//
// The filter form is a draft; only 查询 commits it to the URL-owned state. The
// range is different: it is a view control and applies immediately, like the
// Reports page's range switch. The migration column keeps the raw state names
// while the event badge is Chinese, matching circuit_breaker_events' columns.
//
// The page is honest about liveness: SSE is not in this batch, so the section
// says so instead of rendering a fake "已连接" chip.

import { useEffect, useState } from "react";
import { FiRefreshCw } from "react-icons/fi";
import type { BreakerEventPageDto } from "../../../api/types.ts";
import { IconButton } from "../../../components/basics/IconButton/IconButton.tsx";
import { SegmentedControl } from "../../../components/basics/SegmentedControl/SegmentedControl.tsx";
import { Select } from "../../../components/basics/Select/Select.tsx";
import { Tag } from "../../../components/basics/Tag/Tag.tsx";
import { TextInput } from "../../../components/basics/TextInput/TextInput.tsx";
import { FilterBar } from "../../../components/composites/FilterBar/FilterBar.tsx";
import {
  DataTable,
  type DataTableColumn,
} from "../../../components/composites/DataTable/DataTable.tsx";
import {
  BREAKER_EVENT_STATE_OPTIONS,
  BREAKER_PAGE_SIZE,
  BREAKER_RANGE_OPTIONS,
  eventsSummary,
  hasActiveEventFilters,
  pageCount,
  stateTagVariant,
  type BreakerEventRow,
  type BreakerFilterState,
  type BreakerRange,
} from "../format.ts";

export interface BreakerEventsTableProps {
  filter: BreakerFilterState;
  onApply: (filter: BreakerFilterState) => void;
  onRangeChange: (range: BreakerRange) => void;
  onPageChange: (page: number) => void;
  onRefresh: () => void;
  rows: BreakerEventRow[];
  page: BreakerEventPageDto | undefined;
  loading: boolean;
  error: string | null;
}

const COLUMNS: DataTableColumn<BreakerEventRow>[] = [
  {
    id: "time",
    header: "时间",
    width: "w-[18%]",
    render: (row) => (
      <span className="text-neutral-text-primary font-mono text-xs tabular-nums">{row.time}</span>
    ),
  },
  {
    id: "event",
    header: "事件",
    width: "w-[12%]",
    render: (row) => (
      <Tag variant={stateTagVariant(row.state)} size="sm">
        {row.stateLabel}
      </Tag>
    ),
  },
  {
    id: "upstream",
    header: "上游",
    truncate: true,
    title: (row) => row.upstream,
    render: (row) => <span className="font-mono text-xs">{row.upstream}</span>,
  },
  {
    id: "transition",
    header: "迁移",
    width: "w-[20%]",
    render: (row) => (
      <span className="text-neutral-text-secondary font-mono text-xs">{row.transition}</span>
    ),
  },
  {
    id: "reason",
    header: "触发原因",
    width: "w-[32%]",
    truncate: true,
    title: (row) => row.reason,
    render: (row) => (
      <span className="text-neutral-text-secondary font-mono text-xs">{row.reason}</span>
    ),
  },
];

export function BreakerEventsTable({
  filter,
  onApply,
  onRangeChange,
  onPageChange,
  onRefresh,
  rows,
  page,
  loading,
  error,
}: BreakerEventsTableProps) {
  const [draft, setDraft] = useState({
    upstream: filter.upstream,
    state: filter.state,
  });

  // Applied filters can change from the URL (back/forward); the draft must
  // follow or the form would describe a different query than the table.
  useEffect(() => {
    setDraft({ upstream: filter.upstream, state: filter.state });
  }, [filter.upstream, filter.state]);

  const submit = () => {
    onApply({ ...filter, upstream: draft.upstream.trim(), state: draft.state, page: 1 });
  };

  const reset = () => {
    setDraft({ upstream: "", state: "" });
    onApply({ ...filter, upstream: "", state: "", page: 1 });
  };

  const active = hasActiveEventFilters(filter);

  return (
    <section aria-label="熔断事件" className="flex flex-col gap-md">
      <div className="flex flex-wrap items-start justify-between gap-sm">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="text-neutral-text-primary font-sans text-base font-medium">熔断事件</h2>
          {/* Dec 5 spec keeps SSE out of scope; saying so is better than a
              fake "实时已连接" line that never updates. */}
          <p className="text-neutral-text-secondary font-sans text-xs">
            仅查询持久化事件；实时 SSE 不在本期范围，刷新可获取最新状态。
          </p>
        </div>
      </div>

      <FilterBar label="熔断事件筛选" onSubmit={submit} onReset={reset} pending={loading}>
        <TextInput
          label="上游"
          size="sm"
          value={draft.upstream}
          placeholder="如 crm-gateway"
          onChange={(event) => setDraft((value) => ({ ...value, upstream: event.target.value }))}
          className="sm:w-48"
        />
        <Select
          label="事件"
          options={BREAKER_EVENT_STATE_OPTIONS.map((option) => ({
            value: option.value || "all",
            label: option.label,
          }))}
          value={draft.state || "all"}
          onValueChange={(value) =>
            setDraft((current) => ({
              ...current,
              state: value === "all" ? "" : (value as BreakerFilterState["state"]),
            }))
          }
          variant="filter"
          size="sm"
          className="sm:w-40"
        />
      </FilterBar>

      <DataTable
        label="熔断事件列表"
        columns={COLUMNS}
        rows={rows}
        rowKey={(row) => row.id}
        loading={loading}
        error={error}
        onRetry={onRefresh}
        pagination={
          page
            ? {
                page: page.page,
                pageCount: pageCount(page.total, BREAKER_PAGE_SIZE),
                onPageChange,
                label: "熔断事件分页",
              }
            : undefined
        }
        summary={page ? eventsSummary(page.total, filter.range) : undefined}
        actions={
          <span className="flex flex-wrap items-center gap-sm">
            <SegmentedControl
              label="事件时间范围"
              options={BREAKER_RANGE_OPTIONS}
              value={filter.range}
              onValueChange={(value) => onRangeChange(value as BreakerRange)}
              disabled={loading}
            />
            <IconButton
              label="刷新熔断事件"
              icon={<FiRefreshCw aria-hidden />}
              size="sm"
              onClick={onRefresh}
              disabled={loading}
            />
          </span>
        }
        renderMobileRow={(row) => (
          <div className="border-neutral-border bg-neutral-bg-container flex flex-col gap-1 rounded-md border p-sm">
            <div className="flex items-center justify-between gap-sm">
              <span className="text-neutral-text-primary font-mono text-xs tabular-nums">
                {row.time}
              </span>
              <Tag variant={stateTagVariant(row.state)} size="sm">
                {row.stateLabel}
              </Tag>
            </div>
            <p
              className="text-neutral-text-primary truncate font-mono text-xs"
              title={row.upstream}
            >
              {row.upstream}
            </p>
            <p className="text-neutral-text-secondary font-mono text-xs">{row.transition}</p>
            <p className="text-neutral-text-secondary font-sans text-xs break-all">{row.reason}</p>
          </div>
        )}
        empty={{
          title: active ? "没有匹配的熔断事件" : "暂无熔断事件",
          description: active
            ? "调整上游或事件类型再试。"
            : "上游连续失败达阈值后，open / half-open / closed 迁移会记在这里。",
        }}
        skeletonRows={5}
      />
    </section>
  );
}
