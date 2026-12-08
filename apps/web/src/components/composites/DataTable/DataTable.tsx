// Composites layer — see EmptyState.tsx for the layer contract.
//
// DataTable is presentation only: rows, page number and loading/error flags all
// arrive as props. It never fetches, and it never owns the page state — that is
// the connector's job (frontend-architecture.md). Keeping it server-state
// driven is what lets the same table render every state in Storybook.
//
// The table switches to the caller's card renderer below 28rem of its own
// container, not the viewport: a table inside a page with a 248px sidebar has
// less room than the viewport suggests. The switcher is a container query so
// B3c's mobile-card requirement does not need a second table implementation.

import type { ReactNode } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  type TableVariant,
} from "../../basics/Table/Table.tsx";
import { Pagination, type PaginationVariant } from "../../basics/Pagination/Pagination.tsx";
import { cn } from "../../../lib/cn.ts";
import { EmptyState } from "../EmptyState/EmptyState.tsx";
import { ErrorBanner } from "../ErrorBanner/ErrorBanner.tsx";
import { Skeleton } from "../Skeleton/Skeleton.tsx";
import type { StatusDotStatus } from "../../basics/StatusDot/StatusDot.tsx";

export interface DataTableColumn<T> {
  id: string;
  header: ReactNode;
  /** Right-aligns the column and switches it to the mono stack. */
  numeric?: boolean;
  /** Tailwind width class, e.g. `w-[22%]`. */
  width?: string;
  className?: string;
  /** Truncate with an ellipsis; provide `title` so the full value stays reachable. */
  truncate?: boolean;
  title?: (row: T) => string;
  render: (row: T) => ReactNode;
}

export interface DataTableEmptyState {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: { label: string; onClick: () => void };
  secondaryAction?: { label: string; onClick: () => void };
}

export interface DataTablePagination {
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  variant?: PaginationVariant;
  label?: string;
}

export interface DataTableRowState {
  selected?: boolean;
  alert?: boolean;
  /** V2 signal rail; the status word still appears in a cell. */
  signal?: StatusDotStatus;
}

export interface DataTableProps<T> {
  /** Accessible name for the table and the loading announcement. */
  label: string;
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  variant?: TableVariant;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  empty?: DataTableEmptyState;
  pagination?: DataTablePagination;
  /** Left side of the toolbar, e.g. "近 1h · 2,391 条 · 失败 97". */
  summary?: ReactNode;
  /** Right side of the toolbar, e.g. an export action. */
  actions?: ReactNode;
  rowProps?: (row: T) => DataTableRowState;
  /**
   * Card renderer used below 28rem. Without it the table simply stays a table
   * (and the caller is responsible for keeping it narrow enough).
   */
  renderMobileRow?: (row: T) => ReactNode;
  skeletonRows?: number;
  className?: string;
}

export function DataTable<T>({
  label,
  columns,
  rows,
  rowKey,
  variant = "default",
  loading = false,
  error,
  onRetry,
  empty,
  pagination,
  summary,
  actions,
  rowProps,
  renderMobileRow,
  skeletonRows = 5,
  className,
}: DataTableProps<T>) {
  const hasToolbar = Boolean(summary || actions);
  const isEmpty = !loading && !error && rows.length === 0;

  return (
    <div
      className={cn("@container flex w-full flex-col gap-sm", className)}
      aria-busy={loading || undefined}
    >
      {hasToolbar ? (
        <div className="flex flex-wrap items-center justify-between gap-sm">
          {summary ? (
            <div className="text-neutral-text-secondary font-sans text-xs">{summary}</div>
          ) : null}
          {actions ? <div className="flex items-center gap-sm">{actions}</div> : null}
        </div>
      ) : null}

      {error ? <ErrorBanner message={error} onRetry={onRetry} /> : null}

      {loading ? <Skeleton variant="table" lines={skeletonRows} label={`${label}加载中`} /> : null}

      {isEmpty ? (
        <EmptyState
          title={empty?.title ?? "暂无数据"}
          description={empty?.description}
          icon={empty?.icon}
          action={empty?.action}
          secondaryAction={empty?.secondaryAction}
        />
      ) : null}

      {!loading && !error && rows.length > 0 ? (
        <>
          <div className={cn("w-full", renderMobileRow && "@max-md:hidden")}>
            <Table aria-label={label} variant={variant}>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  {columns.map((column) => (
                    <TableHead key={column.id} numeric={column.numeric} className={column.width}>
                      {column.header}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => {
                  const state = rowProps?.(row);

                  return (
                    <TableRow
                      key={rowKey(row)}
                      selected={state?.selected}
                      alert={state?.alert}
                      signal={state?.signal}
                    >
                      {columns.map((column) => (
                        <TableCell
                          key={column.id}
                          numeric={column.numeric}
                          truncate={column.truncate}
                          title={column.title?.(row)}
                          className={column.className}
                        >
                          {column.render(row)}
                        </TableCell>
                      ))}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {renderMobileRow ? (
            <ul aria-label={`${label}（卡片视图）`} className="hidden flex-col gap-sm @max-md:flex">
              {rows.map((row) => (
                <li key={rowKey(row)}>{renderMobileRow(row)}</li>
              ))}
            </ul>
          ) : null}

          {pagination ? (
            <div className="flex justify-end pt-1">
              <Pagination
                page={pagination.page}
                pageCount={pagination.pageCount}
                onPageChange={pagination.onPageChange}
                variant={pagination.variant ?? "simple"}
                label={pagination.label ?? `${label}分页`}
              />
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
