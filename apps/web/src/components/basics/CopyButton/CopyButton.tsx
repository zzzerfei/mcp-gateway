// Basics layer — see Button.tsx for the layer contract.
//
// Clipboard writing is injectable only for tests: the default is the real
// navigator.clipboard. That keeps the production path honest while letting a
// story prove the 2s "copied" state without granting browser permissions.

import { useEffect, useState } from "react";
import { FiCheck, FiCopy } from "react-icons/fi";
import { cn } from "../../../lib/cn.ts";

export type CopyButtonVariant = "icon" | "text";

async function writeToClipboard(text: string): Promise<void> {
  if (!navigator.clipboard) throw new Error("Clipboard API unavailable");
  await navigator.clipboard.writeText(text);
}

export interface CopyButtonProps {
  text: string;
  variant?: CopyButtonVariant;
  label?: string;
  copiedLabel?: string;
  /** How long the copied state stays visible. */
  resetDelayMs?: number;
  /** Test seam; defaults to navigator.clipboard.writeText. */
  copy?: (text: string) => Promise<void> | void;
  onCopied?: () => void;
  disabled?: boolean;
  className?: string;
}

export function CopyButton({
  text,
  variant = "icon",
  label = "复制",
  copiedLabel = "已复制",
  resetDelayMs = 2000,
  copy = writeToClipboard,
  onCopied,
  disabled = false,
  className,
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), resetDelayMs);
    return () => clearTimeout(timer);
  }, [copied, resetDelayMs]);

  const handleCopy = async () => {
    try {
      await copy(text);
      setCopied(true);
      onCopied?.();
    } catch {
      // A denied clipboard permission is not worth an unhandled rejection or a
      // modal; the button simply stays in its idle state.
    }
  };

  return (
    <button
      type="button"
      aria-label={copied ? copiedLabel : label}
      title={copied ? copiedLabel : label}
      disabled={disabled}
      onClick={handleCopy}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-sm font-sans transition-colors",
        "text-neutral-text-secondary hover:bg-neutral-bg-elevated hover:text-neutral-text-primary",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-6",
        "disabled:cursor-not-allowed disabled:opacity-50",
        variant === "icon" ? "size-7" : "h-7 px-2 text-xs",
        className,
      )}
    >
      {copied ? (
        <FiCheck aria-hidden className="text-status-success-6 size-3.5" />
      ) : (
        <FiCopy aria-hidden className="size-3.5" />
      )}
      {variant === "text" ? <span>{copied ? copiedLabel : label}</span> : null}
      {/* The accessible name changes, but a screen reader may not announce a
          name change on the focused control. The live region makes it explicit. */}
      <span aria-live="polite" className="sr-only">
        {copied ? copiedLabel : ""}
      </span>
    </button>
  );
}
