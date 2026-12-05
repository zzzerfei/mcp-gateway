// Composites layer — see EmptyState.tsx for the layer contract.
//
// Why this exists alongside ErrorBanner: an optimistic delete that fails has no
// row left to attach an inline message to — the row is gone from the list by
// the time the server says no. A banner needs a place to live; a toast does
// not. That is the whole reason it cannot be replaced by ErrorBanner.
//
// Domain-free on purpose: it renders whatever messages the caller queues, so a
// billing app could reuse it untouched.

import { AnimatePresence, motion } from "motion/react";
import { FiAlertTriangle, FiCheckCircle, FiInfo, FiX } from "react-icons/fi";
import { IconButton } from "../../basics/IconButton/IconButton.tsx";

export type ToastTone = "error" | "success" | "info";

export interface ToastMessage {
  id: string;
  tone: ToastTone;
  message: string;
}

export interface ToastProps {
  messages: ToastMessage[];
  onDismiss: (id: string) => void;
}

const TONES: Record<
  ToastTone,
  { icon: React.ReactNode; accent: string; role: "alert" | "status" }
> = {
  // role=alert interrupts; role=status waits for a pause. A failed mutation
  // is worth interrupting for, a confirmation is not.
  error: {
    icon: <FiAlertTriangle aria-hidden />,
    accent: "text-status-error-6",
    role: "alert",
  },
  success: {
    icon: <FiCheckCircle aria-hidden />,
    accent: "text-status-success-6",
    role: "status",
  },
  info: { icon: <FiInfo aria-hidden />, accent: "text-status-info-6", role: "status" },
};

export function Toast({ messages, onDismiss }: ToastProps) {
  return (
    // Bottom-centre on mobile, bottom-right on desktop, per DESIGN.md §4.
    // aria-live on the region rather than per message: the region has to exist
    // in the DOM before a message arrives for the insertion to be announced.
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-sm p-md sm:inset-x-auto sm:right-0 sm:items-end"
    >
      <AnimatePresence initial={false}>
        {messages.map((toast) => {
          const tone = TONES[toast.tone];

          return (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              transition={{ duration: 0.18 }}
              role={tone.role}
              // aria-atomic reads the whole message, not just the changed node;
              // the live region's role is per message so tone decides urgency.
              aria-atomic="true"
              data-tone={toast.tone}
              className="border-neutral-border bg-neutral-bg-elevated pointer-events-auto flex w-full max-w-[24rem] items-start gap-sm rounded-md border px-md py-sm shadow-lg"
            >
              <span className={`mt-0.5 shrink-0 ${tone.accent}`}>{tone.icon}</span>
              <p className="text-neutral-text-primary flex-1 font-sans text-sm">{toast.message}</p>
              <IconButton
                label="关闭提示"
                icon={<FiX aria-hidden />}
                onClick={() => onDismiss(toast.id)}
              />
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
