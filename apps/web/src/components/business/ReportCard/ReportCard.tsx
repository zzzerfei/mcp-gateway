// Business layer.
//
// Layer contract (see frontend-architecture.md):
//   - May know report concepts (call trend, failure rate, sensitive touches, P95).
//   - Must NOT fetch. Aggregated series arrive as props; the page owns the range.
//
// Wireframe S2⑤: four chart shapes share one card frame. Trend and sensitive
// touches are bar counts, failure is a line in percent, and upstream P95 is a
// horizontal ranking — the shape is the variant, so a page never re-implements
// the chart wiring. The card keeps ChartCard's empty/loading states, which is
// what stops a slow report from collapsing into a blank panel (DESIGN.md §4).
//
// Units belong to the variant's default formatter; callers can override when a
// report changes its unit (e.g. seconds instead of milliseconds).

import type { ReactNode } from "react";
import {
  Chart,
  type ChartDatum,
  type ChartTone,
  type ChartVariant,
} from "../../composites/Chart/Chart.tsx";
import { ChartCard } from "../../composites/ChartCard/ChartCard.tsx";

export type ReportCardVariant = "trend" | "failure" | "sensitive" | "p95";

export interface ReportCardProps {
  variant: ReportCardVariant;
  data: ChartDatum[];
  /** Defaults to the variant's wireframe title. */
  title?: string;
  description?: string;
  legend?: ReactNode;
  footnote?: ReactNode;
  actions?: ReactNode;
  loading?: boolean;
  emptyLabel?: string;
  valueFormatter?: (value: number) => string;
  /** Plot height for bar/line variants. */
  height?: number;
  className?: string;
}

interface VariantConfig {
  title: string;
  chart: ChartVariant;
  tone: ChartTone;
  format: (value: number) => string;
}

const PRESET: Record<ReportCardVariant, VariantConfig> = {
  trend: {
    title: "调用量趋势 · 7d",
    chart: "bar",
    tone: "default",
    format: (value) => value.toLocaleString("en-US"),
  },
  failure: {
    title: "失败率趋势 · 7d",
    chart: "line",
    tone: "danger",
    format: (value) => `${value.toLocaleString("en-US")}%`,
  },
  sensitive: {
    title: "敏感触达 · 7d",
    chart: "bar",
    tone: "default",
    format: (value) => value.toLocaleString("en-US"),
  },
  p95: {
    title: "上游 P95 耗时 · 7d",
    chart: "horizontal",
    tone: "default",
    format: (value) => `${value.toLocaleString("en-US")}ms`,
  },
};

export function ReportCard({
  variant,
  data,
  title,
  description,
  legend,
  footnote,
  actions,
  loading = false,
  emptyLabel = "暂无数据",
  valueFormatter,
  height,
  className,
}: ReportCardProps) {
  const preset = PRESET[variant];
  const resolvedTitle = title ?? preset.title;

  return (
    <ChartCard
      title={resolvedTitle}
      description={description}
      legend={legend}
      footnote={footnote}
      actions={actions}
      loading={loading}
      empty={data.length === 0}
      emptyLabel={emptyLabel}
      className={className}
    >
      <Chart
        variant={preset.chart}
        tone={preset.tone}
        data={data}
        label={resolvedTitle}
        valueFormatter={valueFormatter ?? preset.format}
        height={height}
      />
    </ChartCard>
  );
}
