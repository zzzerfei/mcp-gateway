// Business layer.
//
// Layer contract (see frontend-architecture.md):
//   - May know circuit-breaker concepts (closed / half-open / open, threshold).
//   - Must NOT run a timer or read Date.now(). `recoverySeconds`, `probeAgo`
//     and `recoveredAt` are already-computed values from the page's clock, so a
//     story with fixed data keeps testing the same branch forever.
//
// Wireframe S4①: the open card is the only one that turns red — it is the state
// where the upstream is unavailable and the user must wait for the half-open
// probe. The StatusDot label is overridden to 闭合/半开/熔断 so the state is a
// word, not a dot colour (AC-UI-8).

import { StatusDot, type StatusDotStatus } from "../../basics/StatusDot/StatusDot.tsx";
import { cn } from "../../../lib/cn.ts";

export type BreakerState = "closed" | "half-open" | "open";

// Mirrors circuit_breaker_events.from_state / to_state in apps/api's schema:
// the page can pass a row through without translating a second vocabulary.
export interface BreakerLastEvent {
  /** Pre-formatted, e.g. "10:38:12". */
  time: string;
  from?: BreakerState;
  to: BreakerState;
  /** What tripped the breaker, e.g. "ECONNREFUSED 10.0.1.20:3000". */
  reason?: string;
}

export interface BreakerStateCardProps {
  name: string;
  state: BreakerState;
  /** Failures observed since the last success. */
  consecutiveFailures?: number;
  /** Breaker threshold; the denominator in "连续失败 N / M". */
  failureThreshold?: number;
  /** Seconds until the half-open probe; caller-computed, only used when open. */
  recoverySeconds?: number;
  /** e.g. "1m 前" — shown while half-open. */
  probeAgo?: string;
  /** e.g. "10:38" — shown after a successful close. */
  recoveredAt?: string;
  lastEvent?: BreakerLastEvent;
  note?: string;
  className?: string;
}

const FRAME: Record<BreakerState, string> = {
  closed: "border-neutral-border",
  "half-open": "border-status-warning-6",
  open: "border-status-error-6",
};

// The dot keeps its established colour language; the label says which breaker
// state this actually is (healthy/degraded/breaker would be the upstream view).
const DOT_STATUS: Record<BreakerState, StatusDotStatus> = {
  closed: "healthy",
  "half-open": "degraded",
  open: "breaker",
};

const STATE_LABEL: Record<BreakerState, string> = {
  closed: "闭合",
  "half-open": "半开",
  open: "熔断",
};

function formatCountdown(seconds: number): string {
  if (seconds < 60) {
    return `${seconds}s`;
  }

  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest === 0 ? `${minutes}m` : `${minutes}m ${rest}s`;
}

export function BreakerStateCard({
  name,
  state,
  consecutiveFailures,
  failureThreshold = 5,
  recoverySeconds,
  probeAgo,
  recoveredAt,
  lastEvent,
  note,
  className,
}: BreakerStateCardProps) {
  return (
    <article
      aria-label={`${name} 熔断状态`}
      data-state={state}
      className={cn(
        "bg-neutral-bg-container flex flex-col gap-sm rounded-md border px-md py-sm",
        FRAME[state],
        className,
      )}
    >
      <header className="flex items-start justify-between gap-sm">
        <h3 className="text-neutral-text-primary min-w-0 truncate font-mono text-sm">{name}</h3>
        <StatusDot status={DOT_STATUS[state]} label={STATE_LABEL[state]} />
      </header>

      {consecutiveFailures !== undefined ? (
        <dl className="grid grid-cols-2 gap-x-md gap-y-1">
          <div className="flex flex-col gap-0.5">
            <dt className="text-neutral-text-secondary font-sans text-xs">连续失败</dt>
            <dd className="text-neutral-text-primary font-mono text-sm tabular-nums">
              {consecutiveFailures} / {failureThreshold}
            </dd>
          </div>
        </dl>
      ) : null}

      {state === "open" && recoverySeconds !== undefined ? (
        <p className="text-status-error-6 font-sans text-xs">
          {`恢复倒计时 ${formatCountdown(recoverySeconds)}`}
        </p>
      ) : null}

      {state === "half-open" ? (
        <p className="text-status-warning-7 font-mono text-xs">
          {probeAgo ? `${probeAgo}探测` : "探测中"}
        </p>
      ) : null}

      {state === "closed" && recoveredAt ? (
        <p className="text-neutral-text-secondary font-sans text-xs">
          <span className="font-mono">{recoveredAt}</span> 恢复
        </p>
      ) : null}

      {lastEvent ? (
        <p className="border-neutral-divider text-neutral-text-secondary border-t pt-2 font-sans text-xs">
          最近事件 <span className="font-mono">{lastEvent.time}</span> ·{" "}
          <span
            className="font-mono"
            data-transition={lastEvent.from ? `${lastEvent.from}->${lastEvent.to}` : lastEvent.to}
          >
            {lastEvent.from ? `${lastEvent.from} → ` : null}
            {lastEvent.to}
          </span>
          {lastEvent.reason ? (
            <>
              {" · "}
              <span className="text-neutral-text-primary font-mono break-all">
                {lastEvent.reason}
              </span>
            </>
          ) : null}
        </p>
      ) : null}

      {note ? <p className="text-neutral-text-secondary font-sans text-xs">{note}</p> : null}
    </article>
  );
}
