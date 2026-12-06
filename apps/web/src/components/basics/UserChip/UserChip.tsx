// Basics layer — see Button.tsx for the layer contract.
//
// Multi-user by design: the product's admin_role is owner/admin/viewer, so this
// is not the template's static "admin" label. Compact collapses to the avatar
// on narrow screens but keeps the full identity in its accessible name.

import type { AdminRole } from "@app/shared";
import { cn } from "../../../lib/cn.ts";

export type { AdminRole };
export type UserChipVariant = "full" | "compact";

const ROLE_LABEL: Record<AdminRole, string> = {
  owner: "所有者",
  admin: "管理员",
  viewer: "查看者",
};

export interface UserChipProps {
  email: string;
  role: AdminRole;
  variant?: UserChipVariant;
  className?: string;
}

export function UserChip({ email, role, variant = "full", className }: UserChipProps) {
  const roleLabel = ROLE_LABEL[role];
  const initial = email.trim().charAt(0).toUpperCase() || "?";

  if (variant === "compact") {
    return (
      <span
        // role="img" gives the bare avatar a name; without it a compact chip is
        // a letter in a circle to a screen reader.
        role="img"
        aria-label={`${email}（${roleLabel}）`}
        title={`${email} · ${roleLabel}`}
        className={cn(
          "bg-neutral-bg-elevated border-neutral-border text-neutral-text-primary inline-flex size-8 items-center justify-center rounded-full border text-sm font-medium",
          className,
        )}
      >
        {initial}
      </span>
    );
  }

  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2", className)}>
      <span
        aria-hidden="true"
        className="bg-neutral-bg-elevated border-neutral-border text-neutral-text-primary inline-flex size-8 shrink-0 items-center justify-center rounded-full border text-sm font-medium"
      >
        {initial}
      </span>
      {/* Every level needs min-w-0, otherwise a long email widens the layout
          instead of truncating (see gotchas.md, truncate in flex children). */}
      <span className="flex min-w-0 flex-col">
        <span className="text-neutral-text-primary truncate text-sm" title={email}>
          {email}
        </span>
        <span className="text-neutral-text-secondary font-sans text-xs">{roleLabel}</span>
      </span>
    </span>
  );
}
