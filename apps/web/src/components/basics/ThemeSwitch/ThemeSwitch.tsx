// Basics layer — see Button.tsx for the layer contract.
//
// Deliberately controlled (value + onChange) rather than reading `useTheme`
// itself: that keeps it renderable from plain props in Storybook at all three
// states, and keeps the persistence/matchMedia side effects in one place at the
// app shell. theme.ts next door holds that state machine.

import { FiMonitor, FiMoon, FiSun } from "react-icons/fi";
import type { ThemeChoice } from "./theme.ts";

export interface ThemeSwitchProps {
  value: ThemeChoice;
  onChange: (next: ThemeChoice) => void;
}

const OPTIONS: { value: ThemeChoice; label: string; icon: React.ReactNode }[] = [
  { value: "light", label: "亮色", icon: <FiSun aria-hidden /> },
  { value: "dark", label: "暗色", icon: <FiMoon aria-hidden /> },
  { value: "system", label: "跟随系统", icon: <FiMonitor aria-hidden /> },
];

export function ThemeSwitch({ value, onChange }: ThemeSwitchProps) {
  return (
    // A real radio group, not buttons wearing role="radio": native inputs bring
    // arrow-key navigation, roving focus and the checked state for free, and
    // those are exactly the parts a hand-rolled version gets wrong.
    <fieldset className="border-neutral-border bg-neutral-bg-container inline-flex items-center gap-0.5 rounded-sm border p-0.5">
      {/* The group needs a name for assistive tech; it is not shown because the
          three icons plus their tooltips already read as a theme control. */}
      <legend className="sr-only">主题</legend>

      {OPTIONS.map((option) => {
        const selected = option.value === value;

        return (
          <label
            key={option.value}
            title={option.label}
            className={[
              "inline-flex size-7 cursor-pointer items-center justify-center rounded-sm transition-colors",
              // The ring follows the input's focus, since the input itself is
              // visually hidden — without this a keyboard user sees nothing.
              "has-[:focus-visible]:outline-primary-6 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2",
              selected
                ? "bg-primary-1 text-primary-6"
                : "text-neutral-text-tertiary hover:bg-neutral-bg-elevated hover:text-neutral-text-secondary",
            ].join(" ")}
          >
            <input
              type="radio"
              name="theme"
              className="sr-only"
              value={option.value}
              checked={selected}
              onChange={() => onChange(option.value)}
            />
            <span className="sr-only">{option.label}</span>
            {option.icon}
          </label>
        );
      })}
    </fieldset>
  );
}
