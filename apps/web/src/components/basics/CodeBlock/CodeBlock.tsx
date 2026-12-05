// Basics layer — see Button.tsx for the layer contract.

import { cn } from "../../../lib/cn.ts";
import { CopyButton } from "../CopyButton/CopyButton.tsx";

export type CodeBlockVariant = "mono" | "plain";
export type CodeBlockSize = "sm" | "md";

export interface CodeBlockProps {
  code: string;
  /** Shown in the header, e.g. `json`. */
  language?: string;
  title?: string;
  variant?: CodeBlockVariant;
  size?: CodeBlockSize;
  /** Copy affordance on by default: keys and JSON exist to be copied. */
  copyable?: boolean;
  /** Test seam forwarded to CopyButton. */
  copy?: (text: string) => Promise<void> | void;
  className?: string;
}

export function CodeBlock({
  code,
  language,
  title,
  variant = "mono",
  size = "md",
  copyable = true,
  copy,
  className,
}: CodeBlockProps) {
  const hasHeader = Boolean(title || language || copyable);

  return (
    <figure
      className={cn(
        "overflow-hidden rounded-sm",
        variant === "mono" && "border-neutral-border bg-neutral-bg-elevated border",
        className,
      )}
    >
      {hasHeader ? (
        <div className="border-neutral-divider flex items-center justify-between gap-2 border-b px-3 py-1.5">
          <figcaption className="text-neutral-text-secondary truncate font-sans text-xs">
            {title ?? language ?? "代码"}
          </figcaption>
          {copyable ? <CopyButton text={code} copy={copy} variant="icon" /> : null}
        </div>
      ) : null}

      <pre
        className={cn(
          "overflow-x-auto",
          size === "sm" ? "p-2 text-xs" : "p-3 text-xs",
          variant === "mono" ? "text-neutral-text-primary" : "text-neutral-text-secondary",
        )}
      >
        <code className="font-mono">{code}</code>
      </pre>
    </figure>
  );
}
