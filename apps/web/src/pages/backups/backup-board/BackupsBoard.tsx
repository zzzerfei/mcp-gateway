// Backups board presentation (wireframe S4④).
//
// The page states the scope up front: there is no automatic cron, only manual
// dumps and their history. The summary card is rendered only once something has
// run — a green "正常" tile over an empty history would imply a schedule that
// does not exist.
//
// The table has no trigger/duration/error columns in the backing table, so the
// columns show only what is stored. The failure reason lives in the service log
// and the summary repeats that honestly.

import { FiHardDrive, FiRefreshCw } from "react-icons/fi";
import type { BackupPageDto } from "../../../api/types.ts";
import { Button } from "../../../components/basics/Button/Button.tsx";
import { IconButton } from "../../../components/basics/IconButton/IconButton.tsx";
import { Tag } from "../../../components/basics/Tag/Tag.tsx";
import { BackupSummary } from "../../../components/business/BackupSummary/BackupSummary.tsx";
import {
  DataTable,
  type DataTableColumn,
} from "../../../components/composites/DataTable/DataTable.tsx";
import { Skeleton } from "../../../components/composites/Skeleton/Skeleton.tsx";
import {
  BACKUP_PAGE_SIZE,
  backupsSummaryText,
  pageCount,
  toBackupRow,
  toSummaryProps,
  type BackupRow,
} from "./map.ts";

export interface BackupsBoardProps {
  data?: BackupPageDto;
  loading: boolean;
  error: string | null;
  creating: boolean;
  /** `backups:write`; false hides every manual-backup affordance. */
  canWrite: boolean;
  onRetry: () => void;
  onPageChange: (page: number) => void;
  onCreate: () => void;
}

const COLUMNS: DataTableColumn<BackupRow>[] = [
  {
    id: "time",
    header: "时间",
    width: "w-[18%]",
    render: (row) => (
      <span className="text-neutral-text-primary font-mono text-xs tabular-nums">{row.time}</span>
    ),
  },
  {
    id: "filename",
    header: "文件名",
    truncate: true,
    title: (row) => row.filename,
    render: (row) => <span className="font-mono text-xs">{row.filename}</span>,
  },
  {
    id: "trigger",
    header: "触发",
    width: "w-[10%]",
    render: (row) => (
      <span className="text-neutral-text-secondary font-sans text-xs">{row.trigger}</span>
    ),
  },
  {
    id: "size",
    header: "大小",
    numeric: true,
    width: "w-[14%]",
    render: (row) => <span className="font-mono text-xs tabular-nums">{row.size}</span>,
  },
  {
    id: "status",
    header: "状态",
    width: "w-[12%]",
    render: (row) => (
      <Tag variant={row.statusVariant} size="sm">
        {row.statusLabel}
      </Tag>
    ),
  },
];

export function BackupsBoard({
  data,
  loading,
  error,
  creating,
  canWrite,
  onRetry,
  onPageChange,
  onCreate,
}: BackupsBoardProps) {
  const hasHistory = Boolean(data && data.total > 0);
  const rows = (data?.items ?? []).map(toBackupRow);

  return (
    <div className="flex flex-col gap-lg">
      {/* The scope note lives in the page description and the summary/empty
          state; repeating it a third time here was visual noise. */}
      {loading && !data ? <Skeleton variant="card" label="备份摘要加载中" /> : null}
      {hasHistory && data ? <BackupSummary {...toSummaryProps(data)} /> : null}

      <DataTable
        label="备份历史"
        columns={COLUMNS}
        rows={rows}
        rowKey={(row) => row.id}
        loading={loading}
        error={error}
        onRetry={onRetry}
        pagination={
          data
            ? {
                page: data.page,
                pageCount: pageCount(data.total, BACKUP_PAGE_SIZE),
                onPageChange,
                label: "备份历史分页",
              }
            : undefined
        }
        summary={data ? backupsSummaryText(data) : undefined}
        actions={
          <span className="flex items-center gap-sm">
            {canWrite ? (
              <Button
                size="sm"
                icon={<FiHardDrive aria-hidden />}
                loading={creating}
                onClick={onCreate}
              >
                立即备份
              </Button>
            ) : null}
            <IconButton
              label="刷新备份历史"
              icon={<FiRefreshCw aria-hidden />}
              size="sm"
              onClick={onRetry}
              disabled={loading || creating}
            />
          </span>
        }
        renderMobileRow={(row) => (
          <div className="border-neutral-border bg-neutral-bg-container flex flex-col gap-1 rounded-md border p-sm">
            <div className="flex items-center justify-between gap-sm">
              <span className="text-neutral-text-primary font-mono text-xs tabular-nums">
                {row.time}
              </span>
              <Tag variant={row.statusVariant} size="sm">
                {row.statusLabel}
              </Tag>
            </div>
            <p
              className="text-neutral-text-primary truncate font-mono text-xs"
              title={row.filename}
            >
              {row.filename}
            </p>
            <div className="flex items-center justify-between gap-sm font-mono text-xs">
              <span className="text-neutral-text-secondary">{row.trigger}</span>
              <span className="text-neutral-text-secondary tabular-nums">{row.size}</span>
            </div>
          </div>
        )}
        empty={{
          title: "暂无备份记录",
          description: canWrite
            ? "自动备份 cron 不在本期范围；点击「立即备份」生成一份手动备份。"
            : "自动备份 cron 不在本期范围；只有所有者可以触发手动备份。",
          action: canWrite ? { label: "立即备份", onClick: onCreate } : undefined,
        }}
        skeletonRows={5}
      />
    </div>
  );
}
