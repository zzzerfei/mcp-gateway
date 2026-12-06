// Basics layer — see Button.tsx for the layer contract.
//
// Tooltip is always a Radix primitive here: keyboard focus, aria-describedby,
// collision-aware positioning and Esc-to-close are all parts of it. A title
// attribute cannot be reached by keyboard and is not announced consistently.

import { Tooltip as TooltipPrimitive } from "radix-ui";
import type { ReactElement, ReactNode } from "react";
import { cn } from "../../../lib/cn.ts";

export type TooltipVariant = "text" | "rich";

export interface TooltipProps {
  /** The tooltip body. Rich allows a small structured block. */
  content: ReactNode;
  /** A single focusable element; Radix merges its trigger props into it. */
  children: ReactElement;
  variant?: TooltipVariant;
  side?: "top" | "right" | "bottom" | "left";
  /** Delay before opening. Stories set 0 to keep play() deterministic. */
  delayDuration?: number;
  className?: string;
}

export function Tooltip({
  content,
  children,
  variant = "text",
  side = "top",
  delayDuration = 400,
  className,
}: TooltipProps) {
  return (
    <TooltipPrimitive.Provider delayDuration={delayDuration}>
      <TooltipPrimitive.Root>
        <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
        <TooltipPrimitive.Portal>
          <TooltipPrimitive.Content
            side={side}
            sideOffset={6}
            className={cn(
              "z-50 rounded-sm border border-neutral-border bg-neutral-bg-elevated text-neutral-text-primary shadow-lg",
              "data-[state=delayed-open]:animate-in data-[state=delayed-open]:fade-in-0 data-[state=delayed-open]:zoom-in-95",
              variant === "rich" ? "max-w-[20rem] p-3 text-sm" : "max-w-64 px-2.5 py-1.5 text-xs",
              className,
            )}
          >
            {content}
            <TooltipPrimitive.Arrow className="fill-neutral-bg-elevated" />
          </TooltipPrimitive.Content>
        </TooltipPrimitive.Portal>
      </TooltipPrimitive.Root>
    </TooltipPrimitive.Provider>
  );
}
