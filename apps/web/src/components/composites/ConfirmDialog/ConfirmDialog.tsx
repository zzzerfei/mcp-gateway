// Composites layer — see EmptyState.tsx for the layer contract.
//
// The danger variant deliberately gives cancel and confirm the same visual
// weight (both secondary, min-w matched). DESIGN.md §3: a destructive action
// must not be the most inviting button on the screen — the user has to read it,
// not reflexively press the bright one.
//
// Confirm does not close the dialog by itself: callers may be awaiting a
// mutation and need to keep the error visible in place. Cancel reports through
// onCancel so a form can reset its draft.

import type { ReactNode } from "react";
import { Button } from "../../basics/Button/Button.tsx";
import { Modal, type ModalSize } from "../../basics/Modal/Modal.tsx";
import { cn } from "../../../lib/cn.ts";
import { ErrorBanner } from "../ErrorBanner/ErrorBanner.tsx";

export type ConfirmDialogTone = "default" | "danger";

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  /** Details that must be read before confirming, e.g. a DiffSummary. */
  children?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmDialogTone;
  /** Defaults to sm; wider content (e.g. DiffSummary) can ask for md/lg. */
  size?: ModalSize;
  onConfirm: () => void;
  onCancel?: () => void;
  loading?: boolean;
  error?: string | null;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  confirmLabel = "确认",
  cancelLabel = "取消",
  tone = "default",
  size = "sm",
  onConfirm,
  onCancel,
  loading = false,
  error,
}: ConfirmDialogProps) {
  const handleCancel = () => {
    if (onCancel) onCancel();
    else onOpenChange(false);
  };

  const footer = (
    <div className="flex w-full flex-wrap items-center justify-end gap-2">
      <Button variant="secondary" className="min-w-20" onClick={handleCancel} disabled={loading}>
        {cancelLabel}
      </Button>
      <Button
        variant={tone === "danger" ? "secondary" : "primary"}
        className={cn("min-w-20", tone === "danger" && "text-status-error-6")}
        loading={loading}
        onClick={onConfirm}
      >
        {confirmLabel}
      </Button>
    </div>
  );

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      variant="confirm"
      size={size}
      footer={footer}
    >
      {error ? <ErrorBanner message={error} /> : null}
      {children}
    </Modal>
  );
}
