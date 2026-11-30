// Composites layer — see EmptyState.tsx for the layer contract.
//
// Deliberately generic: it knows about "a text field, an optional date and a
// submit button", not about todos. The domain-specific validation rule is
// injected via the `validate` prop, which is how this stays reusable while the
// caller (a Business component) supplies the domain rule from @app/shared.

import { useState } from "react";
import { FiPlus } from "react-icons/fi";
import { Button } from "../../basics/Button/Button.tsx";
import { TextInput } from "../../basics/TextInput/TextInput.tsx";

export interface InlineCreateFormProps {
  label: string;
  placeholder?: string;
  submitLabel?: string;
  /** Adds an optional date field. Its label doubles as its accessible name. */
  dateLabel?: string;
  /** Disables input and shows a spinner while a submit is in flight. */
  pending?: boolean;
  /** Returns an error message, or null when the value is acceptable. */
  validate?: (value: string) => string | null;
  /**
   * Called only with a value that passed `validate`. `date` is the raw
   * yyyy-mm-dd string from the date field, or null when it was left empty —
   * parsing it into an epoch is the caller's domain decision, not this
   * component's.
   */
  onSubmit: (value: string, date: string | null) => void;
}

export function InlineCreateForm({
  label,
  placeholder,
  submitLabel = "添加",
  dateLabel,
  pending = false,
  validate,
  onSubmit,
}: InlineCreateFormProps) {
  const [value, setValue] = useState("");
  const [date, setDate] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();

    const invalid = validate?.(value) ?? null;
    if (invalid) {
      setError(invalid);
      return;
    }

    onSubmit(value.trim(), date === "" ? null : date);
    // Clear only on success, so a rejected value stays editable.
    setValue("");
    setDate("");
    setError(null);
  };

  return (
    // A real <form> so Enter submits without a keydown handler.
    // Stacked on narrow screens, one row from sm up (DESIGN.md §4): three
    // controls side by side leave the title field unusably narrow on a phone.
    <form
      onSubmit={handleSubmit}
      className="flex flex-col items-stretch gap-sm sm:flex-row sm:items-start"
    >
      <div className="flex-1">
        <TextInput
          label={label}
          labelHidden
          placeholder={placeholder}
          value={value}
          error={error}
          disabled={pending}
          onChange={(e) => {
            setValue(e.target.value);
            // Clear the error as soon as the user edits — keeping a stale error
            // under a corrected value is the classic form annoyance.
            if (error) setError(null);
          }}
        />
      </div>

      {dateLabel ? (
        <div className="sm:w-40">
          <TextInput
            type="date"
            label={dateLabel}
            labelHidden
            value={date}
            disabled={pending}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
      ) : null}

      <Button type="submit" loading={pending} icon={<FiPlus aria-hidden />}>
        {submitLabel}
      </Button>
    </form>
  );
}
