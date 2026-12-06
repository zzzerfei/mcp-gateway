// Composites layer — see EmptyState.tsx for the layer contract.
//
// Before/after is the shape rollback and change-detail surfaces need, but the
// component knows nothing about what changed: entries arrive paired, and
// `changed` only decides whether the row is marked. That keeps it reusable for
// a permissions diff, a quota diff or a config diff alike.
//
// Both columns reuse KeyValueList so a value's tone and mono/prose treatment
// stay consistent with the rest of the product.

import type { ReactNode } from "react";
import { Tag } from "../../basics/Tag/Tag.tsx";
import { cn } from "../../../lib/cn.ts";
import { KeyValueList, type KeyValueItem } from "../KeyValueList/KeyValueList.tsx";

export interface DiffEntry {
  label: string;
  before?: ReactNode;
  after?: ReactNode;
  changed?: boolean;
}

export interface DiffSummaryProps {
  title?: string;
  description?: string;
  beforeLabel?: string;
  afterLabel?: string;
  entries: DiffEntry[];
  /** Rendered when a side has no value. */
  missingLabel?: string;
  className?: string;
}

export function DiffSummary({
  title,
  description,
  beforeLabel = "当前",
  afterLabel = "变更后",
  entries,
  missingLabel = "—",
  className,
}: DiffSummaryProps) {
  const toItems = (side: "before" | "after"): KeyValueItem[] =>
    entries.map((entry) => ({
      label: entry.label,
      value: side === "before" ? (entry.before ?? missingLabel) : (entry.after ?? missingLabel),
      tone: entry.changed ? "warning" : "default",
      badge: entry.changed ? (
        <Tag variant="warning" size="sm">
          已变更
        </Tag>
      ) : undefined,
    }));

  return (
    <section
      aria-label={title ?? "变更对比"}
      className={cn("@container flex flex-col gap-sm", className)}
    >
      {title || description ? (
        <div className="flex flex-col gap-0.5">
          {title ? (
            <h3 className="text-neutral-text-primary font-sans text-sm font-medium">{title}</h3>
          ) : null}
          {description ? (
            <p className="text-neutral-text-secondary font-sans text-xs">{description}</p>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-md @sm:grid-cols-2">
        <div className="border-neutral-border bg-neutral-bg-container rounded-md border p-md">
          <p className="text-neutral-text-secondary mb-sm font-sans text-xs font-medium">
            {beforeLabel}
          </p>
          <KeyValueList variant="compact" items={toItems("before")} />
        </div>

        <div className="border-neutral-border bg-neutral-bg-container rounded-md border p-md">
          <p className="text-neutral-text-secondary mb-sm font-sans text-xs font-medium">
            {afterLabel}
          </p>
          <KeyValueList variant="compact" items={toItems("after")} />
        </div>
      </div>
    </section>
  );
}
