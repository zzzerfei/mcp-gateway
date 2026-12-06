// Composites layer — see EmptyState.tsx for the layer contract.
//
// Hand-written SVG on purpose: chart libraries add a second styling system and
// a bundle, while these four shapes are a handful of elements each. Bars and
// lines are stretched with preserveAspectRatio="none" so they fill the card;
// grid lines and strokes use non-scaling-stroke so they stay 1px.
//
// The visual SVG is aria-hidden and paired with a screen-reader list of the
// same numbers. That is the text alternative: a role="img" label alone would
// say "a chart" without saying what the chart contains.

import { EmptyState } from "../EmptyState/EmptyState.tsx";
import { Skeleton } from "../Skeleton/Skeleton.tsx";
import { cn } from "../../../lib/cn.ts";

export type ChartVariant = "bar" | "line" | "sparkline" | "horizontal";
export type ChartTone = "default" | "accent" | "danger";

export interface ChartDatum {
  label: string;
  value: number;
  /** Per-datum emphasis for bar/horizontal; ignored by line/sparkline. */
  tone?: ChartTone;
}

export interface ChartProps {
  variant?: ChartVariant;
  data: ChartDatum[];
  /** Accessible name and the card's title when used inside ChartCard. */
  label: string;
  valueFormatter?: (value: number) => string;
  /** Plot height in px. Bar/line default to 128, sparkline to 32. */
  height?: number;
  /** Series colour for line and sparkline. */
  tone?: ChartTone;
  loading?: boolean;
  emptyLabel?: string;
  className?: string;
}

const BAR_FILL: Record<ChartTone, string> = {
  default: "fill-neutral-bg-elevated stroke-neutral-border",
  accent: "fill-primary-1 stroke-primary-6",
  danger: "fill-status-error-1 stroke-status-error-6",
};

const LINE_STROKE: Record<ChartTone, string> = {
  default: "stroke-secondary-6",
  accent: "stroke-primary-6",
  danger: "stroke-status-error-6",
};

const HORIZONTAL_FILL: Record<ChartTone, string> = {
  default: "fill-secondary-6",
  accent: "fill-primary-6",
  danger: "fill-status-error-6",
};

const defaultFormatter = (value: number) => value.toLocaleString("en-US");

function GridLines() {
  return (
    <>
      {[0, 25, 50, 75, 100].map((y) => (
        <line
          key={y}
          x1={0}
          x2={100}
          y1={y}
          y2={y}
          className="stroke-neutral-divider"
          strokeWidth={0.5}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </>
  );
}

function linePoints(data: ChartDatum[], max: number): string {
  const points = data.map((datum, index) => {
    const x = data.length === 1 ? 50 : (index / (data.length - 1)) * 100;
    // Leave a little headroom at the top so the peak is not clipped by the
    // viewBox edge.
    const y = 97 - (Math.max(0, datum.value) / max) * 94;
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  });

  // A single point has no line segment; duplicating it makes the polyline
  // render a dot-sized mark instead of an invisible path.
  return points.length === 1 ? `${points[0]} ${points[0]}` : points.join(" ");
}

export function Chart({
  variant = "bar",
  data,
  label,
  valueFormatter = defaultFormatter,
  height,
  tone = "accent",
  loading = false,
  emptyLabel = "暂无数据",
  className,
}: ChartProps) {
  if (loading) {
    return <Skeleton variant="chart" label={`${label}加载中`} className={className} />;
  }

  if (data.length === 0) {
    return <EmptyState variant="compact" title={emptyLabel} className={className} />;
  }

  const max = Math.max(1, ...data.map((datum) => Math.max(0, datum.value)));
  const plotHeight = height ?? (variant === "sparkline" ? 32 : 128);

  return (
    <figure
      aria-label={label}
      data-variant={variant}
      className={cn("flex w-full flex-col gap-2", className)}
    >
      <div aria-hidden="true">
        {variant === "bar" ? (
          <>
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="w-full"
              style={{ height: plotHeight }}
              aria-hidden="true"
            >
              <title>{label}</title>
              <GridLines />
              {data.map((datum, index) => {
                const slot = 100 / data.length;
                const barWidth = slot * 0.55;
                const barHeight = (Math.max(0, datum.value) / max) * 96;
                const x = index * slot + (slot - barWidth) / 2;

                return (
                  <rect
                    key={datum.label}
                    x={x}
                    y={100 - barHeight}
                    width={barWidth}
                    height={barHeight}
                    rx={0.8}
                    strokeWidth={0.6}
                    vectorEffect="non-scaling-stroke"
                    className={BAR_FILL[datum.tone ?? "default"]}
                  />
                );
              })}
            </svg>

            <div className="mt-1 flex gap-1">
              {data.map((datum) => (
                <span
                  key={datum.label}
                  className="text-neutral-text-secondary min-w-0 flex-1 truncate text-center font-mono text-[10px]"
                >
                  {datum.label}
                </span>
              ))}
            </div>
          </>
        ) : null}

        {variant === "line" ? (
          <>
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="w-full"
              style={{ height: plotHeight }}
              aria-hidden="true"
            >
              <title>{label}</title>
              <GridLines />
              <polyline
                points={linePoints(data, max)}
                fill="none"
                strokeWidth={1.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                className={LINE_STROKE[tone]}
              />
            </svg>

            <div className="mt-1 flex gap-1">
              {data.map((datum) => (
                <span
                  key={datum.label}
                  className="text-neutral-text-secondary min-w-0 flex-1 truncate text-center font-mono text-[10px]"
                >
                  {datum.label}
                </span>
              ))}
            </div>
          </>
        ) : null}

        {variant === "sparkline" ? (
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="w-full"
            style={{ height: plotHeight }}
            aria-hidden="true"
          >
            <title>{label}</title>
            <polyline
              points={linePoints(data, max)}
              fill="none"
              strokeWidth={1.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              className={LINE_STROKE[tone]}
            />
          </svg>
        ) : null}

        {variant === "horizontal" ? (
          <div className="flex flex-col gap-2">
            {data.map((datum) => {
              const width = Math.min(100, (Math.max(0, datum.value) / max) * 100);

              return (
                <div key={datum.label} className="flex items-center gap-sm">
                  <span className="text-neutral-text-secondary w-24 shrink-0 truncate font-mono text-xs">
                    {datum.label}
                  </span>

                  <span className="bg-neutral-bg-elevated relative h-2 min-w-0 flex-1 overflow-hidden rounded-full">
                    <svg
                      viewBox="0 0 100 8"
                      preserveAspectRatio="none"
                      className="absolute inset-0 h-full w-full"
                      aria-hidden="true"
                    >
                      <title>{label}</title>
                      <rect
                        x={0}
                        y={0}
                        width={width}
                        height={8}
                        rx={4}
                        className={HORIZONTAL_FILL[datum.tone ?? "default"]}
                      />
                    </svg>
                  </span>

                  <span className="text-neutral-text-primary w-16 shrink-0 text-right font-mono text-xs tabular-nums">
                    {valueFormatter(datum.value)}
                  </span>
                </div>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* The text alternative. Not aria-hidden: this is what a screen reader
          reads instead of the pixels. */}
      <ul className="sr-only">
        {data.map((datum) => (
          <li key={datum.label}>
            {datum.label}: {valueFormatter(datum.value)}
          </li>
        ))}
      </ul>
    </figure>
  );
}
