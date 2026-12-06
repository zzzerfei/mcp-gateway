// Basics layer — see Button.tsx for the layer contract.
//
// Select is one of the components where hand-rolling is a guaranteed a11y bug:
// aria-expanded, roving focus, type-ahead, Esc-to-close and viewport-aware
// positioning are all part of the primitive. Radix supplies the behaviour;
// this file supplies only token-based styling and the two DESIGN.md variants.

import { Select as SelectPrimitive } from "radix-ui";
import { useId } from "react";
import { FiCheck, FiChevronDown } from "react-icons/fi";
import { cn } from "../../../lib/cn.ts";

export type SelectVariant = "filter" | "form";
export type SelectSize = "sm" | "md";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps {
  /**
   * Optional because FormField renders the visible label and passes
   * aria-labelledby instead. Standalone usage must supply this (or
   * aria-labelledby) or the control has no accessible name.
   */
  label?: string;
  labelHidden?: boolean;
  options: SelectOption[];
  value?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  variant?: SelectVariant;
  size?: SelectSize;
  disabled?: boolean;
  name?: string;
  id?: string;
  className?: string;
  /** Optional message describing the control, e.g. a filter hint. */
  description?: string;
  /**
   * Standalone-name fallback. A `<label for>` on a Radix trigger with
   * role="combobox" does not reliably produce an accessible name (axe flags
   * it), so filter controls pass aria-label explicitly.
   */
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
}

const SIZES: Record<SelectSize, string> = {
  sm: "h-8 text-xs",
  md: "h-10 text-sm",
};

const TRIGGER_VARIANTS: Record<SelectVariant, string> = {
  // A filter is secondary chrome and recedes until it has a value; a form
  // select is the input itself and uses primary text.
  filter: "bg-neutral-bg-container text-neutral-text-secondary hover:bg-neutral-bg-elevated",
  form: "bg-neutral-bg-container text-neutral-text-primary hover:bg-neutral-bg-elevated",
};

export function Select({
  label,
  labelHidden = false,
  options,
  value,
  onValueChange,
  placeholder = "请选择",
  variant = "form",
  size = "md",
  disabled = false,
  name,
  id,
  className,
  description,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  "aria-describedby": ariaDescribedBy,
}: SelectProps) {
  const generatedId = useId();
  const triggerId = id ?? generatedId;
  const descriptionId = description ? `${triggerId}-description` : undefined;
  const describedBy = [ariaDescribedBy, descriptionId].filter(Boolean).join(" ");

  return (
    <div className={cn("flex w-full flex-col gap-1.5", className)}>
      {label ? (
        <label
          htmlFor={triggerId}
          className={
            labelHidden ? "sr-only" : "text-neutral-text-secondary font-sans text-sm font-medium"
          }
        >
          {label}
        </label>
      ) : null}

      <SelectPrimitive.Root
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        name={name}
      >
        <SelectPrimitive.Trigger
          id={triggerId}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          aria-describedby={describedBy || undefined}
          className={cn(
            "inline-flex w-full items-center justify-between gap-2 rounded-sm border px-3 text-left transition-colors",
            "border-neutral-border focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary-6",
            "disabled:cursor-not-allowed disabled:bg-neutral-bg-elevated disabled:text-neutral-text-disabled",
            "data-[placeholder]:text-neutral-text-secondary",
            TRIGGER_VARIANTS[variant],
            SIZES[size],
          )}
        >
          <SelectPrimitive.Value placeholder={placeholder} />
          <SelectPrimitive.Icon>
            <FiChevronDown aria-hidden className="text-neutral-text-tertiary size-4" />
          </SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>

        <SelectPrimitive.Portal>
          <SelectPrimitive.Content
            position="popper"
            sideOffset={4}
            className={cn(
              "z-50 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-sm border",
              "border-neutral-border bg-neutral-bg-elevated shadow-lg",
              "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95",
            )}
          >
            <SelectPrimitive.Viewport className="max-h-72 overflow-y-auto p-1">
              {options.map((option) => (
                <SelectPrimitive.Item
                  key={option.value}
                  value={option.value}
                  disabled={option.disabled}
                  className={cn(
                    "relative flex cursor-pointer items-center rounded-sm py-1.5 pr-8 pl-2 text-sm outline-none select-none",
                    "text-neutral-text-primary",
                    "data-[highlighted]:bg-primary-1 data-[highlighted]:text-primary-6",
                    "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
                  )}
                >
                  <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                  <SelectPrimitive.ItemIndicator className="absolute right-2 inline-flex items-center">
                    <FiCheck aria-hidden className="size-4 text-primary-6" />
                  </SelectPrimitive.ItemIndicator>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.Viewport>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>

      {description ? (
        <p id={descriptionId} className="text-neutral-text-secondary font-sans text-xs">
          {description}
        </p>
      ) : null}
    </div>
  );
}
