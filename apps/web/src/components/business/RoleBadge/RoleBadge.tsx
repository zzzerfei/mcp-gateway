// Business layer.
//
// Layer contract (see frontend-architecture.md):
//   - May know the gateway's control-plane roles (owner / admin / viewer).
//   - Must NOT fetch; the role arrives as a prop.
//
// DESIGN.md §6: a 1px outline capsule (rounded.full), colour as a secondary
// channel only — the Chinese label is always present, so the badge survives
// greyscale and screen readers. `readonly` is a dashed capsule, matching
// Tag.readonly: read-only is a mode, not a severity.

import type { AdminRole } from "@app/shared";
import { cn } from "../../../lib/cn.ts";

export type RoleBadgeRole = AdminRole | "readonly";
export type RoleBadgeSize = "sm" | "md";

const LABELS: Record<RoleBadgeRole, string> = {
  owner: "所有者",
  admin: "管理员",
  viewer: "查看者",
  readonly: "只读",
};

// admin uses secondary.7 in light mode (secondary.6 lands at ~4.37:1 on the
// light surface, below AC-UI-6's 4.5:1) and secondary.6 in dark mode. That is
// the one theme-dependent pair here; the tokens themselves cannot express
// "whichever of the two clears contrast on this background".
const STYLES: Record<RoleBadgeRole, string> = {
  owner: "border-primary-6/60 text-primary-6",
  admin: "border-secondary-7/60 text-secondary-7 dark:border-secondary-6/60 dark:text-secondary-6",
  viewer: "border-neutral-border text-neutral-text-secondary",
  readonly: "border-neutral-border border-dashed text-neutral-text-secondary",
};

const SIZES: Record<RoleBadgeSize, string> = {
  sm: "h-5 px-2 text-xs",
  md: "h-6 px-2.5 text-xs",
};

export interface RoleBadgeProps {
  /** Named roleName rather than `role`: this is a product role, not ARIA. */
  roleName: RoleBadgeRole;
  size?: RoleBadgeSize;
  /** Overrides the default label; the role is still exposed as data-role. */
  label?: string;
  className?: string;
}

export function RoleBadge({ roleName, size = "sm", label, className }: RoleBadgeProps) {
  return (
    <span
      data-role={roleName}
      className={cn(
        "inline-flex items-center rounded-full border font-sans font-medium whitespace-nowrap",
        STYLES[roleName],
        SIZES[size],
        className,
      )}
    >
      {label ?? LABELS[roleName]}
    </span>
  );
}
