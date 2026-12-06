// Business layer.
//
// Layer contract (see frontend-architecture.md):
//   - May know gateway domain concepts (rules, deny/allow, roles).
//   - Must NOT fetch and must NOT link with a router. Navigation is the
//     `onOpenPermissions` callback; this component closes first, then calls it.
//
// Wireframe S3④: hovering the impact badge explains WHY a tool is blocked.
// The popover is read-only — the only action is the exit to the permissions
// page, because two entry points editing the same rules is how they drift.
//
// Radix Popover owns focus, outside-click dismissal and Esc. For a hover-open
// popover we suppress the automatic focus move on pointer-open (stealing focus
// while the pointer merely passes by is hostile), but keep it for keyboard
// activation.

import { Popover as PopoverPrimitive } from "radix-ui";
import { useEffect, useRef, useState } from "react";
import { Tag } from "../../basics/Tag/Tag.tsx";
import { cn } from "../../../lib/cn.ts";
import { ImpactBadge } from "../ImpactBadge/ImpactBadge.tsx";

export type ImpactDecision = "allowed" | "denied";
export type ImpactEffect = "allow" | "deny";

export interface ImpactPopoverHit {
  /** Stable key; supply it when the same pattern can hit for the same role. */
  id?: string;
  effect: ImpactEffect;
  pattern: string;
  role: string;
  /** Explanation, e.g. "命中前先被 deny 拦下". */
  note?: string;
}

export interface ImpactPopoverData {
  toolName: string;
  /** Total matching rules, even when the hit chain below is truncated. */
  ruleCount: number;
  decision: ImpactDecision;
  /** e.g. "受 5 条规则影响 · 敏感" */
  summary: string;
  hits: ImpactPopoverHit[];
  blockedLastHour: number;
  callsLastHour?: number;
  failuresLastHour?: number;
}

export interface ImpactPopoverProps {
  data: ImpactPopoverData;
  /** Called after the popover closes, so navigation never leaves it floating. */
  onOpenPermissions: () => void;
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
  className?: string;
}

export function ImpactPopover({
  data,
  onOpenPermissions,
  side = "bottom",
  align = "start",
  className,
}: ImpactPopoverProps) {
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<number | null>(null);
  // Distinguishes hover-open from keyboard/click-open so auto-focus only
  // happens when the user explicitly activated the trigger.
  const pointerOpen = useRef(false);

  const cancelClose = () => {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  const scheduleClose = () => {
    cancelClose();
    closeTimer.current = window.setTimeout(() => {
      closeTimer.current = null;
      setOpen(false);
    }, 150);
  };

  useEffect(
    () => () => {
      if (closeTimer.current !== null) {
        window.clearTimeout(closeTimer.current);
      }
    },
    [],
  );

  const handleNavigate = () => {
    setOpen(false);
    onOpenPermissions();
  };

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger asChild>
        <button
          type="button"
          aria-label={`查看 ${data.toolName} 的规则影响`}
          onPointerEnter={(event) => {
            // Touch has no hover: a tap fires pointerenter *and* pointerleave,
            // so hover-open/close would flash the popover shut. Touch and
            // keyboard use the click path below.
            if (event.pointerType !== "mouse") {
              return;
            }
            pointerOpen.current = true;
            cancelClose();
            setOpen(true);
          }}
          onPointerLeave={(event) => {
            if (event.pointerType === "mouse") {
              scheduleClose();
            }
          }}
          onClick={(event) => {
            // Hover already opened it; a click pins it open instead of
            // toggling it shut before the pointer reaches the content.
            event.preventDefault();
            pointerOpen.current = false;
            cancelClose();
            setOpen(true);
          }}
          className="focus-visible:outline-primary-6 inline-flex rounded-sm transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <ImpactBadge
            rules={data.ruleCount}
            variant={data.decision === "denied" ? "warn" : "neutral"}
          />
        </button>
      </PopoverPrimitive.Trigger>

      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          role="dialog"
          aria-label={`${data.toolName} 规则影响`}
          side={side}
          align={align}
          sideOffset={6}
          onOpenAutoFocus={(event) => {
            if (pointerOpen.current) {
              event.preventDefault();
            }
          }}
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse") {
              cancelClose();
            }
          }}
          onPointerLeave={(event) => {
            if (event.pointerType === "mouse") {
              scheduleClose();
            }
          }}
          className={cn(
            "border-neutral-border bg-neutral-bg-elevated z-50 w-[20rem] rounded-md border p-md shadow-xl",
            "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95",
            className,
          )}
        >
          <header className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-sm">
              <p className="text-neutral-text-primary min-w-0 truncate font-mono text-sm">
                {data.toolName}
              </p>
              <Tag variant={data.decision === "denied" ? "danger" : "success"} size="sm">
                {data.decision === "denied" ? "已拒绝" : "已放行"}
              </Tag>
            </div>
            <p className="text-neutral-text-secondary font-sans text-xs">{data.summary}</p>
          </header>

          <ul className="divide-neutral-divider mt-sm flex list-none flex-col divide-y p-0">
            {data.hits.map((hit) => (
              <li
                key={hit.id ?? `${hit.effect}-${hit.pattern}-${hit.role}`}
                className="flex flex-col gap-0.5 py-2"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <Tag
                    variant={hit.effect === "deny" ? "danger" : "success"}
                    size="sm"
                    className="font-mono lowercase"
                  >
                    <span aria-hidden="true">{hit.effect}</span>
                    <span className="sr-only">效果：{hit.effect === "deny" ? "拒绝" : "允许"}</span>
                  </Tag>
                  <span className="text-neutral-text-primary font-mono text-xs break-all">
                    {hit.pattern}
                  </span>
                  <span className="text-neutral-text-secondary font-mono text-xs">
                    · {hit.role}
                  </span>
                </div>
                {hit.note ? (
                  <p className="text-neutral-text-secondary font-sans text-xs">{hit.note}</p>
                ) : null}
              </li>
            ))}
          </ul>

          <div className="border-neutral-divider mt-sm flex flex-col gap-1 border-t pt-sm">
            <p className="text-neutral-text-secondary font-sans text-xs">
              {`近 1h 拦截 ${data.blockedLastHour} 次`}
            </p>
            {data.callsLastHour !== undefined ? (
              <p className="text-neutral-text-secondary font-sans text-xs">
                {`近 1h 调用 ${data.callsLastHour}${
                  data.failuresLastHour !== undefined ? ` · 失败 ${data.failuresLastHour}` : ""
                }`}
              </p>
            ) : null}

            <button
              type="button"
              onClick={handleNavigate}
              className="text-status-info-6 focus-visible:outline-status-info-6 mt-1 self-start font-sans text-xs hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              打开权限矩阵 →
            </button>
          </div>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
