// Business layer.
//
// Layer contract (see frontend-architecture.md):
//   - May know gateway domain concepts (upstream health, breaker threshold).
//   - Must NOT fetch and must not run a countdown timer. `recoverySeconds` is
//     the value the page's clock has already computed; the component only
//     formats it. That keeps stories deterministic and avoids Date.now().
//
// Wireframe S4①: a breaker card is the only card that turns red, because it is
// the one state where the upstream is unavailable and the user must wait for
// the half-open probe. Every state repeats its meaning as text through
// StatusDot ("健康/降级/熔断/已下线"), so colour is never the only channel.

import type { ReactNode } from "react";
import { StatusDot, type StatusDotStatus } from "../../basics/StatusDot/StatusDot.tsx";
import { cn } from "../../../lib/cn.ts";

export type UpstreamHealthStatus = StatusDotStatus;

export interface UpstreamStatusCardProps {
  name: string;
  status: UpstreamHealthStatus;
  /** Failures observed since the last success. */
  consecutiveFailures?: number;
  /** Circuit-breaker threshold; the denominator in "连续失败 N / M". */
  failureThreshold?: number;
  toolCount?: number;
  /** e.g. "1m 前" — passed in, never derived from the clock here. */
  lastProbe?: string;
  /** Seconds until the half-open probe; formatted as a countdown. */
  recoverySeconds?: number;
  /** e.g. "10:38" — the last successful recovery. */
  recoveredAt?: string;
  /** Extra explanatory line, e.g. the offline escape-hatch note. */
  note?: string;
  actions?: ReactNode;
  className?: string;
}

const FRAME: Record<UpstreamHealthStatus, string> = {
  healthy: "border-neutral-border",
  degraded: "border-status-warning-6",
  breaker: "border-status-error-6",
  offline: "border-neutral-border",
  unknown: "border-neutral-border",
};

function formatCountdown(seconds: number): string {
  if (seconds < 60) {
    return `${seconds}s`;
  }

  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest === 0 ? `${minutes}m` : `${minutes}m ${rest}s`;
}

export function UpstreamStatusCard({
  name,
  status,
  consecutiveFailures,
  failureThreshold = 5,
  toolCount,
  lastProbe,
  recoverySeconds,
  recoveredAt,
  note,
  actions,
  className,
}: UpstreamStatusCardProps) {
  const showFailures = consecutiveFailures !== undefined;

  return (
    <article
      aria-label={`${name} 状态`}
      data-status={status}
      className={cn(
        "bg-neutral-bg-container flex flex-col gap-sm rounded-md border px-md py-sm",
        FRAME[status],
        className,
      )}
    >
      <header className="flex items-start justify-between gap-sm">
        <h3 className="text-neutral-text-primary min-w-0 truncate font-mono text-sm">{name}</h3>
        <StatusDot status={status} />
      </header>

      <dl className="grid grid-cols-2 gap-x-md gap-y-1">
        {showFailures ? (
          <div className="flex flex-col gap-0.5">
            <dt className="text-neutral-text-secondary font-sans text-xs">连续失败</dt>
            <dd className="text-neutral-text-primary font-mono text-sm tabular-nums">
              {consecutiveFailures} / {failureThreshold}
            </dd>
          </div>
        ) : null}

        {toolCount !== undefined ? (
          <div className="flex flex-col gap-0.5">
            <dt className="text-neutral-text-secondary font-sans text-xs">工具</dt>
            <dd className="text-neutral-text-primary font-mono text-sm tabular-nums">
              {toolCount}
            </dd>
          </div>
        ) : null}
      </dl>

      {lastProbe ? (
        <p className="text-neutral-text-secondary font-sans text-xs">
          最近探测 <span className="font-mono">{lastProbe}</span>
        </p>
      ) : null}

      {recoverySeconds !== undefined && status === "breaker" ? (
        <p className="text-status-error-6 font-sans text-xs">
          {`恢复倒计时 ${formatCountdown(recoverySeconds)}`}
        </p>
      ) : null}

      {recoveredAt ? (
        <p className="text-neutral-text-secondary font-sans text-xs">
          <span className="font-mono">{recoveredAt}</span> 恢复
        </p>
      ) : null}

      {note ? <p className="text-neutral-text-secondary font-sans text-xs">{note}</p> : null}

      {actions ? <div className="flex flex-wrap items-center gap-sm pt-1">{actions}</div> : null}
    </article>
  );
}
