// Composites layer.
//
// Layer contract:
//   - Combines Basics into a reusable pattern; still domain-agnostic.
//   - Must NOT mention "todo" or import from @app/shared.
//   - No data fetching. Everything arrives via props.
// The test: could a billing app reuse this untouched? If not, it is Business.
//
// DESIGN.md asks for "图标/插图 + 一句解释 + 引导按钮；没有白屏". Two actions
// are supported because the wireframes' empty states routinely offer a retry
// and an escape hatch (S7①: 刷新工具列表 + 去上游服务).

import type { ReactNode } from "react";
import { Button } from "../../basics/Button/Button.tsx";
import { cn } from "../../../lib/cn.ts";

export type EmptyStateVariant = "default" | "compact";

export interface EmptyStateAction {
  label: string;
  onClick: () => void;
}

export interface EmptyStateProps {
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  /** Primary call to action. Omit for a purely informational empty state. */
  action?: EmptyStateAction;
  /** Secondary escape hatch, rendered as a quieter button beside the primary. */
  secondaryAction?: EmptyStateAction;
  variant?: EmptyStateVariant;
  className?: string;
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  secondaryAction,
  variant = "default",
  className,
}: EmptyStateProps) {
  const compact = variant === "compact";

  return (
    <div
      data-variant={variant}
      className={cn(
        "border-neutral-border flex flex-col items-center rounded-md border border-dashed text-center",
        compact ? "gap-1 px-md py-lg" : "gap-sm px-lg py-xl",
        className,
      )}
    >
      {icon ? (
        <span
          aria-hidden="true"
          className={cn("text-neutral-text-disabled", compact ? "text-2xl" : "text-3xl")}
        >
          {icon}
        </span>
      ) : null}

      {/* Prose, so the UI font rather than the mono one (DESIGN.md §2). */}
      <p
        className={cn(
          "text-neutral-text-primary font-sans font-medium",
          compact ? "text-sm" : "text-base",
        )}
      >
        {title}
      </p>

      {description ? (
        <p
          className={cn(
            "text-neutral-text-secondary max-w-[24rem] font-sans",
            compact ? "text-xs" : "text-sm",
          )}
        >
          {description}
        </p>
      ) : null}

      {action || secondaryAction ? (
        <div
          className={cn(
            "flex flex-wrap items-center justify-center gap-sm",
            compact ? "mt-1" : "mt-sm",
          )}
        >
          {action ? (
            <Button size="sm" onClick={action.onClick}>
              {action.label}
            </Button>
          ) : null}
          {secondaryAction ? (
            <Button size="sm" variant="secondary" onClick={secondaryAction.onClick}>
              {secondaryAction.label}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
