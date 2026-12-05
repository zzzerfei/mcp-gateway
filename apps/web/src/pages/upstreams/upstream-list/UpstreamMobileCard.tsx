// Narrow-screen upstream row. Not UpstreamStatusCard: the frozen component
// hard-codes the StatusDot label, so it cannot say "未探测" without also
// painting "已下线". This card takes the label override straight from the
// computed status and keeps the same information shape.

import type { ReactNode } from "react";
import { StatusDot } from "../../../components/basics/StatusDot/StatusDot.tsx";
import { Tag } from "../../../components/basics/Tag/Tag.tsx";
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
        <StatusDot status={row.status} label={row.statusLabel} />
      </header>

      <div className="flex flex-wrap items-center gap-sm">
        <Tag variant="outline" size="sm" className="font-mono uppercase">
          {row.transport}
        </Tag>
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
        {row.enabled ? "HTTP 上游 · 可测试连接" : "软下线，可重新启用"}
      </p>

      <div className="flex flex-wrap items-center gap-1">{actions}</div>
    </article>
  );
}
