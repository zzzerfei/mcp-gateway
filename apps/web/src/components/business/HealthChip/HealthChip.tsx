// Business layer.
//
// Layer contract (see frontend-architecture.md):
//   - May know gateway domain concepts (gateway health, tool count).
//   - Must NOT fetch; status and counts arrive as props.
//
// Sits in PageShell's `health` slot. The dot is decoration; the words "运行中"
// / "不可达" carry the state, so the chip survives colour-blindness, grayscale
// printing and screenshots (AC-UI-8).

import { cn } from "../../../lib/cn.ts";

export type HealthChipStatus = "healthy" | "unreachable";

export interface HealthChipProps {
  status: HealthChipStatus;
  /** Healthy: number of tools the gateway currently exposes. */
  toolCount?: number;
  /** Unreachable: how long the gateway has been failing, e.g. "3 分钟". */
  unreachableFor?: string;
  className?: string;
}

export function HealthChip({ status, toolCount, unreachableFor, className }: HealthChipProps) {
  const healthy = status === "healthy";
  const detail = healthy
    ? toolCount !== undefined
      ? `${toolCount} 工具`
      : undefined
    : unreachableFor;

  return (
    <span
      data-status={status}
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-full border px-3 font-sans text-xs whitespace-nowrap",
        healthy
          ? "border-neutral-border bg-neutral-bg-container text-neutral-text-secondary"
          : "border-status-error-6/40 bg-status-error-1 text-status-error-6",
        className,
      )}
    >
      <span
        data-dot=""
        aria-hidden="true"
        className={cn(
          "size-2 shrink-0 rounded-full",
          healthy ? "bg-status-success-6" : "bg-status-error-6",
        )}
      />
      <span className={cn("font-medium", !healthy && "text-status-error-6")}>
        {healthy ? "运行中" : "不可达"}
      </span>
      {detail ? (
        <>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{detail}</span>
        </>
      ) : null}
    </span>
  );
}
