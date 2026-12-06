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
  | "readonly";
export type TagSize = "sm" | "md";

export interface TagProps extends Omit<HTMLAttributes<HTMLSpanElement>, "className"> {
  variant?: TagVariant;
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
};

const SIZES: Record<TagSize, string> = {
  sm: "h-5 px-1.5 text-xs",
  md: "h-6 px-2 text-xs",
};

export function Tag({ variant = "neutral", size = "md", children, className, ...rest }: TagProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-sm border font-sans font-medium whitespace-nowrap",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...rest}
    >
      {children}
    </span>
  );
}
