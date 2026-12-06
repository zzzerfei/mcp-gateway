// Basics layer — see Button.tsx for the layer contract.

import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import { cn } from "../../../lib/cn.ts";

export type IconButtonVariant = "neutral" | "danger";
export type IconButtonSize = "sm" | "md";

export interface IconButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children"> {
  /** Required: an icon-only control is invisible to screen readers without it. */
  label: string;
  icon: ReactNode;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  className?: string;
  /** React 19 passes refs as props; Radix's asChild triggers need this. */
  ref?: Ref<HTMLButtonElement>;
}

const VARIANTS: Record<IconButtonVariant, string> = {
  // Resting on a neutral tone and only turning red on hover keeps the
  // destructive colour out of the 10% accent budget until the pointer is on it.
  neutral:
    "text-neutral-text-secondary hover:bg-neutral-bg-elevated hover:text-neutral-text-primary focus-visible:outline-primary-6",
  danger:
    "text-neutral-text-secondary hover:bg-status-error-1 hover:text-status-error-6 focus-visible:outline-status-error-6",
};

const SIZES: Record<IconButtonSize, string> = {
  sm: "size-8 [&_svg]:size-4",
  md: "size-10 [&_svg]:size-5",
};

export function IconButton({
  label,
  icon,
  variant = "neutral",
  size = "md",
  className,
  ref,
  ...rest
}: IconButtonProps) {
  return (
    <button
      ref={ref}
      type="button"
      // aria-label carries the accessible name; title gives sighted users a tooltip.
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-sm transition-colors",
        "focus-visible:outline-2 focus-visible:outline-offset-2",
        "disabled:cursor-not-allowed disabled:opacity-50",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...rest}
    >
      <span aria-hidden="true" className="inline-flex">
        {icon}
      </span>
    </button>
  );
}
