// Basics layer — see Button.tsx for the layer contract.

import { FiChevronLeft, FiChevronRight } from "react-icons/fi";
import { cn } from "../../../lib/cn.ts";
import { IconButton } from "../IconButton/IconButton.tsx";
import { buildPageItems } from "./pagination.ts";

export type PaginationVariant = "simple" | "full";

export interface PaginationProps {
  /** 1-based current page. */
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  variant?: PaginationVariant;
  disabled?: boolean;
  /** Accessible name for the <nav> landmark. */
  label?: string;
  className?: string;
}

export function Pagination({
  page,
  pageCount,
  onPageChange,
  variant = "full",
  disabled = false,
  label = "分页",
  className,
}: PaginationProps) {
  if (pageCount <= 0) return null;

  const current = Math.min(Math.max(page, 1), pageCount);
  const atStart = current <= 1;
  const atEnd = current >= pageCount;

  const pageButton = (value: number) => {
    const isCurrent = value === current;

    return (
      <button
        key={value}
        type="button"
        // The current page is in the a11y tree as the page marker, not just
        // painted differently.
        aria-current={isCurrent ? "page" : undefined}
        aria-label={`第 ${value} 页`}
        disabled={disabled}
        onClick={() => onPageChange(value)}
        className={cn(
          "inline-flex h-7 min-w-7 items-center justify-center rounded-sm px-1.5 text-xs font-medium transition-colors",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-6",
          "disabled:cursor-not-allowed disabled:opacity-50",
          isCurrent
            ? "bg-primary-1 text-primary-6"
            : "text-neutral-text-secondary hover:bg-neutral-bg-elevated hover:text-neutral-text-primary",
        )}
      >
        {value}
      </button>
    );
  };

  return (
    <nav aria-label={label} className={cn("flex items-center gap-1", className)}>
      <IconButton
        label="上一页"
        icon={<FiChevronLeft aria-hidden />}
        size="sm"
        variant="neutral"
        disabled={disabled || atStart}
        onClick={() => onPageChange(current - 1)}
      />

      {variant === "simple" ? (
        <span className="text-neutral-text-secondary px-2 font-sans text-xs tabular-nums">
          第 {current} / {pageCount} 页
        </span>
      ) : (
        buildPageItems(current, pageCount).map((item, index, items) =>
          item === "ellipsis" ? (
            <span
              // The page an ellipsis follows is stable across renders, unlike
              // the map index.
              key={`ellipsis-after-${items[index - 1]}`}
              aria-hidden="true"
              className="text-neutral-text-secondary px-1 text-xs"
            >
              …
            </span>
          ) : (
            pageButton(item)
          ),
        )
      )}

      <IconButton
        label="下一页"
        icon={<FiChevronRight aria-hidden />}
        size="sm"
        variant="neutral"
        disabled={disabled || atEnd}
        onClick={() => onPageChange(current + 1)}
      />
    </nav>
  );
}
