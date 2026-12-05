// Composites layer — see EmptyState.tsx for the layer contract.
//
// A real <form>, not a div: Enter submits from any text field, and the reset
// button is explicitly type=button so it never submits by accident. The bar is
// controlled — it holds no filter state, it reports intent; the page owns the
// query string (frontend-architecture.md: filter state belongs in the URL).

import type { FormEvent, ReactNode } from "react";
import { FiRotateCcw } from "react-icons/fi";
import { Button } from "../../basics/Button/Button.tsx";
import { cn } from "../../../lib/cn.ts";
import { SearchInput } from "../SearchInput/SearchInput.tsx";

export type FilterBarVariant = "default" | "compact";

export interface FilterBarSearch {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  labelHidden?: boolean;
  placeholder?: string;
}

export interface FilterBarProps {
  /** The search slot. Omit for filter rows that only use selects. */
  search?: FilterBarSearch;
  /** Selects, checkboxes and other filter controls, laid out in one row. */
  children?: ReactNode;
  onSubmit?: () => void;
  onReset?: () => void;
  queryLabel?: string;
  resetLabel?: string;
  /** Blocks the query action and shows its spinner while a request is in flight. */
  pending?: boolean;
  /** Right-aligned slot: a result count, an export link, or similar. */
  actions?: ReactNode;
  variant?: FilterBarVariant;
  /** Accessible name for the form landmark. */
  label?: string;
  className?: string;
}

export function FilterBar({
  search,
  children,
  onSubmit,
  onReset,
  queryLabel = "查询",
  resetLabel = "重置",
  pending = false,
  actions,
  variant = "default",
  label = "筛选条件",
  className,
}: FilterBarProps) {
  const compact = variant === "compact";

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit?.();
  };

  return (
    <form
      aria-label={label}
      onSubmit={handleSubmit}
      className={cn(
        "flex flex-col gap-md",
        compact && "gap-sm",
        "lg:flex-row lg:flex-wrap lg:items-end",
        className,
      )}
    >
      {search ? (
        <div className={cn("w-full", compact ? "lg:w-56" : "lg:w-64")}>
          <SearchInput
            value={search.value}
            onChange={search.onChange}
            label={search.label ?? "搜索"}
            labelHidden={search.labelHidden}
            placeholder={search.placeholder}
            disabled={pending}
          />
        </div>
      ) : null}

      <div
        className={cn(
          "flex flex-1 flex-col gap-sm sm:flex-row sm:flex-wrap sm:items-end",
          compact && "gap-sm",
        )}
      >
        {children}
      </div>

      {onSubmit || onReset ? (
        <div className="flex shrink-0 items-end gap-sm">
          {onSubmit ? (
            <Button type="submit" size="sm" loading={pending}>
              {queryLabel}
            </Button>
          ) : null}
          {onReset ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              icon={<FiRotateCcw aria-hidden />}
              disabled={pending}
              onClick={onReset}
            >
              {resetLabel}
            </Button>
          ) : null}
        </div>
      ) : null}

      {actions ? <div className="flex shrink-0 items-center">{actions}</div> : null}
    </form>
  );
}
