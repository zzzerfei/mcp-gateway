// Composites layer — see EmptyState.tsx for the layer contract.
//
// Loading keeps the page's shape: a skeleton with the same silhouette reads as
// "content is coming", while a centred spinner replaces the structure and makes
// the layout jump when data lands (DESIGN.md §3/§4).
//
// One live region per skeleton, not one per block: assistive tech should hear
// "加载中" once, not once per grey rectangle.

import { cn } from "../../../lib/cn.ts";

export type SkeletonVariant = "text" | "card" | "chart" | "table";

export interface SkeletonProps {
  variant?: SkeletonVariant;
  /** Text lines (text variant) or table body rows (table variant). */
  lines?: number;
  label?: string;
  className?: string;
}

// Fixed key pools keep the generated placeholders stable without using the
// map index as a key (Biome's noArrayIndexKey). Eight is the display ceiling;
// callers asking for more lines are rendering a wall of grey, not a skeleton.
const TEXT_LINE_KEYS = ["l1", "l2", "l3", "l4", "l5", "l6", "l7", "l8"];
const TABLE_ROW_KEYS = ["r1", "r2", "r3", "r4", "r5", "r6", "r7", "r8"];

function Bar({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("bg-neutral-bg-elevated block animate-pulse rounded-sm", className)}
    />
  );
}

export function Skeleton({
  variant = "text",
  lines = 3,
  label = "加载中",
  className,
}: SkeletonProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      data-variant={variant}
      className={cn("w-full", className)}
    >
      <span className="sr-only">{label}</span>

      <div aria-hidden="true">
        {variant === "text" ? (
          <div className="flex flex-col gap-2">
            {TEXT_LINE_KEYS.slice(0, lines).map((key, index) => (
              <Bar
                // The last line is shorter so the block reads as prose, not a
                // table of full-width rows.
                key={key}
                className={cn("h-3.5", index === lines - 1 ? "w-3/5" : "w-full")}
              />
            ))}
          </div>
        ) : null}

        {variant === "card" ? (
          <div className="border-neutral-border bg-neutral-bg-container flex flex-col gap-sm rounded-md border p-lg">
            <Bar className="h-3 w-1/3" />
            <Bar className="h-6 w-2/5" />
            <Bar className="h-3 w-3/4" />
          </div>
        ) : null}

        {variant === "chart" ? (
          <div className="border-neutral-border bg-neutral-bg-container rounded-md border p-lg">
            <Bar className="mb-md h-3 w-1/4" />
            <div className="flex h-24 items-end gap-2">
              {[38, 58, 30, 72, 48, 64, 52].map((height) => (
                <span
                  // Deterministic heights: a random shimmer makes snapshots
                  // and screenshots flap for no product reason.
                  key={height}
                  className="bg-neutral-bg-elevated block flex-1 animate-pulse rounded-sm"
                  style={{ height: `${height}%` }}
                />
              ))}
            </div>
          </div>
        ) : null}

        {variant === "table" ? (
          <div className="border-neutral-border overflow-hidden rounded-md border">
            <div className="border-neutral-divider bg-neutral-bg-elevated flex gap-md border-b px-md py-3">
              <Bar className="h-3 w-1/4" />
              <Bar className="h-3 w-1/5" />
              <Bar className="h-3 w-1/6" />
              <Bar className="ml-auto h-3 w-16" />
            </div>
            {TABLE_ROW_KEYS.slice(0, lines).map((key) => (
              <div
                key={key}
                className="border-neutral-divider flex gap-md border-b px-md py-3 last:border-b-0"
              >
                <Bar className="h-3 w-1/3" />
                <Bar className="h-3 w-1/5" />
                <Bar className="h-3 w-1/6" />
                <Bar className="ml-auto h-3 w-12" />
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
