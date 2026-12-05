// Composites layer.
//
// Layer contract:
//   - Combines Basics into a reusable pattern; still domain-agnostic.
//   - Must NOT mention "todo" or import from @app/shared.
//   - No data fetching. Everything arrives via props.
// The test: could a billing app reuse this untouched? If not, it is Business.

import type { ReactNode } from "react";
import { Button } from "../../basics/Button/Button.tsx";

export interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  /** Optional call to action. Omit for a purely informational empty state. */
  action?: { label: string; onClick: () => void };
}

export function EmptyState({ title, description, icon, action }: EmptyStateProps) {
  return (
    <div className="border-neutral-border flex flex-col items-center gap-sm rounded-md border border-dashed px-lg py-xl text-center">
      {icon ? (
        <span aria-hidden="true" className="text-neutral-text-disabled text-3xl">
          {icon}
        </span>
      ) : null}

      {/* Prose, so the UI font rather than the mono one (DESIGN.md §2). */}
      <p className="text-neutral-text-primary font-sans text-base font-medium">{title}</p>

      {description ? (
        <p className="text-neutral-text-secondary max-w-[24rem] font-sans text-sm">{description}</p>
      ) : null}

      {action ? (
        <Button size="sm" onClick={action.onClick}>
          {action.label}
        </Button>
      ) : null}
    </div>
  );
}
