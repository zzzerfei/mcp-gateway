// Basics layer — see Button.tsx for the layer contract.

import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../../../lib/cn.ts";

export type TagVariant =
  | "neutral"
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "outline"
  | "readonly"
  | "signal";

/** The five composite upstream states; also the first five StatusDot statuses. */
export type TagSignal = "healthy" | "degraded" | "breaker" | "offline" | "unknown";

export type TagSize = "sm" | "md";

export interface TagProps extends Omit<HTMLAttributes<HTMLSpanElement>, "className"> {
  variant?: TagVariant;
  /** Required (in practice) for `variant="signal"`; ignored by other variants. */
  signal?: TagSignal;
  size?: TagSize;
  children: ReactNode;
  className?: string;
}

// Warning deliberately uses the 7 slot: in light mode warning.6 on warning.1
// is ~3.8:1, below the 4.5:1 AC-UI-6 requires for 12px text. The 7 slot clears
// it in both themes, and using the darker slot is a colour decision only —
// the label text is what carries the meaning.
const VARIANTS: Record<TagVariant, string> = {
  neutral: "border-neutral-border bg-neutral-bg-elevated text-neutral-text-secondary",
  success: "border-status-success-6/40 bg-status-success-1 text-status-success-6",
  warning: "border-status-warning-6/40 bg-status-warning-1 text-status-warning-7",
  danger: "border-status-error-6/40 bg-status-error-1 text-status-error-6",
  info: "border-status-info-6/40 bg-status-info-1 text-status-info-6",
  outline: "border-neutral-border bg-transparent text-neutral-text-secondary",
  // Dashed, not coloured: "read-only" is a mode, not a severity. The word in
  // the tag carries the meaning; the dashed outline is the visual echo.
  readonly: "border-neutral-border border-dashed bg-transparent text-neutral-text-secondary",
  // Filled chip; the concrete colours come from SIGNALS below.
  signal: "border-transparent font-mono",
};

// V2 · Signal Grid: status 1-level background + 6-level text. Warning uses the
// 7 slot for the same measured reason as `warning` above — warning.6 on
// warning.1 is ~3.7:1 in light mode, below the 4.5:1 the design system requires.
// `offline` / `unknown` have no status scale; neutral elevated/secondary is the
// documented equivalent, and it clears 4.5:1 in both themes.
const SIGNALS: Record<TagSignal, string> = {
  healthy: "bg-status-success-1 text-status-success-6",
  degraded: "bg-status-warning-1 text-status-warning-7",
  breaker: "bg-status-error-1 text-status-error-6",
  offline: "bg-neutral-bg-elevated text-neutral-text-secondary",
  unknown: "bg-neutral-bg-elevated text-neutral-text-secondary",
};

const SIZES: Record<TagSize, string> = {
  sm: "h-5 px-1.5 text-xs",
  md: "h-6 px-2 text-xs",
};

// Design-refs/design-v2-signal-grid.md: "状态 chip 9.5px mono". Smaller than
// the caption size on purpose — the chip sits inside a 50px table row next to
// 12px/secondary text, and at 12px it would compete with the name.
const SIGNAL_SIZES: Record<TagSize, string> = {
  sm: "h-5 px-1.5 text-[9.5px] leading-none",
  md: "h-6 px-2 text-[9.5px] leading-none",
};

const DOT_SIZES: Record<TagSize, string> = {
  sm: "size-1",
  md: "size-1.5",
};

export function Tag({
  variant = "neutral",
  signal = "unknown",
  size = "md",
  children,
  className,
  ...rest
}: TagProps) {
  const isSignal = variant === "signal";

  return (
    <span
      data-status={isSignal ? signal : undefined}
      className={cn(
        "inline-flex items-center gap-1 rounded-sm border font-sans font-medium whitespace-nowrap",
        VARIANTS[variant],
        isSignal ? SIGNAL_SIZES[size] : SIZES[size],
        isSignal && SIGNALS[signal],
        className,
      )}
      {...rest}
    >
      {isSignal ? (
        // Colour plus text, never colour alone: the dot repeats the chip tint
        // and the label carries the actual state.
        <span
          aria-hidden="true"
          className={cn("shrink-0 rounded-full bg-current", DOT_SIZES[size])}
        />
      ) : null}
      {children}
    </span>
  );
}
