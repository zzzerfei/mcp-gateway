// Business layer.
//
// Layer contract (see frontend-architecture.md):
//   - May know gateway domain concepts (tool call, RBAC shadow denial, PII).
//   - Must NOT fetch. Records, pagination and callbacks arrive as props.
//
// Wireframe S2②: the audit ledger answers "who did what, when, and how did it
// end". The row-level result is both colour and word (FORBIDDEN / observe), and
// a failed call gets the table's alert state, because scanning for red is how an
// operator finds the tail of a 2,391-row day. The detail action is the only way
// into AuditDetailDrawer — the row itself stays a table row, not a fake button.
//
// `requestId` is the stable identity that ties an `rbac_would_forbid` row to the
// shadow decision behind it (wireframe S2③ footnote), so it doubles as the
// detail button's accessible name.

import type { ReactNode } from "react";
import { FiChevronRight, FiCheck, FiInbox } from "react-icons/fi";
import { IconButton } from "../../basics/IconButton/IconButton.tsx";
import { Tag } from "../../basics/Tag/Tag.tsx";
import {
  DataTable,
  type DataTableColumn,
  type DataTableEmptyState,
  type DataTablePagination,
  type DataTableRowState,
} from "../../composites/DataTable/DataTable.tsx";
import { cn } from "../../../lib/cn.ts";

export type AuditEvent = "tool_call" | "rbac_would_forbid";
export type AuditResultStatus = "success" | "forbidden" | "busy" | "timeout" | "observe";

export interface AuditResult {
  status: AuditResultStatus;
  /** HTTP status for a successful call, e.g. "200". */
  code?: string;
}

export interface AuditRecord {
  id: string;
  /** Pre-formatted by the caller; the component never reads a clock. */
  time: string;
  event: AuditEvent;
  user: string;
  tool: string;
  upstream: string;
  durationMs?: number;
  result: AuditResult;
  sensitive?: boolean;
  sourceIp?: string;
  requestId: string;
}

export interface AuditTableProps {
  records: AuditRecord[];
  /** Accessible name for the table and its loading announcement. */
  label?: string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  pagination?: DataTablePagination;
  /** Left side of the toolbar, e.g. "近 1h · 2,391 条 · 失败 97". */
  summary?: ReactNode;
  /** Right side of the toolbar, e.g. an export action. */
  actions?: ReactNode;
  /** Opens the detail drawer for the clicked row. */
  onRowSelect?: (record: AuditRecord) => void;
  emptyTitle?: string;
  emptyDescription?: string;
  className?: string;
}

// The words are the contract: a log reader greps for FORBIDDEN, not for red.
const RESULT_LABEL: Record<AuditResultStatus, string> = {
  success: "200",
  forbidden: "FORBIDDEN",
  busy: "UPSTREAM_BUSY",
  timeout: "UPSTREAM_TIMEOUT",
  observe: "observe",
};

const RESULT_TONE: Record<AuditResultStatus, string> = {
  success: "text-status-success-6",
  forbidden: "text-status-error-6",
  busy: "text-status-error-6",
  timeout: "text-status-error-6",
  observe: "text-neutral-text-secondary",
};

// A quick failure is still an alert, but `observe` is not: nothing was blocked
// in shadow mode, so highlighting it would cry wolf.
const ALERT_RESULTS: AuditResultStatus[] = ["forbidden", "busy", "timeout"];

function ResultCell({ result }: { result: AuditResult }) {
  return (
    <span
      data-result={result.status}
      className={cn("inline-flex items-center gap-1 font-mono text-xs", RESULT_TONE[result.status])}
    >
      {result.status === "success" ? <FiCheck aria-hidden="true" className="shrink-0" /> : null}
      {result.code ?? RESULT_LABEL[result.status]}
    </span>
  );
}

function SensitiveCell({ sensitive }: { sensitive?: boolean }) {
  return sensitive ? (
    <Tag variant="danger" size="sm" data-sensitive="true">
      敏感
    </Tag>
  ) : (
    <span className="text-neutral-text-secondary font-mono text-xs">
      <span aria-hidden="true">—</span>
      <span className="sr-only">无敏感数据</span>
    </span>
  );
}

function EventCell({ event }: { event: AuditEvent }) {
  return (
    <span
      data-event={event}
      className={cn(
        "font-mono text-xs",
        event === "rbac_would_forbid" ? "text-status-warning-7" : "text-neutral-text-primary",
      )}
    >
      {event}
    </span>
  );
}

