// Business layer.
//
// Layer contract (see frontend-architecture.md):
//   - May know backup concepts (last success, failure reason, running).
//   - Must NOT fetch and must NOT claim a schedule the gateway does not have.
//
// Dec 5 spec / DESIGN.md: the backup cron is out of scope. So the next-run card
// is optional and only renders when the caller supplies a label; the default
// footnote says plainly that scheduling is manual or external. A future page can
// pass an external scheduler's label without this card ever promising that the
// gateway itself will run on a timer.
//
// Wireframe S4④: three tiles — next run / last success / last failure. The
// failure tile is the alert variant and repeats the reason as text.

import type { ReactNode } from "react";
import { MetricCard } from "../../composites/MetricCard/MetricCard.tsx";
import { Tag, type TagVariant } from "../../basics/Tag/Tag.tsx";
import { cn } from "../../../lib/cn.ts";

export type BackupStatus = "ok" | "failed" | "running";

export interface BackupNextRun {
  /** Caller-provided schedule label, e.g. "外部调度 · 每日 03:00". */
  label: string;
  /** Who triggers it, e.g. "由部署侧配置，网关不内置调度". */
  hint?: string;
}

export interface BackupRun {
  /** Pre-formatted, e.g. "12-05 03:00". */
  at: string;
  /** e.g. "18.4MB". */
  size?: string;
  durationMs?: number;
}

export interface BackupFailure {
  at: string;
  reason: string;
}

export interface BackupSummaryProps {
  status: BackupStatus;
  /** Omit when no schedule is configured; the card then does not render. */
  nextRun?: BackupNextRun;
  lastSuccess?: BackupRun;
  lastFailure?: BackupFailure;
  /** e.g. "10:02" — caller-formatted start of the in-flight run. */
  runningSince?: string;
  /** Overrides the default "manual/external scheduling" footnote. */
  footnote?: ReactNode;
  className?: string;
}

const STATUS_TAG: Record<BackupStatus, { label: string; variant: TagVariant }> = {
  ok: { label: "正常", variant: "success" },
  failed: { label: "最近失败", variant: "danger" },
  running: { label: "进行中", variant: "info" },
};

function successHint(run: BackupRun): string | undefined {
  const parts = [run.size, run.durationMs === undefined ? undefined : `${run.durationMs}ms`].filter(
    (part): part is string => Boolean(part),
  );

  return parts.length > 0 ? parts.join(" · ") : undefined;
}

export function BackupSummary({
  status,
  nextRun,
  lastSuccess,
  lastFailure,
  runningSince,
  footnote,
  className,
}: BackupSummaryProps) {
  const tag = STATUS_TAG[status];

  return (
    <section
      aria-label="备份摘要"
      data-status={status}
      className={cn("flex flex-col gap-md", className)}
    >
      <header className="flex flex-wrap items-center gap-sm">
        <h3 className="text-neutral-text-primary font-sans text-sm font-medium">备份摘要</h3>
        <Tag variant={tag.variant} size="sm">
          {tag.label}
        </Tag>
      </header>

      {status === "running" ? (
        <p
          role="status"
          className="border-status-info-6/40 bg-status-info-1 text-status-info-6 rounded-md border px-md py-sm font-sans text-sm"
        >
          {runningSince ? `备份进行中 · 自 ${runningSince} 起` : "备份进行中"}
        </p>
      ) : null}

      <div className="grid gap-sm sm:grid-cols-2 lg:grid-cols-3">
        {nextRun ? (
          <MetricCard label="下次运行" value={nextRun.label} hint={nextRun.hint} size="sm" />
        ) : null}

        {lastSuccess ? (
          <MetricCard
            label="最近成功"
            value={lastSuccess.at}
            hint={successHint(lastSuccess)}
            size="sm"
          />
        ) : null}

        {lastFailure ? (
          <MetricCard
            label="最近失败"
            value={lastFailure.at}
            hint={lastFailure.reason}
            alert
            size="sm"
          />
        ) : null}
      </div>

      <p className="text-neutral-text-secondary font-sans text-xs">
        {footnote ?? "备份由手动或外部调度触发；网关不内置自动备份任务。"}
      </p>
    </section>
  );
}
