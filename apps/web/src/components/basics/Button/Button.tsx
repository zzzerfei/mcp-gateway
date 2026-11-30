// Basics layer.
//
// Layer contract (enforced by review, documented in frontend-architecture.md):
//   - No knowledge of the domain. This file must never mention "todo".
//   - No data fetching, no TanStack Query, no imports from ../../api.
//   - Every input arrives as a prop; every output leaves as a callback.
// A Basics component is reusable in a different product without edits.

import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "subtle" | "danger";
type Size = "sm" | "md";

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className"> {
  variant?: Variant;
  size?: Size;
  /** Renders a spinner and blocks activation without changing layout width. */
  loading?: boolean;
  /** Decorative leading icon; pass a react-icons component instance. */
  icon?: ReactNode;
  children?: ReactNode;
}

// No `dark:` variants anywhere: every colour here is a token, and the tokens
// already carry both themes (see the :root / :root.dark blocks in styles.css).
// Text on a filled button reads bg-layout rather than white so it stays legible
// against the dark theme's brighter accents.
const VARIANTS: Record<Variant, string> = {
  primary:
    "bg-primary-6 text-neutral-bg-layout hover:bg-primary-5 active:bg-primary-7 focus-visible:outline-primary-6 disabled:bg-primary-6/50",
  subtle:
    "bg-neutral-bg-elevated text-neutral-text-secondary hover:text-neutral-text-primary focus-visible:outline-neutral-text-tertiary disabled:text-neutral-text-disabled",
  danger:
    "bg-status-error-6 text-neutral-bg-layout hover:bg-status-error-7 focus-visible:outline-status-error-6 disabled:bg-status-error-6/50",
};

const SIZES: Record<Size, string> = {
  sm: "h-8 px-3 text-sm gap-1.5",
  md: "h-10 px-4 text-sm gap-2",
};

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  icon,
  children,
  disabled,
  type = "button",
  ...rest
}: ButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      // Screen readers need the pending state announced; the spinner is visual only.
      aria-busy={loading || undefined}
      className={[
        "inline-flex items-center justify-center rounded-sm font-medium transition-colors",
        "focus-visible:outline-2 focus-visible:outline-offset-2",
        "disabled:cursor-not-allowed",
        VARIANTS[variant],
        SIZES[size],
      ].join(" ")}
      {...rest}
    >
      {loading ? (
        <span
          aria-hidden="true"
          className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      ) : (
        icon
      )}
      {children}
    </button>
  );
}
