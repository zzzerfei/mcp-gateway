// Basics layer — see Button.tsx for the layer contract.

import type { InputHTMLAttributes } from "react";
import { useId } from "react";

export interface CheckboxProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "id" | "type"> {
  label: string;
  labelHidden?: boolean;
}

export function Checkbox({ label, labelHidden = false, ...rest }: CheckboxProps) {
  const id = useId();

  return (
    <span className="inline-flex items-center gap-2">
      {/* A real <input type=checkbox> rather than a styled div: keyboard
          activation, focus ring and the a11y tree all come for free. */}
      <input
        id={id}
        type="checkbox"
        // accent-color styles the native check without replacing the control,
        // so the keyboard and a11y behaviour above stays intact.
        className="accent-primary-6 focus-visible:outline-primary-6 border-neutral-border size-4 cursor-pointer rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2"
        {...rest}
      />
      <label
        htmlFor={id}
        className={labelHidden ? "sr-only" : "text-neutral-text-secondary cursor-pointer text-sm"}
      >
        {label}
      </label>
    </span>
  );
}
