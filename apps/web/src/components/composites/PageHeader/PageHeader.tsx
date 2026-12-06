// Composites layer — see EmptyState.tsx for the layer contract.
//
// One h1 per page: the title lives here, not in PageShell's topbar (that one is
// a location reminder). The breadcrumb is mono and tracked out, matching the
// "ACCESS CONTROL / RBAC" line in hifi-A.

import type { ReactNode } from "react";
import { cn } from "../../../lib/cn.ts";

export type PageHeaderVariant = "default" | "with-actions";

export interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  breadcrumb?: ReactNode;
  /** Right-side actions; the shell's topbar has its own `actions` slot. */
  actions?: ReactNode;
  variant?: PageHeaderVariant;
  className?: string;
}

export function PageHeader({
  title,
  description,
  breadcrumb,
  actions,
  variant = actions ? "with-actions" : "default",
  className,
}: PageHeaderProps) {
  return (
    <header
      data-variant={variant}
      className={cn(
        "border-neutral-divider flex flex-col gap-md border-b pb-md",
        "sm:flex-row sm:items-start sm:justify-between",
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-1">
        {/* tertiary is 3.94:1 on bg-layout at this size, below AC-UI-6's
            4.5:1 floor; secondary keeps the muted hierarchy and passes. */}
        {breadcrumb ? (
          <p className="text-neutral-text-secondary font-mono text-[11px] tracking-[0.18em] uppercase">
            {breadcrumb}
          </p>
        ) : null}

        {/* Prose, so the UI stack rather than the mono data stack. */}
        <h1 className="text-neutral-text-primary font-sans text-[28px] leading-9 font-medium">
          {title}
        </h1>

        {description ? (
          <p className="text-neutral-text-secondary font-sans text-sm">{description}</p>
        ) : null}
      </div>

      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-sm">{actions}</div>
      ) : null}
    </header>
  );
}
