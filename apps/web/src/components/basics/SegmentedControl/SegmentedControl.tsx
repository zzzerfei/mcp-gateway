// Basics layer — see Button.tsx for the layer contract.
//
// A single-select ToggleGroup: Radix owns roving focus and arrow-key
// navigation, so the control behaves like one widget rather than N unrelated
// buttons. Selection is exposed via aria-pressed, not colour alone.

import { ToggleGroup as ToggleGroupPrimitive } from "radix-ui";
import { cn } from "../../../lib/cn.ts";

export type SegmentedControlVariant = "default" | "compact";

export interface SegmentedControlOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SegmentedControlProps {
  /** Accessible name for the group. */
  label: string;
  options: SegmentedControlOption[];
  value: string;
  onValueChange: (value: string) => void;
  variant?: SegmentedControlVariant;
  disabled?: boolean;
  className?: string;
}

export function SegmentedControl({
  label,
  options,
  value,
  onValueChange,
  variant = "default",
  disabled = false,
  className,
}: SegmentedControlProps) {
  const compact = variant === "compact";

  return (
    <ToggleGroupPrimitive.Root
      type="single"
      value={value}
      // Radix calls onValueChange("") when the active item is pressed again.
      // A segmented control must always have a selection, so ignore that.
      onValueChange={(next) => {
        if (next) onValueChange(next);
      }}
      disabled={disabled}
      aria-label={label}
      className={cn(
        "inline-flex items-center gap-0.5 rounded-sm border border-neutral-border bg-neutral-bg-container p-0.5",
        disabled && "opacity-50",
        className,
      )}
    >
      {options.map((option) => (
        <ToggleGroupPrimitive.Item
          key={option.value}
          value={option.value}
          disabled={option.disabled}
          className={cn(
            "inline-flex items-center justify-center rounded-sm font-sans font-medium transition-colors",
            "text-neutral-text-secondary hover:bg-neutral-bg-elevated hover:text-neutral-text-primary",
            "data-[state=on]:bg-primary-1 data-[state=on]:text-primary-6",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-6",
            "disabled:cursor-not-allowed disabled:opacity-50",
            compact ? "h-7 px-2 text-xs" : "h-8 px-3 text-sm",
          )}
        >
          {option.label}
        </ToggleGroupPrimitive.Item>
      ))}
    </ToggleGroupPrimitive.Root>
  );
}