function DetailButton({
  record,
  onRowSelect,
}: {
  record: AuditRecord;
  onRowSelect?: (record: AuditRecord) => void;
}) {
  if (!onRowSelect) return null;

  return (
    <IconButton
      size="sm"
      label={`查看 ${record.requestId} 详情`}
      icon={<FiChevronRight aria-hidden />}
      onClick={() => onRowSelect(record)}
    />
  );
}

export function AuditTable({
  records,
  label = "审计日志",
  loading = false,
  error,
  onRetry,
  pagination,
  summary,
  actions,
  onRowSelect,
  emptyTitle = "暂无审计记录",
  emptyDescription,
  className,
}: AuditTableProps) {
  const columns: DataTableColumn<AuditRecord>[] = [
    {
      id: "time",
      header: "时间",
      width: "w-[9%]",
      render: (record) => (
        <span className="font-mono text-xs whitespace-nowrap">{record.time}</span>
      ),
    },
    {
      id: "event",
      header: "事件",
      width: "w-[13%]",
      render: (record) => <EventCell event={record.event} />,
    },
    {
      id: "user",
      header: "使用者",
      width: "w-[11%]",
      truncate: true,
      title: (record) => record.user,
      render: (record) => <span className="font-mono text-xs">{record.user}</span>,
    },
    {
      id: "tool",
      header: "工具",
      width: "w-[18%]",
      truncate: true,
      title: (record) => record.tool,
      render: (record) => (
        <span className="font-mono text-xs" data-event={record.event}>
          {record.tool}
        </span>
      ),
    },
    {
      id: "upstream",
      header: "上游",
      width: "w-[11%]",
      truncate: true,
      title: (record) => record.upstream,
      render: (record) => (
        <span className="text-neutral-text-secondary font-mono text-xs">{record.upstream}</span>
      ),
    },
    {
      id: "duration",
      header: "耗时",
      width: "w-[9%]",
      numeric: true,
      render: (record) => (
        <span className="font-mono text-xs tabular-nums">
          {record.durationMs === undefined ? "—" : `${record.durationMs}ms`}
        </span>
      ),
    },
    {
      id: "result",
      header: "结果",
      width: "w-[13%]",
      render: (record) => <ResultCell result={record.result} />,
    },
    {
      id: "sensitive",
      header: "敏感",
      width: "w-[7%]",
      render: (record) => <SensitiveCell sensitive={record.sensitive} />,
    },
    {
      id: "source-ip",
      header: "来源 IP",
      width: "w-[10%]",
      render: (record) => (
        <span className="text-neutral-text-secondary font-mono text-xs">
          {record.sourceIp ?? "—"}
        </span>
      ),
    },
  ];

  if (onRowSelect) {
    columns.push({
      id: "detail",
      header: <span className="sr-only">详情</span>,
      width: "w-[3rem]",
      render: (record) => <DetailButton record={record} onRowSelect={onRowSelect} />,
    });
  }

  const empty: DataTableEmptyState = {
    title: emptyTitle,
    description: emptyDescription,
    icon: <FiInbox />,
  };

  const rowProps = (record: AuditRecord): DataTableRowState => ({
    alert: ALERT_RESULTS.includes(record.result.status),
  });

  const renderMobileRow = (record: AuditRecord) => (
    <div className="border-neutral-border bg-neutral-bg-container flex flex-col gap-2 rounded-md border p-md">
      <div className="flex items-start justify-between gap-sm">
        <p className="text-neutral-text-primary font-mono text-sm">{record.tool}</p>
        <SensitiveCell sensitive={record.sensitive} />
      </div>

      <div className="flex flex-wrap items-center gap-x-md gap-y-1">
        <span className="text-neutral-text-secondary font-mono text-xs">{record.time}</span>
        <EventCell event={record.event} />
        <ResultCell result={record.result} />
      </div>

      <p className="text-neutral-text-secondary font-sans text-xs">
        <span className="font-mono text-neutral-text-primary">{record.user}</span>
        {" · "}
        <span className="font-mono">{record.upstream}</span>
        {record.durationMs === undefined ? null : ` · ${record.durationMs}ms`}
      </p>

      {onRowSelect ? (
        <div className="flex justify-end pt-1">
          <DetailButton record={record} onRowSelect={onRowSelect} />
        </div>
      ) : null}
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
      rowProps={rowProps}
      renderMobileRow={renderMobileRow}
      className={className}
    />
  );
}
