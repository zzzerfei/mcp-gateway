// Basics layer — see Button.tsx for the layer contract.
//
// Native table semantics are kept throughout: <table>/<thead>/<tbody>/<tr>/
// <th>/<td> already give screen readers row and column relationships that a
// grid of divs would have to rebuild. These exports are styling wrappers, not
// a data table — pagination, loading and empty states belong to Composites.

import type {
  HTMLAttributes,
  TableHTMLAttributes,
  TdHTMLAttributes,
  ThHTMLAttributes,
} from "react";
import { cn } from "../../../lib/cn.ts";

export type TableVariant = "default" | "compact";

export interface TableProps extends TableHTMLAttributes<HTMLTableElement> {
  variant?: TableVariant;
}

export function Table({ variant = "default", className, ...rest }: TableProps) {
  return (
    <table
      className={cn(
        "w-full table-fixed border-collapse text-sm",
        // Compact changes the rhythm of every descendant cell; writing it as a
        // variant here keeps the cell components free of a "dense" prop.
        variant === "compact" && "[&_td]:py-1.5 [&_td]:text-xs [&_th]:h-8",
        className,
      )}
      {...rest}
    />
  );
}

export function TableHeader({ className, ...rest }: HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={cn("border-neutral-border border-b", className)} {...rest} />;
}

export function TableBody({ className, ...rest }: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn("divide-neutral-divider divide-y", className)} {...rest} />;
}

export interface TableRowProps extends HTMLAttributes<HTMLTableRowElement> {
  /** Selected row, e.g. the role being edited. Exposed via aria-selected. */
  selected?: boolean;
  /** Row carrying an alert/denial; pair it with a Tag so meaning is textual. */
  alert?: boolean;
}

export function TableRow({ selected = false, alert = false, className, ...rest }: TableRowProps) {
  return (
    <tr
      aria-selected={selected || undefined}
      data-state={alert ? "alert" : selected ? "selected" : undefined}
      className={cn(
        "transition-colors hover:bg-neutral-bg-elevated",
        selected && "bg-primary-1 hover:bg-primary-1",
        alert && "bg-status-error-1 hover:bg-status-error-1",
        className,
      )}
      {...rest}
    />
  );
}

export interface TableHeadProps extends ThHTMLAttributes<HTMLTableCellElement> {
  /** Right-aligns numeric columns and switches to the mono stack. */
  numeric?: boolean;
}

export function TableHead({ numeric = false, className, ...rest }: TableHeadProps) {
  return (
    <th
      scope="col"
      className={cn(
        "text-neutral-text-secondary h-10 px-md text-left align-middle font-sans text-xs font-medium whitespace-nowrap",
        numeric && "text-right",
        className,
      )}
      {...rest}
    />
  );
}

export interface TableCellProps extends TdHTMLAttributes<HTMLTableCellElement> {
  numeric?: boolean;
  /** Truncates with an ellipsis; set title or wrap the content in Tooltip. */
  truncate?: boolean;
}

export function TableCell({
  numeric = false,
  truncate = false,
  className,
  children,
  title,
  ...rest
}: TableCellProps) {
  return (
    <td
      title={title}
      className={cn(
        "text-neutral-text-primary px-md py-3 align-middle",
        numeric && "text-right font-mono tabular-nums",
        // A table cell only clips if it is allowed to be narrower than its
        // content; max-w-0 + w-full is the table equivalent of min-w-0.
        truncate && "w-full max-w-0",
        className,
      )}
      {...rest}
    >
      {truncate ? <span className="block truncate">{children}</span> : children}
    </td>
  );
}
