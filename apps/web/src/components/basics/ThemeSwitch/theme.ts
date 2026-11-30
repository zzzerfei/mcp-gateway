// Basics layer — the theme state machine, no JSX.
//
// Kept out of ThemeSwitch.tsx so the storage/matchMedia plumbing can be reused
// by the blocking inline script's counterpart in tests, and so the component
// file stays about rendering three buttons.
//
// Dark mode is a `.dark` class on <html>, not a media query: a media query
// reflects only the OS setting and cannot be overridden, so a three-way switch
// is impossible with it. See ADR 0002.

import { useCallback, useEffect, useState } from "react";

/** The user's choice. "system" means "keep following the OS", not a snapshot. */
export type ThemeChoice = "light" | "dark" | "system";

/** What is actually painted. "system" resolves into one of these two. */
export type ResolvedTheme = "light" | "dark";

/**
 * Shared with the blocking inline script in index.html. If you rename this,
 * rename it there too — they read and write the same slot, and a mismatch is
 * silent (the app just always starts in light).
 */
export const THEME_STORAGE_KEY = "app-theme";

export const DARK_QUERY = "(prefers-color-scheme: dark)";

export function isThemeChoice(value: unknown): value is ThemeChoice {
  return value === "light" || value === "dark" || value === "system";
}

/** Reads the stored choice, defaulting to "system" for a first-time visitor. */
export function readStoredTheme(): ThemeChoice {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    return isThemeChoice(raw) ? raw : "system";
  } catch {
    // Private browsing or a blocked storage partition — a theme preference is
    // not worth throwing over, so fall back to following the OS.
    return "system";
  }
}

export function systemPrefersDark(): boolean {
  return typeof matchMedia === "function" && matchMedia(DARK_QUERY).matches;
}

export function resolveTheme(choice: ThemeChoice, prefersDark: boolean): ResolvedTheme {
  if (choice === "system") return prefersDark ? "dark" : "light";
  return choice;
}

/** Writes the class the CSS variables key off. The single place that does. */
export function applyTheme(resolved: ResolvedTheme): void {
  document.documentElement.classList.toggle("dark", resolved === "dark");
}

/**
 * Owns the choice, its persistence, and the OS listener.
 *
 * The listener is attached unconditionally rather than only while the choice is
 * "system": React would otherwise resubscribe on every switch, and the handler
 * is a no-op for an explicit choice anyway.
 */
export function useTheme(): {
  choice: ThemeChoice;
  resolved: ResolvedTheme;
  setChoice: (next: ThemeChoice) => void;
} {
  const [choice, setChoiceState] = useState<ThemeChoice>(() => readStoredTheme());
  const [prefersDark, setPrefersDark] = useState<boolean>(() => systemPrefersDark());

  useEffect(() => {
    if (typeof matchMedia !== "function") return;

    const query = matchMedia(DARK_QUERY);
    const onChange = (event: MediaQueryListEvent) => setPrefersDark(event.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  const resolved = resolveTheme(choice, prefersDark);

  // Re-applied on every resolved change, which covers both a click and the OS
  // flipping underneath a "system" choice.
  useEffect(() => applyTheme(resolved), [resolved]);

  const setChoice = useCallback((next: ThemeChoice) => {
    setChoiceState(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Same reasoning as readStoredTheme: the choice still applies for this
      // session, it just will not survive a reload.
    }
  }, []);

  return { choice, resolved, setChoice };
}
