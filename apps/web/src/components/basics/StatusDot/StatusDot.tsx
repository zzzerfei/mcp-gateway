// Basics layer — see Button.tsx for the layer contract.
//
// The dot is always paired with text. Colour alone is not an accessible state
// channel: a colour-blind user, a greyscale print, or a screenshot loses it.

import { cn } from "../../../lib/cn.ts";

export type StatusDotStatus = "healthy" | "degraded" | "breaker" | "offline" | "unknown";

const STATUS: Record<StatusDotStatus, { label: string; dot: string }> = {
  healthy: { label: "健康", dot: "bg-status-success-6" },
  degraded: { label: "降级", dot: "bg-status-warning-6" },
  breaker: { label: "熔断", dot: "bg-status-error-6" },
  offline: { label: "已下线", dot: "bg-neutral-text-tertiary" },
  // "Never probed" and "soft-offlined" share the grey dot on purpose: both are
  // non-states (no signal), and the word beside the dot says which one it is.
  // Inventing a second grey or a hollow dot would read as a severity level.
  unknown: { label: "未探测", dot: "bg-neutral-text-tertiary" },
};

export interface StatusDotProps {
  status: StatusDotStatus;
  /** Overrides the default label while keeping the same dot colour. */
  label?: string;
  className?: string;
}

export function StatusDot({ status, label, className }: StatusDotProps) {
  const config = STATUS[status];

  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", config.dot)} />
      <span className="text-neutral-text-secondary font-sans text-xs">{label ?? config.label}</span>
    </span>
  );
}
