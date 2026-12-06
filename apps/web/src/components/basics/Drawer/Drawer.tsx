// Basics layer — see Button.tsx for the layer contract.
//
// Build note: Radix has no Drawer primitive (upstream docs point at `vaul`),
// but a right-side detail panel needs exactly Dialog's contract — focus trap,
// Esc, scroll lock, focus return — and none of vaul's gesture behaviour. The
// extra dependency would buy drag-to-dismiss we do not use, so this wraps
// Radix Dialog and styles it as a side sheet. Swipe-to-close is the only
// capability intentionally absent.

import { Dialog as DialogPrimitive } from "radix-ui";
import { useId, type ReactElement, type ReactNode } from "react";
import { FiX } from "react-icons/fi";
import { cn } from "../../../lib/cn.ts";
import { IconButton } from "../IconButton/IconButton.tsx";

export type DrawerVariant = "right" | "full-screen-mobile";
export type DrawerSize = "md" | "lg";
/**
 * Side detail panels keep the page visible behind them (the approved hifi
 * shows the permission page fully readable while the impact drawer is open).
 * Modals still dim the page. `none` keeps Radix's focus trap and Esc handling;
 * it only removes the scrim.
 */
export type DrawerOverlay = "dim" | "none";

export interface DrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  /** `full-screen-mobile` is edge-to-edge below the `sm` breakpoint. */
  variant?: DrawerVariant;
  size?: DrawerSize;
  overlay?: DrawerOverlay;
  children?: ReactNode;
  footer?: ReactNode;
  /**
   * Optional trigger element. Rendering it through Dialog.Trigger is what
   * makes Radix record the focus-return target; an external button cannot.
   */
  trigger?: ReactElement;
  className?: string;
}

// See Modal.tsx: `--spacing-md/lg` shadows Tailwind's container scale for
// `max-w-md/lg`, so use explicit rem values.
const SIZES: Record<DrawerSize, string> = {
  md: "sm:max-w-[28rem]",
  lg: "sm:max-w-[32rem]",
};

export function Drawer({
  open,
  onOpenChange,
  title,
  description,
  variant = "right",
  size = "md",
  overlay = "dim",
  children,
  footer,
  trigger,
  className,
}: DrawerProps) {
  const descriptionId = useId();

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      {trigger ? <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger> : null}
      <DialogPrimitive.Portal>
        {overlay === "dim" ? (
          <DialogPrimitive.Overlay
            className={cn(
              "fixed inset-0 z-40 bg-black/60",
              "data-[state=open]:animate-in data-[state=open]:fade-in-0",
            )}
          />
        ) : null}
        <DialogPrimitive.Content
          aria-describedby={description ? descriptionId : undefined}
          data-variant={variant}
          className={cn(
            "fixed inset-y-0 right-0 z-50 flex h-full w-full flex-col border-l border-neutral-border bg-neutral-bg-container shadow-xl",
            "data-[state=open]:animate-in data-[state=open]:slide-in-from-right data-[state=open]:duration-200",
            // A full-screen mobile sheet has no visible rounded edge; desktop
            // gets the DESIGN.md rounded.lg on the leading corners.
            variant === "full-screen-mobile" ? "sm:rounded-l-lg" : "rounded-l-lg",
            SIZES[size],
            className,
          )}
        >
          <div className="flex items-start justify-between gap-md border-b border-neutral-divider p-lg">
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

          <div
            // A scrollable region must be reachable by keyboard; axe's
            // scrollable-region-focusable rule requires this. Biome's
            // noNoninteractiveTabindex cannot know the content overflows.
            // biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard access to a scrollable region
            tabIndex={0}
            className="min-h-0 flex-1 overflow-y-auto p-lg"
          >
            {children}
          </div>

          {footer ? (
            <div className="flex justify-end gap-2 border-t border-neutral-divider p-lg">
              {footer}
            </div>
          ) : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
