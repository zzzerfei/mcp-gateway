// Composites layer — see EmptyState.tsx for the layer contract.
//
// A definition list, not a grid of divs: <dl>/<dt>/<dd> is what gives a screen
// reader the label–value pairing. Values default to the mono stack because the
// product's definition lists are mostly IDs, timestamps and tool names; a prose
// value opts out with `mono: false`.
//
// `tone` exists for values whose meaning is a status (FORBIDDEN, 熔断); it is
// always paired with the value text itself, never the only signal.

import type { ReactNode } from "react";
import { cn } from "../../../lib/cn.ts";

export type KeyValueTone = "default" | "success" | "warning" | "danger" | "info";
export type KeyValueListVariant = "default" | "compact";

export interface KeyValueItem {
  /** Stable key when labels can repeat. */
  id?: string;
  label: string;
  value: ReactNode;
  tone?: KeyValueTone;
  /** Defaults to true; set false for prose values. */
  mono?: boolean;
  /** Optional badge rendered before the value, e.g. a "已变更" Tag. */
  badge?: ReactNode;
}

export interface KeyValueListProps {
  items: KeyValueItem[];
  variant?: KeyValueListVariant;
  /** Names the group when several lists share a screen. */
  label?: string;
  emptyText?: string;
  className?: string;
}

const TONES: Record<KeyValueTone, string> = {
  default: "text-neutral-text-primary",
  success: "text-status-success-6",
  warning: "text-status-warning-7",
  danger: "text-status-error-6",
  info: "text-status-info-6",
};

export function KeyValueList({
  items,
  variant = "default",
  label,
  emptyText = "暂无内容",
  className,
}: KeyValueListProps) {
  if (items.length === 0) {
    return (
      <p className={cn("text-neutral-text-secondary font-sans text-sm", className)}>{emptyText}</p>
    );
  }

  const compact = variant === "compact";

  const list = (
    <dl className={cn("flex flex-col", className)}>
      {items.map((item) => (
        <div
          key={item.id ?? item.label}
          className={cn(
            "border-neutral-divider grid gap-md border-b last:border-b-0",
            compact
              ? "grid-cols-[minmax(72px,110px)_1fr] py-1.5"
              : "grid-cols-[minmax(96px,140px)_1fr] py-2.5",
          )}
        >
          <dt
            className={cn("text-neutral-text-secondary font-sans", compact ? "text-xs" : "text-sm")}
          >
            {item.label}
          </dt>
          <dd
            data-tone={item.tone ?? "default"}
            className={cn(
              "min-w-0 break-words",
              item.mono === false ? "font-sans" : "font-mono",
              compact ? "text-xs" : "text-sm",
              TONES[item.tone ?? "default"],
            )}
          >
            {item.badge ? (
              <span className="mr-1.5 inline-flex align-middle">{item.badge}</span>
            ) : null}
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );

  // A named group rather than aria-label on <dl>, whose ARIA mapping is not a
  // naming-capable role in every browser.
  return label ? <section aria-label={label}>{list}</section> : list;
}
