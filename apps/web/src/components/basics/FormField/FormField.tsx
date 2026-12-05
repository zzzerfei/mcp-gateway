// Basics layer — see Button.tsx for the layer contract.
//
// FormField owns the label/hint/error relationship, not the input. A render
// prop hands the generated ids to the control so aria-labelledby and
// aria-describedby are wired instead of guessed from a string prop.

import { useId, type ReactNode } from "react";
import { cn } from "../../../lib/cn.ts";

export type FormFieldVariant = "right-label" | "top-label";

/** The props a control must spread onto itself for the field to be wired. */
export interface FormFieldControlProps {
  id: string;
  "aria-labelledby": string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
  disabled?: boolean;
}

export interface FormFieldProps {
  label: string;
  /**
   * A render prop receives the wiring; a plain node is also accepted for a
   * control that reads its id from elsewhere. Prefer the render prop.
   */
  children?: ReactNode | ((control: FormFieldControlProps) => ReactNode);
  hint?: string;
  error?: string | null;
  required?: boolean;
  disabled?: boolean;
  /** Desktop right-aligned label vs stacked. */
  variant?: FormFieldVariant;
  /** Use when the control owns its id; otherwise FormField generates one. */
  htmlFor?: string;
  className?: string;
}

export function FormField({
  label,
  children,
  hint,
  error,
  required = false,
  disabled = false,
  variant = "top-label",
  htmlFor,
  className,
}: FormFieldProps) {
  const generatedId = useId();
  const labelId = `${generatedId}-label`;
  const controlId = htmlFor ?? `${generatedId}-control`;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  const control =
    typeof children === "function"
      ? children({
          id: controlId,
          "aria-labelledby": labelId,
          "aria-describedby": describedBy,
          "aria-invalid": error ? true : undefined,
          disabled,
        })
      : children;

  return (
    <div
      className={cn(
        "w-full",
        variant === "right-label"
          ? "grid gap-1.5 sm:grid-cols-[180px_1fr] sm:items-start sm:gap-md"
          : "flex flex-col gap-1.5",
        className,
      )}
    >
      <label
        id={labelId}
        htmlFor={controlId}
        className={cn(
          "text-neutral-text-secondary font-sans text-sm font-medium",
          variant === "right-label" && "sm:pt-2.5 sm:text-right",
          disabled && "text-neutral-text-disabled",
        )}
      >
        {label}
        {required ? (
          <>
            <span aria-hidden="true" className="text-status-error-6 ml-0.5">
              *
            </span>
            <span className="sr-only">（必填）</span>
          </>
        ) : null}
      </label>

      <div className="flex min-w-0 flex-col gap-1.5">
        {control}

        {hint ? (
          <p id={hintId} className="text-neutral-text-secondary font-sans text-xs">
            {hint}
          </p>
        ) : null}

        {error ? (
          // role=alert announces a validation failure that appears after submit.
          <p id={errorId} role="alert" className="text-status-error-6 font-sans text-xs">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}
