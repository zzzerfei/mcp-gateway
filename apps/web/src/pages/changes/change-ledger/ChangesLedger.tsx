// Changes ledger presentation (wireframe S3⑤).
//
// The table, drawer and rollback dialog are frozen components; this file owns
// the draft filter form, the row-detail selection and the toolbar. The audit
// trail is read-only for every write except a role-rule snapshot, which is the
// one object type the backend can replay safely.
//
// ChangeTable offers a per-row control only for rollback. To keep read-only
// before/after detail reachable for every object type — and reachable by
// keyboard — the toolbar carries a "查看详情" picker, while clicking a row is
// the mouse shortcut. The picker is additive: it does not alter the table.

import { type MouseEvent, useEffect, useState } from "react";
import { FiRefreshCw, FiRotateCcw } from "react-icons/fi";
import type { ChangeDto, ChangePageDto, PermissionPreviewDto } from "../../../api/types.ts";
import { Button } from "../../../components/basics/Button/Button.tsx";
import { Select } from "../../../components/basics/Select/Select.tsx";
import { TextInput } from "../../../components/basics/TextInput/TextInput.tsx";
import {
  ChangeTable,
  type ChangeRecord,
} from "../../../components/business/ChangeTable/ChangeTable.tsx";
import { DiffSummary } from "../../../components/composites/DiffSummary/DiffSummary.tsx";
import { FilterBar } from "../../../components/composites/FilterBar/FilterBar.tsx";
import { SidePanelDetail } from "../../../components/composites/SidePanelDetail/SidePanelDetail.tsx";
import {
  RollbackDialog,
  type RollbackCounts,
} from "../../../components/business/RollbackDialog/RollbackDialog.tsx";
import {
  CHANGE_ACTION_OPTIONS,
  CHANGE_OBJECT_OPTIONS,
  CHANGE_PAGE_SIZE,
  CHANGE_RANGE_OPTIONS,
  DEFAULT_CHANGE_FILTER,
  changeMetaItems,
  detailEntries,
  formatChangeTime,
  hasActiveFilters,
  isRollbackable,
  objectLabel,
  pageCount,
  summaryText,
  type ChangeActionFilter,
  type ChangeFilterState,
  type ChangeObjectFilter,
  type ChangeRange,
} from "./map.ts";

export interface ChangesLedgerProps {
  /** Filters already committed to the URL. */
  filter: ChangeFilterState;
  onApply: (filter: ChangeFilterState) => void;
  onPageChange: (page: number) => void;
  onRefresh: () => void;
  records: ChangeRecord[];
  page: ChangePageDto | undefined;
  loading: boolean;
  error: string | null;
  /** Owner-only `rbac:write`; omitted removes the rollback entry points. */
  onRollback?: (record: ChangeRecord) => void;
  /** Mouse shortcut: a click anywhere on a row opens its detail. */
  onRowDetail: (record: ChangeRecord) => void;
  detail: ChangeDto | null;
  detailOpen: boolean;
  onDetailOpenChange: (open: boolean) => void;
  onDetailRollback?: (change: ChangeDto) => void;
  rollbackOpen: boolean;
  onRollbackOpenChange: (open: boolean) => void;
  rollbackTarget: ChangeDto | null;
  rollbackPreview: PermissionPreviewDto | null;
  rollbackCurrentRuleCount: number;
  rollbackTargetRuleCount: number;
  rollbackLoading: boolean;
  rollbackSubmitting: boolean;
  rollbackError: string | null;
  onRollbackConfirm: () => void;
}

