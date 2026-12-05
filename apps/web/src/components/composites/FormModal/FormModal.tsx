// Composites layer — see EmptyState.tsx for the layer contract.
//
// Modal(form) + the form itself + the footer decisions. The form and the footer
// are siblings in the DOM (Modal owns the content/footer split), so the submit
// button joins the form with `form={formId}`. That keeps native validation and
// Enter-to-submit working without a keydown handler or a duplicate footer.
//
// The domain form fields arrive as children; this component only knows that
// they submit, can be dirty, and can fail.

import { useId, type ReactNode } from "react";
import { Button } from "../../basics/Button/Button.tsx";
import { Modal, type ModalSize } from "../../basics/Modal/Modal.tsx";
import { ErrorBanner } from "../ErrorBanner/ErrorBanner.tsx";

export interface FormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  /** Called after native validation passes. */
  onSubmit: () => void;
  submitLabel?: string;
  cancelLabel?: string;
  saving?: boolean;
  /** Shows the "有未保存的更改" marker in the footer. */
  dirty?: boolean;
  error?: string | null;
  size?: ModalSize;
  className?: string;
}

export function FormModal({
  open,
  onOpenChange,
  title,
  description,
  children,
  onSubmit,
  submitLabel = "保存",
  cancelLabel = "取消",
  saving = false,
  dirty = false,
  error,
  size = "md",
  className,
}: FormModalProps) {
  const formId = useId();

  const footer = (
    <div className="flex w-full flex-wrap items-center justify-between gap-sm">
      <span className="flex items-center gap-1.5">
        {dirty ? (
          <>
            <span aria-hidden className="bg-status-warning-6 size-1.5 rounded-full" />
            <span className="text-status-warning-7 font-sans text-xs">有未保存的更改</span>
          </>
        ) : null}
      </span>

      <span className="flex items-center gap-2">
        <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={saving}>
          {cancelLabel}
        </Button>
        <Button type="submit" form={formId} loading={saving}>
          {submitLabel}
        </Button>
      </span>
    </div>
  );

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      variant="form"
      size={size}
      footer={footer}
      className={className}
    >
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
        className="flex flex-col gap-md"
      >
        {error ? <ErrorBanner message={error} /> : null}
        {children}
      </form>
    </Modal>
  );
}
