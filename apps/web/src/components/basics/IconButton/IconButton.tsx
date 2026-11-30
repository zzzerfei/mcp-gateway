// Basics layer — see Button.tsx for the layer contract.

import type { ButtonHTMLAttributes, ReactNode } from "react";

export interface IconButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children"> {
  /** Required: an icon-only control is invisible to screen readers without it. */
  label: string;
  icon: ReactNode;
  tone?: "neutral" | "danger";
}

export function IconButton({ label, icon, tone = "neutral", ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      // aria-label carries the accessible name; title gives sighted users a tooltip.
      aria-label={label}
      title={label}
      className={[
        "inline-flex size-8 items-center justify-center rounded-sm transition-colors",
        "focus-visible:outline-2 focus-visible:outline-offset-2",
        "disabled:cursor-not-allowed disabled:opacity-40",
        // Resting on a neutral tone and only turning red on hover keeps the
        // destructive colour out of the list's 10% accent budget until the
        // pointer is actually on the control.
        tone === "danger"
          ? "text-neutral-text-tertiary hover:bg-status-error-1 hover:text-status-error-6 focus-visible:outline-status-error-6"
          : "text-neutral-text-tertiary hover:bg-neutral-bg-elevated hover:text-neutral-text-secondary focus-visible:outline-neutral-text-tertiary",
      ].join(" ")}
      {...rest}
    >
      {icon}
    </button>
  );
}
