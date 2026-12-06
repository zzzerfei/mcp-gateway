// Business layer.
//
// Layer contract (see frontend-architecture.md):
//   - May know gateway change-log concepts (role rules, keys, upstreams).
//   - Must NOT fetch. Records and the rollback callback arrive as props.
//
// Wireframe S3⑤: the audit trail of admin writes, with a rollback entry only on
// role-rule changes. That restriction is a rule, not a layout preference: a key
// revocation and an upstream edit are not undoable by replaying a snapshot, and
// offering the button anyway would teach operators that it is harmless.
//
// The action is a Tag with a word (`update` / `revoke` / `rollback`) so the
// three variants survive greyscale screenshots and screen readers.

import type { ReactNode } from "react";
import { FiInbox, FiRotateCcw } from "react-icons/fi";
import { Button } from "../../basics/Button/Button.tsx";
import { Tag, type TagVariant } from "../../basics/Tag/Tag.tsx";
import {
  DataTable,
  type DataTableColumn,
  type DataTableEmptyState,
  type DataTablePagination,
} from "../../composites/DataTable/DataTable.tsx";

export type ChangeAction = "update" | "revoke" | "rollback";

export type ChangeObjectType = "role-rule" | "key" | "upstream" | "tool" | "setting";

export interface ChangeRecord {
  id: string;
  /** Pre-formatted by the caller; the component never reads a clock. */
  time: string;
  actor: string;
  objectType: ChangeObjectType;
  /** Human label, e.g. "权限规则 · intern". */
  objectLabel: string;
  action: ChangeAction;
  summary: string;
}

export interface ChangeTableProps {
  records: ChangeRecord[];
  /** Accessible name for the table and its loading announcement. */
  label?: string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  pagination?: DataTablePagination;
  summary?: ReactNode;
  actions?: ReactNode;
  /** Rollback is offered only for role-rule records. */
  onRollback?: (record: ChangeRecord) => void;
  emptyTitle?: string;
  emptyDescription?: string;
  className?: string;
}

const ACTION_VARIANT: Record<ChangeAction, TagVariant> = {
  update: "info",
  revoke: "danger",
  rollback: "warning",
};

function canRollback(record: ChangeRecord): boolean {
  return record.objectType === "role-rule";
}

function RollbackButton({
  record,
  onRollback,
}: {
  record: ChangeRecord;
  onRollback?: (record: ChangeRecord) => void;
}) {
  if (!onRollback || !canRollback(record)) return null;

  return (
    <Button
      size="sm"
      variant="ghost"
      icon={<FiRotateCcw aria-hidden />}
      onClick={() => onRollback(record)}
    >
      回滚
    </Button>
  );
}

export function ChangeTable({
  records,
  label = "变更记录",
  loading = false,
  error,
  onRetry,
  pagination,
  summary,
  actions,
  onRollback,
  emptyTitle = "暂无变更记录",
  emptyDescription,
  className,
}: ChangeTableProps) {
  const columns: DataTableColumn<ChangeRecord>[] = [
    {
      id: "time",
      header: "时间",
      width: "w-[12%]",
      render: (record) => (
        <span className="font-mono text-xs whitespace-nowrap">{record.time}</span>
      ),
    },
    {
      id: "actor",
      header: "操作人",
      width: "w-[11%]",
      truncate: true,
      title: (record) => record.actor,
      render: (record) => <span className="font-mono text-xs">{record.actor}</span>,
    },
    {
      id: "object",
      header: "对象",
      width: "w-[22%]",
      truncate: true,
      title: (record) => record.objectLabel,
      render: (record) => (
        <span className="font-mono text-xs" data-object-type={record.objectType}>
          {record.objectLabel}
        </span>
      ),
    },
    {
      id: "action",
      header: "动作",
      width: "w-[10%]",
      render: (record) => (
        <Tag variant={ACTION_VARIANT[record.action]} size="sm" data-action={record.action}>
          {record.action}
        </Tag>
      ),
    },
    {
      id: "summary",
      header: "变更摘要",
      width: "w-[36%]",
      truncate: true,
      title: (record) => record.summary,
      render: (record) => <span className="font-sans text-xs md:text-sm">{record.summary}</span>,
    },
  ];

  if (onRollback) {
    columns.push({
      id: "rollback",
      header: "操作",
      width: "w-[9%]",
      render: (record) => <RollbackButton record={record} onRollback={onRollback} />,
    });
  }

  const empty: DataTableEmptyState = {
    title: emptyTitle,
    description: emptyDescription,
    icon: <FiInbox />,
  };

  const renderMobileRow = (record: ChangeRecord) => (
    <div className="border-neutral-border bg-neutral-bg-container flex flex-col gap-2 rounded-md border p-md">
      <div className="flex items-start justify-between gap-sm">
        <p className="text-neutral-text-primary font-mono text-sm">{record.objectLabel}</p>
        <Tag variant={ACTION_VARIANT[record.action]} size="sm" data-action={record.action}>
          {record.action}
        </Tag>
      </div>

      <p className="text-neutral-text-secondary line-clamp-2 font-sans text-xs">{record.summary}</p>

      <div className="flex flex-wrap items-center justify-between gap-sm">
        <span className="text-neutral-text-secondary font-mono text-xs">
          {record.time} · {record.actor}
        </span>
        <RollbackButton record={record} onRollback={onRollback} />
      </div>
    </div>
  );

  return (
    <DataTable
      label={label}
      columns={columns}
      rows={records}
      rowKey={(record) => record.id}
      loading={loading}
      error={error}
      onRetry={onRetry}
      empty={empty}
      pagination={pagination}
      summary={summary}
      actions={actions}
      renderMobileRow={renderMobileRow}
      className={className}
    />
  );
}
