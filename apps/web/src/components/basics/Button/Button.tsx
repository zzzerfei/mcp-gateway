// Basics layer.
//
// Layer contract (enforced by review, documented in frontend-architecture.md):
//   - No knowledge of the domain. This file must never mention a gateway concept.
//   - No data fetching, no TanStack Query, no imports from ../../api.
//   - Every input arrives as a prop; every output leaves as a callback.
// A Basics component is reusable in a different product without edits.

import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import { cn } from "../../../lib/cn.ts";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "quiet-danger";
export type ButtonSize = "sm" | "md";

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Renders a spinner and blocks activation without changing layout width. */
  loading?: boolean;
  /** Decorative leading icon; pass a react-icons component instance. */
  icon?: ReactNode;
  className?: string;
  /** React 19 passes refs as props; Radix's asChild triggers need this. */
  ref?: Ref<HTMLButtonElement>;
}

// No `dark:` variants anywhere: every colour here is a token, and the tokens
// already carry both themes (see the :root / :root.dark blocks in styles.css).
// The filled variants read `bg-layout` for their label so the pair stays legible
// in both themes: dark mode's primary is white, and near-black text sits on it.
const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-primary-6 text-neutral-bg-layout hover:bg-primary-5 active:bg-primary-7 focus-visible:outline-primary-6",
  secondary:
    "border border-neutral-border bg-neutral-bg-container text-neutral-text-primary hover:bg-neutral-bg-elevated active:bg-neutral-bg-elevated focus-visible:outline-primary-6",
  ghost:
    "bg-transparent text-neutral-text-secondary hover:bg-neutral-bg-elevated hover:text-neutral-text-primary active:bg-neutral-bg-elevated focus-visible:outline-primary-6",
  danger:
    "bg-status-error-6 text-neutral-bg-layout hover:bg-status-error-7 active:bg-status-error-7 focus-visible:outline-status-error-6",
  "quiet-danger":
    "bg-transparent text-status-error-6 hover:bg-status-error-1 active:bg-status-error-1 focus-visible:outline-status-error-6",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "h-8 gap-1.5 px-3 text-xs",
  md: "h-10 gap-2 px-4 text-sm",
};

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  icon,
  children,
  disabled,
  type = "button",
  className,
  ref,
  ...rest
}: ButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      // Screen readers need the pending state announced; the spinner is visual only.
      aria-busy={loading || undefined}
      className={cn(
        "inline-flex items-center justify-center rounded-sm font-sans font-medium transition-colors",
        "focus-visible:outline-2 focus-visible:outline-offset-2",
        "disabled:cursor-not-allowed disabled:opacity-50",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...rest}
    >
      {loading ? (
        <span
          aria-hidden="true"
          className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      ) : icon ? (
        // The icon is decorative: the button's label is the text beside it.
        <span aria-hidden="true" className="shrink-0">
          {icon}
        </span>
      ) : null}
      {children}
    </button>
  );
}
