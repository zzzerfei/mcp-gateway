// Composites layer — see EmptyState.tsx for the layer contract.
//
// The one search shape in the product (DESIGN.md composites/SearchInput):
// TextInput's search variant already brings the icon and native type=search,
// so this only adds the clear affordance and keeps it out of the text's way.

import { useRef } from "react";
import { FiX } from "react-icons/fi";
import { IconButton } from "../../basics/IconButton/IconButton.tsx";
import { TextInput } from "../../basics/TextInput/TextInput.tsx";
import { cn } from "../../../lib/cn.ts";

export interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  /**
   * Called instead of onChange when the clear button is pressed. Omitting it
   * clears through onChange, which is what a controlled form expects.
   */
  onClear?: () => void;
  label?: string;
  labelHidden?: boolean;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

export function SearchInput({
  value,
  onChange,
  onClear,
  label = "搜索",
  labelHidden = false,
  placeholder = "搜索…",
  disabled = false,
  className,
}: SearchInputProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);

  const handleClear = () => {
    if (onClear) onClear();
    else onChange("");
    // The button disappears with the value; without this the keyboard focus
    // would fall back to <body> and the user loses their place.
    wrapperRef.current?.querySelector("input")?.focus();
  };

  return (
    <div ref={wrapperRef} className={cn("relative w-full", className)}>
      <TextInput
        variant="search"
        label={label}
        labelHidden={labelHidden}
        placeholder={placeholder}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        // Reserve room for the overlay button; the input's own padding-right is
        // tuned for plain text and the clear control would sit on top of it.
        className="[&_input]:pr-9"
      />

      {value && !disabled ? (
        <span className="absolute right-1 bottom-1">
          <IconButton label="清除搜索" icon={<FiX aria-hidden />} size="sm" onClick={handleClear} />
        </span>
      ) : null}
    </div>
  );
}
