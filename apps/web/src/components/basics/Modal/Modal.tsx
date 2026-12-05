// Basics layer — see Button.tsx for the layer contract.
//
// Controlled Dialog: the open state belongs to the caller, so a connector can
// keep a form alive while the modal is closed and a story can render either
// state from props. Radix provides focus trapping, Esc, scroll lock and focus
// restoration to the trigger.

import { Dialog as DialogPrimitive } from "radix-ui";
import { useId, type ReactElement, type ReactNode } from "react";
import { FiX } from "react-icons/fi";
import { cn } from "../../../lib/cn.ts";
import { IconButton } from "../IconButton/IconButton.tsx";

export type ModalVariant = "form" | "confirm";
export type ModalSize = "sm" | "md" | "lg";

export interface ModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  /** `confirm` is for irreversible actions; it does not change focus behaviour. */
  variant?: ModalVariant;
  size?: ModalSize;
  children?: ReactNode;
  /** Action row rendered at the bottom; equal-weight buttons for danger. */
  footer?: ReactNode;
  /**
   * Optional trigger element. Rendering it through Dialog.Trigger is what
   * makes Radix record the focus-return target; an external button cannot.
   */
  trigger?: ReactElement;
  className?: string;
}

// Named `max-w-sm/md/lg` utilities are NOT usable here: DESIGN.md adds
// `--spacing-sm/md/lg`, and Tailwind resolves max-width from
// `--max-width` → `--spacing` → `--container`. The spacing token wins, so
// `max-w-lg` would be 24px. Arbitrary rem values avoid that collision.
const SIZES: Record<ModalSize, string> = {
  sm: "max-w-[24rem]",
  md: "max-w-[28rem]",
  lg: "max-w-[32rem]",
};

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  variant = "form",
  size = "md",
  children,
  footer,
  trigger,
  className,
}: ModalProps) {
  const descriptionId = useId();

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      {trigger ? <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger> : null}
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          className={cn(
            "fixed inset-0 z-40 bg-black/60",
            "data-[state=open]:animate-in data-[state=open]:fade-in-0",
          )}
        />
        <DialogPrimitive.Content
          // Explicitly undefined when there is no description; otherwise Radix
          // warns that the dialog has no accessible description. When one
          // exists, wire it by hand so the id is stable for tests.
          aria-describedby={description ? descriptionId : undefined}
          data-variant={variant}
          className={cn(
            "fixed top-1/2 left-1/2 z-50 w-[calc(100%_-_2rem)] -translate-x-1/2 -translate-y-1/2",
            "max-h-[85vh] overflow-y-auto rounded-md border border-neutral-border bg-neutral-bg-container p-lg shadow-xl",
            "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95",
            SIZES[size],
            className,
          )}
        >
          <div className="flex items-start justify-between gap-md">
            <div className="flex min-w-0 flex-col gap-1">
              <DialogPrimitive.Title className="text-neutral-text-primary font-sans text-base font-medium">
                {title}
              </DialogPrimitive.Title>
              {description ? (
                <DialogPrimitive.Description
                  id={descriptionId}
                  className="text-neutral-text-secondary font-sans text-sm"
                >
                  {description}
                </DialogPrimitive.Description>
              ) : null}
            </div>

            <DialogPrimitive.Close asChild>
              <IconButton label="关闭" icon={<FiX aria-hidden />} size="sm" />
            </DialogPrimitive.Close>
          </div>

          {children ? <div className="mt-md">{children}</div> : null}

          {footer ? <div className="mt-lg flex justify-end gap-2">{footer}</div> : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
