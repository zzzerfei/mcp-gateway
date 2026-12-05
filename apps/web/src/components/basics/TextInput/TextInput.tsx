// Basics layer — see Button.tsx for the layer contract.

import type { InputHTMLAttributes } from "react";
import { useId } from "react";
import { FiSearch } from "react-icons/fi";
import { cn } from "../../../lib/cn.ts";

export type TextInputVariant = "default" | "search";
export type TextInputSize = "sm" | "md";

export interface TextInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "size"> {
  /**
   * Optional because FormField renders the visible label and passes
   * aria-labelledby instead. Standalone usage must supply this (or an
   * aria-label/aria-labelledby) or the input has no accessible name.
   */
  label?: string;
  /** Validation message. Presence switches the field into its error state. */
  error?: string | null;
  /** Hides the label visually but keeps it for screen readers. */
  labelHidden?: boolean;
  variant?: TextInputVariant;
  size?: TextInputSize;
  className?: string;
}

const SIZES: Record<TextInputSize, string> = {
  sm: "h-8 text-xs",
  md: "h-10 text-sm",
};

export function TextInput({
  label,
  error,
  labelHidden = false,
  variant = "default",
  size = "md",
  className,
  id,
  type,
  "aria-describedby": describedBy,
  "aria-invalid": ariaInvalid,
  ...rest
}: TextInputProps) {
  // useId keeps label/input/error wired together even with many instances on
  // one page — the reason this is a component and not a bare <input>. Callers
  // that need to own the id (e.g. FormField's render prop) can pass one.
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  const descriptionIds = [describedBy, error ? errorId : null].filter(Boolean).join(" ");
  const isSearch = variant === "search";
  // FormField supplies aria-invalid without rendering its own message; the
  // control still needs the red border in that case.
  const invalid = Boolean(error) || ariaInvalid === true;

  return (
    <div className={cn("flex w-full flex-col gap-1.5", className)}>
      {label ? (
        <label
          htmlFor={inputId}
          className={
            labelHidden ? "sr-only" : "text-neutral-text-secondary font-sans text-sm font-medium"
          }
        >
          {label}
        </label>
      ) : null}

      <span className="relative block">
        {isSearch ? (
          <FiSearch
            aria-hidden
            className="text-neutral-text-tertiary pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
          />
        ) : null}

        <input
          id={inputId}
          type={type ?? (isSearch ? "search" : "text")}
          aria-invalid={invalid || undefined}
          aria-describedby={descriptionIds || undefined}
          className={cn(
            "w-full rounded-sm border pr-3 outline-none transition-colors",
            "bg-neutral-bg-container text-neutral-text-primary font-mono",
            "placeholder:text-neutral-text-tertiary",
            "focus-visible:outline-2 focus-visible:outline-offset-0",
            "disabled:cursor-not-allowed disabled:bg-neutral-bg-elevated disabled:text-neutral-text-disabled",
            SIZES[size],
            isSearch ? "pl-9" : "pl-3",
            invalid
              ? "border-status-error-6 focus-visible:outline-status-error-6"
              : "border-neutral-border focus-visible:border-primary-6 focus-visible:outline-primary-6",
          )}
          {...rest}
        />
      </span>

      {error ? (
        // role=alert so the message is announced when it appears after submit.
        <p id={errorId} role="alert" className="text-status-error-6 font-sans text-sm">
          {error}
        </p>
      ) : null}
    </div>
  );
}