export function ChangesLedger({
  filter,
  onApply,
  onPageChange,
  onRefresh,
  records,
  page,
  loading,
  error,
  onRollback,
  onRowDetail,
  detail,
  detailOpen,
  onDetailOpenChange,
  onDetailRollback,
  rollbackOpen,
  onRollbackOpenChange,
  rollbackTarget,
  rollbackPreview,
  rollbackCurrentRuleCount,
  rollbackTargetRuleCount,
  rollbackLoading,
  rollbackSubmitting,
  rollbackError,
  onRollbackConfirm,
}: ChangesLedgerProps) {
  const [draft, setDraft] = useState<ChangeFilterState>(filter);
  // Remount the detail picker after a selection so it returns to its
  // placeholder instead of looking like a persistent filter.
  const [pickerVersion, setPickerVersion] = useState(0);
  const { actor, objectType, action, range } = filter;

  // Applied filters can change from the URL (back/forward); the draft must
  // follow or the form would describe a different query than the table.
  useEffect(() => {
    setDraft({ actor, objectType, action, range, page: 1 });
  }, [actor, objectType, action, range]);

  const submit = () => onApply({ ...draft, page: 1 });
  const reset = () => {
    setDraft(DEFAULT_CHANGE_FILTER);
    onApply({ ...DEFAULT_CHANGE_FILTER, page: 1 });
  };

  // Clicking a row opens its snapshot. Buttons (the rollback entry) keep their
  // own meaning, so the delegate skips them.
  const handleTableClick = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest("button") || target.closest("a")) return;

    const row = target.closest("tr");
    // A header click is not a record; only tbody rows map to the page array.
    if (row && !row.closest("thead") && row.parentElement) {
      const body = row.parentElement as HTMLTableSectionElement;
      const index = Array.from(body.rows).indexOf(row);
      const record = records[index];
      if (record) onRowDetail(record);
      return;
    }

    const card = target.closest("li");
    const list = card?.parentElement;
    if (card && list) {
      const index = Array.from(list.children).indexOf(card);
      const record = records[index];
      if (record) onRowDetail(record);
    }
  };

  const current: RollbackCounts = {
    visible: rollbackPreview?.currentCount ?? 0,
    ruleCount: rollbackCurrentRuleCount,
  };
  const target: RollbackCounts = {
    visible: rollbackPreview?.nextCount ?? 0,
    ruleCount: rollbackTargetRuleCount,
  };

  return (
    <div className="flex flex-col gap-lg">
      <FilterBar label="变更筛选" onSubmit={submit} onReset={reset} pending={loading}>
        <TextInput
          label="操作人"
          size="sm"
          value={draft.actor}
          placeholder="如 admin@example.com"
          onChange={(event) => setDraft((value) => ({ ...value, actor: event.target.value }))}
          className="sm:w-48"
        />
        <Select
          label="对象"
          options={CHANGE_OBJECT_OPTIONS.map((option) => ({
            value: option.value || "all",
            label: option.label,
          }))}
          value={draft.objectType || "all"}
          onValueChange={(value) =>
            setDraft((currentFilter) => ({
              ...currentFilter,
              objectType: (value === "all" ? "" : value) as ChangeObjectFilter,
            }))
          }
          variant="filter"
          size="sm"
          className="sm:w-40"
        />
        <Select
          label="动作"
          options={CHANGE_ACTION_OPTIONS.map((option) => ({
            value: option.value || "all",
            label: option.label,
          }))}
          value={draft.action || "all"}
          onValueChange={(value) =>
            setDraft((currentFilter) => ({
              ...currentFilter,
              action: (value === "all" ? "" : value) as ChangeActionFilter,
            }))
          }
          variant="filter"
          size="sm"
          className="sm:w-36"
        />
        <Select
          label="时间范围"
          options={CHANGE_RANGE_OPTIONS}
          value={draft.range}
          onValueChange={(value) =>
            setDraft((currentFilter) => ({ ...currentFilter, range: value as ChangeRange }))
          }
          variant="filter"
          size="sm"
          className="sm:w-36"
        />
      </FilterBar>

      {/* biome-ignore lint/a11y/noStaticElementInteractions: rows are a pointer shortcut; the toolbar picker is the keyboard-accessible path to the same drawer. */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: the frozen table has no focusable rows, so a key handler here would fake focus that does not exist. */}
      <div onClick={handleTableClick}>
        <ChangeTable
          label="变更记录"
          records={records}
          loading={loading}
          error={error}
          onRetry={onRefresh}
          onRollback={onRollback}
          pagination={
            page
              ? {
                  page: page.page,
                  pageCount: pageCount(page.total, CHANGE_PAGE_SIZE),
                  onPageChange,
                }
              : undefined
          }
          summary={page ? summaryText(page, filter) : undefined}
          actions={
            <span className="flex flex-wrap items-center gap-sm">
              <Select
                key={pickerVersion}
                label="查看变更详情"
                labelHidden
                size="sm"
                variant="filter"
                className="w-52"
                placeholder="查看详情"
                options={records.map((record) => ({
                  value: record.id,
                  label: `${record.time} · ${record.objectLabel}`,
                }))}
                onValueChange={(id) => {
                  const record = records.find((item) => item.id === id);
                  if (record) onRowDetail(record);
                  setPickerVersion((version) => version + 1);
                }}
              />
              <Button
                variant="secondary"
                size="sm"
                icon={<FiRefreshCw aria-hidden />}
                onClick={onRefresh}
                disabled={loading}
              >
                刷新
              </Button>
            </span>
          }
          emptyTitle={hasActiveFilters(filter) ? "没有匹配的变更记录" : "暂无变更记录"}
          emptyDescription={
            hasActiveFilters(filter)
              ? "调整操作人、对象、动作或时间范围再试。"
              : "管理端的写操作会留下 before/after 快照。"
          }
        />
      </div>

      <SidePanelDetail
        open={detailOpen}
        onOpenChange={onDetailOpenChange}
        title={detail ? `变更详情 · ${objectLabel(detail)}` : "变更详情"}
        description={
          detail ? `${formatChangeTime(detail.ts)} · ${detail.actor} · ${detail.action}` : undefined
        }
        items={detail ? changeMetaItems(detail) : undefined}
        listLabel="变更信息"
        size="lg"
        footer={
          detail && isRollbackable(detail) && onDetailRollback ? (
            <Button
              variant="secondary"
              size="sm"
              icon={<FiRotateCcw aria-hidden />}
              onClick={() => onDetailRollback(detail)}
            >
              回滚此变更
            </Button>
          ) : undefined
        }
      >
        {detail ? (
          <section className="flex flex-col gap-sm">
            <div className="flex flex-col gap-0.5">
              <h3 className="text-neutral-text-primary font-sans text-sm font-medium">
                变更前 / 变更后
              </h3>
              <p className="text-neutral-text-secondary font-sans text-xs">
                快照来自写入时落库的 before/after；回滚按这份快照重放。
              </p>
            </div>
            <DiffSummary
              beforeLabel="变更前"
              afterLabel="变更后"
              entries={detailEntries(detail)}
              missingLabel="—"
            />
          </section>
        ) : null}
      </SidePanelDetail>

      <RollbackDialog
        open={rollbackOpen}
        onOpenChange={onRollbackOpenChange}
        title={`回滚角色规则 · ${rollbackTarget?.targetId ?? ""}`}
        snapshotAt={rollbackTarget ? formatChangeTime(rollbackTarget.ts) : undefined}
        current={current}
        target={target}
        affectedCallsLast7d={rollbackPreview?.totalImpact7d}
        affectedKeys={rollbackPreview?.affectedKeyCount}
        loading={rollbackLoading || rollbackSubmitting}
        error={rollbackError}
        onConfirm={onRollbackConfirm}
      />
    </div>
  );
}
