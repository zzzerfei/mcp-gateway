// Basics layer — see Button.tsx for the layer contract.

import { cn } from "../../../lib/cn.ts";

export type DividerOrientation = "horizontal" | "vertical";

export interface DividerProps {
  orientation?: DividerOrientation;
  className?: string;
}

export function Divider({ orientation = "horizontal", className }: DividerProps) {
  if (orientation === "vertical") {
    // <hr> carries role="separator" implicitly; aria-orientation tells AT that
    // this one is vertical. A plain styled div would lose the semantics, and
    // role="separator" on a div trips both Biome's focusability rule and its
    // "use the semantic element" rule.
    return (
      <hr
        aria-orientation="vertical"
        className={cn("bg-neutral-divider h-auto w-px self-stretch border-0", className)}
      />
    );
  }

  return <hr className={cn("border-neutral-divider border-t", className)} />;
}
