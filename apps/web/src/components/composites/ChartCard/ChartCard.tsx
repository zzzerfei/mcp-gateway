// Composites layer — see EmptyState.tsx for the layer contract.
//
// The card owns the title/empty/loading frame; the Chart (or any other visual)
// arrives as children. Keeping that split means ReportCard can later swap the
// chart for a table without forking the frame, and ChartCard stays unaware of
// what the data means.

import type { ReactNode } from "react";
import { cn } from "../../../lib/cn.ts";
import { EmptyState } from "../EmptyState/EmptyState.tsx";
import { Skeleton } from "../Skeleton/Skeleton.tsx";

export interface ChartCardProps {
  title: string;
  description?: string;
  /** Series swatches or a short explanation of the visual. */
  legend?: ReactNode;
  /** Caveats, targets or a "last updated" note. */
  footnote?: ReactNode;
  /** Card-level action, e.g. a range switch. */
  actions?: ReactNode;
  loading?: boolean;
  empty?: boolean;
  emptyLabel?: string;
  children: ReactNode;
  className?: string;
}

export function ChartCard({
  title,
  description,
  legend,
  footnote,
  actions,
  loading = false,
  empty = false,
  emptyLabel = "暂无数据",
  children,
  className,
}: ChartCardProps) {
  return (
    <section
      aria-label={title}
      data-state={loading ? "loading" : empty ? "empty" : "ready"}
      className={cn(
        "border-neutral-border bg-neutral-bg-container flex flex-col rounded-md border p-lg",
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-sm">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="text-neutral-text-primary truncate font-sans text-sm font-medium">
            {title}
          </h3>
          {description ? (
            <p className="text-neutral-text-secondary font-sans text-xs">{description}</p>
          ) : null}
        </div>

        {actions ? <div className="flex shrink-0 items-center gap-sm">{actions}</div> : null}
      </div>

      {legend ? <div className="mt-sm flex flex-wrap items-center gap-sm">{legend}</div> : null}

      <div className="mt-md min-w-0 flex-1">
        {loading ? (
          <Skeleton variant="chart" label={`${title}加载中`} />
        ) : empty ? (
          <EmptyState variant="compact" title={emptyLabel} />
        ) : (
          children
        )}
      </div>

      {footnote ? (
        <p className="text-neutral-text-secondary mt-sm font-sans text-xs">{footnote}</p>
      ) : null}
    </section>
  );
}
