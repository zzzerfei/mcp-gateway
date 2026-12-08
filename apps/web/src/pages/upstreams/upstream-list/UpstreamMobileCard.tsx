// Narrow-screen upstream row. Mirrors the V2 Signal Grid: status chip +
// credentials badge + last probe + tool count, in the same order as the card
// in the approved hi-fi. The table's signal rail has no mobile equivalent;
// the chip's text carries the state instead.

import type { ReactNode } from "react";
import { Tag } from "../../../components/basics/Tag/Tag.tsx";
import { CredentialsBadge } from "../../../components/business/CredentialsBadge/CredentialsBadge.tsx";
import { UPSTREAM_STATUS_LABEL } from "./compute.ts";
import type { UpstreamRow } from "./UpstreamsPanel.tsx";

export interface UpstreamMobileCardProps {
  row: UpstreamRow;
  actions: ReactNode;
}

export function UpstreamMobileCard({ row, actions }: UpstreamMobileCardProps) {
  return (
    <article
      aria-label={`${row.name} 状态`}
      className="border-neutral-border bg-neutral-bg-container flex flex-col gap-sm rounded-md border px-md py-sm"
    >
      <header className="flex items-start justify-between gap-sm">
        <h3 className="text-neutral-text-primary min-w-0 truncate font-mono text-sm">{row.name}</h3>
        <Tag variant="signal" signal={row.status} size="sm">
          {UPSTREAM_STATUS_LABEL[row.status]}
        </Tag>
      </header>

      <div className="flex flex-wrap items-center gap-sm">
        <CredentialsBadge configured={row.hasHeaders} />
        <span className="text-neutral-text-secondary font-sans text-xs">
          探测 <span className="text-neutral-text-primary font-mono">{row.lastCheckedText}</span>
        </span>
        <span className="text-neutral-text-secondary font-sans text-xs">
          工具 <span className="text-neutral-text-primary font-mono">{row.toolCount}</span>
        </span>
        {row.sensitivity === "high" ? (
          <Tag variant="warning" size="sm">
            高敏
          </Tag>
        ) : null}
      </div>

      <p className="text-neutral-text-secondary font-sans text-xs">
        {row.enabled ? "HTTP 上游 · 可刷新工具" : "软下线，可重新启用"}
      </p>

      <div className="flex flex-wrap items-center gap-1">{actions}</div>
    </article>
  );
}
