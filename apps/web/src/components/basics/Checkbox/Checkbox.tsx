// Basics layer — see Button.tsx for the layer contract.
//
// The interaction primitive is Radix Checkbox rather than a native input: the
// checked/indeterminate state machine, keyboard activation and the a11y tree
// are exactly the parts a hand-rolled styled span gets wrong. Styling stays
// local and token-based.

import { Checkbox as CheckboxPrimitive } from "radix-ui";
import { useId } from "react";
import { FiCheck } from "react-icons/fi";
import { cn } from "../../../lib/cn.ts";

export interface CheckboxProps {
  label: string;
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  /** Hidden visually but kept for screen readers. */
  labelHidden?: boolean;
  /** Extra explanation announced with the checkbox. */
  description?: string;
  id?: string;
  name?: string;
  className?: string;
}

export function Checkbox({
  label,
  checked,
  defaultChecked,
  onCheckedChange,
  disabled = false,
  labelHidden = false,
  description,
  id,
  name,
  className,
}: CheckboxProps) {
  const generatedId = useId();
  const boxId = id ?? generatedId;
  const descriptionId = description ? `${boxId}-description` : undefined;

  return (
    <span className={cn("inline-flex items-start gap-2", className)}>
      <CheckboxPrimitive.Root
        id={boxId}
        name={name}
        checked={checked}
        defaultChecked={defaultChecked}
        onCheckedChange={(next) => onCheckedChange?.(next === true)}
        disabled={disabled}
        aria-describedby={descriptionId}
        className={cn(
          "mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-sm border",
          "border-neutral-border bg-neutral-bg-container text-neutral-bg-layout transition-colors",
          "data-[state=checked]:border-primary-6 data-[state=checked]:bg-primary-6",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-6",
          "disabled:cursor-not-allowed disabled:opacity-50",
        )}
      >
        <CheckboxPrimitive.Indicator className="inline-flex items-center justify-center">
          <FiCheck aria-hidden className="size-3" strokeWidth={3} />
        </CheckboxPrimitive.Indicator>
      </CheckboxPrimitive.Root>

      <span className="flex min-w-0 flex-col gap-0.5">
        <label
          htmlFor={boxId}
          className={cn(
            "text-neutral-text-secondary cursor-pointer font-sans text-sm",
            labelHidden && "sr-only",
            disabled && "cursor-not-allowed text-neutral-text-disabled",
          )}
        >
          {label}
        </label>
        {description ? (
          <span id={descriptionId} className="text-neutral-text-secondary font-sans text-xs">
            {description}
          </span>
        ) : null}
      </span>
    </span>
  );
}
