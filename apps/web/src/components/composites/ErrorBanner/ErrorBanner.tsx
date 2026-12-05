// Composites layer — see EmptyState.tsx for the layer contract.

import { FiAlertTriangle } from "react-icons/fi";
import { Button } from "../../basics/Button/Button.tsx";

export interface ErrorBannerProps {
  message: string;
  /** Shows a retry affordance. Omit when the failure is not retryable. */
  onRetry?: () => void;
}

export function ErrorBanner({ message, onRetry }: ErrorBannerProps) {
  return (
    // role=alert announces the failure the moment it renders.
    <div
      role="alert"
      className="border-status-error-6/40 bg-status-error-1 flex items-center gap-sm rounded-md border px-md py-sm"
    >
      <FiAlertTriangle aria-hidden className="text-status-error-6 shrink-0" />
      <p className="text-status-error-6 flex-1 font-sans text-sm">{message}</p>

      {onRetry ? (
        <Button size="sm" variant="secondary" onClick={onRetry}>
          重试
        </Button>
      ) : null}
    </div>
  );
}
