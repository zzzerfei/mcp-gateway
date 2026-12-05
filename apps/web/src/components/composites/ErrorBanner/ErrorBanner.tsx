// Composites layer — see EmptyState.tsx for the layer contract.
//
// A banner lives in the page's structure, unlike a Toast. It carries the
// failure reason, an optional retry, and a way out so a dead end never becomes
// the user's only option (DESIGN.md: 失败保留结构 + 重试 + 出口).
//
// Alert vs status: only an error interrupts. A warning or an informational
// banner waits for a pause, so it does not hijack the current screen-reader
// utterance.

import { FiAlertTriangle, FiInfo } from "react-icons/fi";
import { Button } from "../../basics/Button/Button.tsx";
import { cn } from "../../../lib/cn.ts";

export type ErrorBannerVariant = "error" | "warning" | "info";

export interface ErrorBannerAction {
  label: string;
  onClick: () => void;
}

export interface ErrorBannerProps {
  message: string;
  /** Optional short heading above the message. */
  title?: string;
  variant?: ErrorBannerVariant;
  /** Shows the primary retry affordance. Omit when the failure is not retryable. */
  onRetry?: () => void;
  retryLabel?: string;
  /** Secondary exit, e.g. "返回列表" or "查看文档". */
  action?: ErrorBannerAction;
  className?: string;
}

const VARIANTS: Record<
  ErrorBannerVariant,
  { role: "alert" | "status"; icon: typeof FiAlertTriangle; frame: string; text: string }
> = {
  error: {
    role: "alert",
    icon: FiAlertTriangle,
    frame: "border-status-error-6/40 bg-status-error-1",
    text: "text-status-error-6",
  },
  warning: {
    role: "status",
    icon: FiAlertTriangle,
    frame: "border-status-warning-6/40 bg-status-warning-1",
    // warning.7 clears 4.5:1 on warning.1 in both themes (see Tag.tsx).
    text: "text-status-warning-7",
  },
  info: {
    role: "status",
    icon: FiInfo,
    frame: "border-status-info-6/40 bg-status-info-1",
    text: "text-status-info-6",
  },
};

export function ErrorBanner({
  message,
  title,
  variant = "error",
  onRetry,
  retryLabel = "重试",
  action,
  className,
}: ErrorBannerProps) {
  const config = VARIANTS[variant];
  const Icon = config.icon;

  return (
    <div
      role={config.role}
      className={cn(
        "flex flex-col gap-sm rounded-md border px-md py-sm",
        "sm:flex-row sm:items-center",
        config.frame,
        className,
      )}
    >
      <Icon aria-hidden className={cn("shrink-0", config.text)} />

      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        {title ? <p className={cn("font-sans text-sm font-medium", config.text)}>{title}</p> : null}
        <p className={cn("font-sans text-sm", config.text)}>{message}</p>
      </div>

      {onRetry || action ? (
        <div className="flex shrink-0 flex-wrap items-center gap-sm">
          {onRetry ? (
            <Button size="sm" variant="secondary" onClick={onRetry}>
              {retryLabel}
            </Button>
          ) : null}
          {action ? (
            <Button size="sm" variant="ghost" onClick={action.onClick}>
              {action.label}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
