// Business layer.
//
// Layer contract (see frontend-architecture.md):
//   - May know gateway domain concepts (deny/allow rules, patterns, memos).
//   - Must NOT fetch. The page owns rule state and passes it down.
//
// One row of the RBAC rule editor. Per wireframe S3①, the memo is not optional
// decoration — it is the answer to "why does this rule exist?" six months
// later. `dirty` marks an unsaved edit; it is announced in text ("未保存") so
// the red frame is never the only signal.
//
// Rendering an <li> is deliberate: the permissions page owns an ordered list,
// and the list/item roles are what make the rule count and order legible to a
// screen reader.

import type { ReactNode } from "react";
import { Tag } from "../../basics/Tag/Tag.tsx";
import { cn } from "../../../lib/cn.ts";

export type RuleEffect = "deny" | "allow";

export interface RuleRowProps {
  effect: RuleEffect;
  /** Wildcard pattern, e.g. `crm__secret.*`. */
  pattern: string;
  /** Why this rule exists; the wireframe treats it as required in the editor. */
  memo?: string;
  /** Unsaved edit: draws the attention frame and the "未保存" tag. */
  dirty?: boolean;
  /** Validation failure for this row; announced as an alert. */
  error?: string;
  /** Optional row actions (effect select, delete) supplied by the page. */
  actions?: ReactNode;
  /** Optional reorder handle supplied by the page; this component owns no DnD. */
  dragHandle?: ReactNode;
  className?: string;
}

const EFFECT_LABEL: Record<RuleEffect, string> = {
  deny: "拒绝",
  allow: "允许",
};

export function RuleRow({
  effect,
  pattern,
  memo,
  dirty = false,
  error,
  actions,
  dragHandle,
  className,
}: RuleRowProps) {
  const state = error ? "error" : dirty ? "dirty" : "default";

  return (
    <li
      data-state={state}
      className={cn(
        "flex items-start gap-sm rounded-md border px-md py-sm",
        state === "default"
          ? "border-neutral-border bg-neutral-bg-container"
          : "border-status-error-6 bg-status-error-1",
        className,
      )}
    >
      {dragHandle ? <div className="shrink-0 pt-0.5">{dragHandle}</div> : null}

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-sm">
          <Tag
            variant={effect === "deny" ? "danger" : "success"}
            size="sm"
            className="font-mono lowercase"
          >
            <span aria-hidden="true">{effect}</span>
            <span className="sr-only">效果：{EFFECT_LABEL[effect]}</span>
          </Tag>

          <span className="text-neutral-text-primary min-w-0 font-mono text-sm break-all">
            {pattern}
          </span>

          {dirty ? (
            <Tag variant="danger" size="sm">
              未保存
            </Tag>
          ) : null}
        </div>

        {memo ? <p className="text-neutral-text-secondary font-sans text-xs">{memo}</p> : null}

        {error ? (
          <p role="alert" className="text-status-error-6 font-sans text-xs">
            {error}
          </p>
        ) : null}
      </div>

      {actions ? <div className="flex shrink-0 items-center gap-1">{actions}</div> : null}
    </li>
  );
}
