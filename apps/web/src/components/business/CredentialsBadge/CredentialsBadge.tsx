// Business layer.
//
// Layer contract (see frontend-architecture.md):
//   - Knows what a credential is; must NOT fetch. `configured` is the only fact
//     the list read model exposes (hasHeaders) — the value itself never reaches
//     the browser, so this badge can never leak it.
//
// DESIGN.md §7: `signal` + configured is a filled info chip (info.1 background,
// info.6 text) with a lock; unconfigured stays a neutral outline. The lock is
// decorative — the word "已配置/未配置" is the accessible channel.

import { FiLock } from "react-icons/fi";
import { cn } from "../../../lib/cn.ts";

export type CredentialsBadgeVariant = "outline" | "signal";

export interface CredentialsBadgeProps {
  configured: boolean;
  variant?: CredentialsBadgeVariant;
  className?: string;
}

export function CredentialsBadge({
  configured,
  variant = "signal",
  className,
}: CredentialsBadgeProps) {
  const filled = variant === "signal" && configured;

  return (
    <span
      data-variant={variant}
      data-state={configured ? "configured" : "unconfigured"}
      className={cn(
        "inline-flex h-5 items-center gap-1 rounded-full border px-2 font-mono text-[11px] whitespace-nowrap",
        filled
          ? "border-status-info-6/40 bg-status-info-1 text-status-info-6"
          : "border-neutral-border bg-transparent text-neutral-text-secondary",
        className,
      )}
    >
      {configured ? <FiLock aria-hidden className="size-3 shrink-0" /> : null}
      {configured ? "已配置" : "未配置"}
    </span>
  );
}
