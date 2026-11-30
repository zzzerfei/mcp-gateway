// Basics layer — see Button.tsx for the layer contract.

import type { InputHTMLAttributes } from "react";
import { useId } from "react";

export interface TextInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "id"> {
  label: string;
  /** Validation message. Presence switches the field into its error state. */
  error?: string | null;
  /** Hides the label visually but keeps it for screen readers. */
  labelHidden?: boolean;
}

export function TextInput({ label, error, labelHidden = false, ...rest }: TextInputProps) {
  // useId keeps label/input/error wired together even with many instances on
  // one page — the reason this is a component and not a bare <input>.
  const id = useId();
  const errorId = `${id}-error`;

  return (
    <div className="flex w-full flex-col gap-1.5">
      <label
        htmlFor={id}
        className={labelHidden ? "sr-only" : "text-neutral-text-secondary text-sm font-medium"}
      >
        {label}
      </label>

      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={[
          "h-10 w-full rounded-sm border px-3 text-sm outline-none transition-colors",
          // Mono, because what gets typed here is data (a title, a date), and
          // the design system reserves the UI font for prose.
          "bg-neutral-bg-container text-neutral-text-primary font-mono",
          "placeholder:text-neutral-text-disabled focus:ring-2",
          error
            ? "border-status-error-6 focus:ring-status-error-6/40"
            : "border-neutral-border focus:border-primary-6 focus:ring-primary-6/30",
        ].join(" ")}
        {...rest}
      />

      {error ? (
        // role=alert so the message is announced when it appears after submit.
        <p id={errorId} role="alert" className="text-status-error-6 text-sm">
          {error}
        </p>
      ) : null}
    </div>
  );
}
