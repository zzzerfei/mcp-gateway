// Business layer.
//
// Layer contract (see frontend-architecture.md):
//   - May know gateway domain concepts (rules, deny, tools).
//   - Must NOT fetch: no useQuery, no api/ imports, no Date.now() defaults.
//   - Everything arrives as props; every output leaves as a callback.
//
// The badge is the at-a-glance answer to "how many rules touch this tool?".
// Per wireframe S2④, `warn` means a deny rule hits the tool — it is a signal
// to look, not a recommendation. The count alone is not enough for a screen
// reader or a grayscale print, so the warn meaning is repeated in text.

import { cn } from "../../../lib/cn.ts";

export type ImpactBadgeVariant = "neutral" | "warn";

export interface ImpactBadgeProps {
  /** Number of RBAC rules that match the tool. */
  rules: number;
  variant?: ImpactBadgeVariant;
  className?: string;
}

const VARIANTS: Record<ImpactBadgeVariant, string> = {
  neutral:
    "border-neutral-border bg-neutral-bg-container text-neutral-text-secondary hover:bg-neutral-bg-elevated",
  warn: "border-status-error-6/40 bg-status-error-1 text-status-error-6 hover:bg-status-error-1",
};

export function ImpactBadge({ rules, variant = "neutral", className }: ImpactBadgeProps) {
  return (
    <span
      data-variant={variant}
      className={cn(
        "inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 font-mono text-xs whitespace-nowrap transition-colors",
        VARIANTS[variant],
        className,
      )}
    >
      <span aria-hidden="true">◈</span>
      <span className="tabular-nums">{rules} 规则</span>
      {variant === "warn" ? (
        <>
          <span aria-hidden="true">⚠</span>
          <span className="sr-only">，包含拒绝规则</span>
        </>
      ) : null}
    </span>
  );
}
