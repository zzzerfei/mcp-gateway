// Composites layer — see EmptyState.tsx for the layer contract.
//
// The 403 state for a page or a panel. DESIGN.md §6: error-colour left line,
// lock icon, a short explanation and a way back to the dashboard. The red line
// is reserved for 403 — ordinary error banners already carry their own frame,
// and spending the accent there would make a permissions failure look like a
// network failure.
//
// Domain-free: title/description/action all arrive as props, so a different
// product could reuse it untouched.

import { useId } from "react";
import { FiLock } from "react-icons/fi";
import { Button } from "../../basics/Button/Button.tsx";
import { cn } from "../../../lib/cn.ts";

export type ForbiddenStateVariant = "page" | "panel";

export interface ForbiddenStateProps {
  /** Defaults to 无权限. */
  title?: string;
  description: string;
  actionLabel?: string;
  onBack?: () => void;
  variant?: ForbiddenStateVariant;
  className?: string;
}

export function ForbiddenState({
  title = "无权限",
  description,
  actionLabel = "返回仪表盘",
  onBack,
  variant = "page",
  className,
}: ForbiddenStateProps) {
  const page = variant === "page";
  const titleId = useId();

  return (
    <section
      aria-labelledby={titleId}
      data-variant={variant}
      className={cn(
        "border-neutral-border bg-neutral-bg-container border-l-status-error-6 flex rounded-md border border-l-4",
        page ? "flex-col gap-md p-lg sm:p-xl" : "flex-row items-center gap-md px-md py-sm",
        className,
      )}
    >
      <span
        aria-hidden
        className="border-neutral-border text-neutral-text-secondary inline-flex size-9 shrink-0 items-center justify-center rounded-full border"
      >
        <FiLock className="size-4" />
      </span>

      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <h2
          id={titleId}
          className={cn(
            "text-neutral-text-primary font-sans font-medium",
            page ? "text-base" : "text-sm",
          )}
        >
          {title}
        </h2>
        <p className="text-neutral-text-secondary font-sans text-xs">{description}</p>
      </div>

      {onBack ? (
        <Button
          variant="secondary"
          size="sm"
          // The page variant is a column: without self-start the button stretches
          // to the full card width. The panel variant is a row and needs no align.
          className={cn("shrink-0", page && "self-start")}
          onClick={onBack}
        >
          {actionLabel}
        </Button>
      ) : null}
    </section>
  );
}
