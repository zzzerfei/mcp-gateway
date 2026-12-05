// Composites layer — see EmptyState.tsx for the layer contract.
//
// One number, one label, optional movement. The arrow and the text both encode
// direction, so the sentiment colour is reinforcement rather than the only
// channel (DESIGN.md §4 and AC-UI-8).

import type { ReactNode } from "react";
import { FiArrowDownRight, FiArrowUpRight, FiMinus } from "react-icons/fi";
import { Tag } from "../../basics/Tag/Tag.tsx";
import { cn } from "../../../lib/cn.ts";

export type MetricTrendDirection = "up" | "down" | "flat";
export type MetricTrendSentiment = "positive" | "negative" | "neutral";
export type MetricCardSize = "sm" | "md";

export interface MetricTrend {
  value: string;
  direction: MetricTrendDirection;
  /**
   * Whether this movement is good. A rising failure rate is `up` + negative;
   * the component never infers business meaning from the direction.
   */
  sentiment?: MetricTrendSentiment;
}

export interface MetricCardProps {
  label: string;
  value: ReactNode;
  /** Rendered after the value in the smaller prose size, e.g. "ms". */
  unit?: string;
  trend?: MetricTrend;
  /** Draws the alert border and the textual "需关注" marker. */
  alert?: boolean;
  hint?: string;
  size?: MetricCardSize;
  className?: string;
}

const TREND_ICON = {
  up: FiArrowUpRight,
  down: FiArrowDownRight,
  flat: FiMinus,
} as const;

const SENTIMENT: Record<MetricTrendSentiment, string> = {
  positive: "text-status-success-6",
  negative: "text-status-error-6",
  neutral: "text-neutral-text-secondary",
};

const SIZES: Record<MetricCardSize, { card: string; value: string }> = {
  sm: { card: "p-md", value: "text-xl" },
  md: { card: "p-lg", value: "text-2xl" },
};

export function MetricCard({
  label,
  value,
  unit,
  trend,
  alert = false,
  hint,
  size = "md",
  className,
}: MetricCardProps) {
  const TrendIcon = trend ? TREND_ICON[trend.direction] : null;
  const sentiment = SENTIMENT[trend?.sentiment ?? "neutral"];
  const sizing = SIZES[size];

  return (
    <div
      data-state={alert ? "alert" : undefined}
      className={cn(
        "bg-neutral-bg-container rounded-md border",
        alert ? "border-status-error-6" : "border-neutral-border",
        sizing.card,
        className,
      )}
    >
      <div className="flex items-start justify-between gap-sm">
        <p className="text-neutral-text-secondary font-sans text-xs">{label}</p>
        {alert ? (
          <Tag variant="danger" size="sm">
            需关注
          </Tag>
        ) : null}
      </div>

      <div className="mt-sm flex flex-wrap items-baseline gap-x-1 gap-y-0.5">
        <span
          className={cn(
            "text-neutral-text-primary font-mono font-medium tabular-nums",
            sizing.value,
          )}
        >
          {value}
        </span>
        {unit ? (
          <span className="text-neutral-text-secondary font-sans text-xs">{unit}</span>
        ) : null}
      </div>

      {trend ? (
        <p className={cn("mt-1 flex items-center gap-1 font-mono text-xs", sentiment)}>
          {TrendIcon ? <TrendIcon aria-hidden className="size-3.5" /> : null}
          <span>{trend.value}</span>
          <span className="sr-only">
            {trend.direction === "up" ? "，上升" : trend.direction === "down" ? "，下降" : "，持平"}
          </span>
        </p>
      ) : null}

      {/* tertiary is only 4.31:1 on bg-container at 12px; secondary keeps the
          hint subordinate without falling under AC-UI-6. */}
      {hint ? <p className="text-neutral-text-secondary mt-1 font-sans text-xs">{hint}</p> : null}
    </div>
  );
}
