// Composites layer — see EmptyState.tsx for the layer contract.
//
// Navigation is a controlled list: brand, items and the active id all arrive as
// props. That is what lets the shell render ten desktop items, a collapsed rail,
// or the four mobile tabs without three copies of the markup.
//
// Desktop widths are the DESIGN.md contract (248 / 76) rather than a heuristic;
// the play() test asserts the resolved pixel width, because a broken width
// class still looks plausible in a screenshot.

import { useId, type ReactNode } from "react";
import { FiChevronsLeft, FiChevronsRight, FiMenu } from "react-icons/fi";
import { cn } from "../../../lib/cn.ts";

export interface NavItem {
  id: string;
  label: string;
  icon: ReactNode;
}

export interface SideNavBrand {
  name: string;
  tagline?: string;
  /** Logo glyph. Defaults to the brand name's first character. */
  mark?: ReactNode;
}

export interface SideNavProps {
  brand: SideNavBrand;
  items: NavItem[];
  activeId?: string;
  onNavigate?: (id: string) => void;
  collapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  /** Optional block above the collapse control, e.g. a theme switch. */
  footer?: ReactNode;
  variant?: "desktop" | "mobile";
  /** The four bottom tabs. Defaults to the first three items plus "更多". */
  mobileItems?: NavItem[];
  className?: string;
}

export function SideNav({
  brand,
  items,
  activeId,
  onNavigate,
  collapsed = false,
  onCollapsedChange,
  footer,
  variant = "desktop",
  mobileItems,
  className,
}: SideNavProps) {
  const navId = useId();

  if (variant === "mobile") {
    const tabs = mobileItems ?? [
      ...items.slice(0, 3),
      { id: "more", label: "更多", icon: <FiMenu aria-hidden /> },
    ];

    return (
      <nav
        aria-label="移动导航"
        className={cn("border-neutral-border bg-neutral-bg-container border-t", className)}
      >
        <ul className="grid grid-cols-4">
          {tabs.map((item) => {
            const active = item.id === activeId;

            return (
              <li key={item.id}>
                <button
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => onNavigate?.(item.id)}
                  className={cn(
                    "flex h-14 w-full flex-col items-center justify-center gap-1 transition-colors",
                    "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-6",
                    active
                      ? "text-primary-6"
                      : "text-neutral-text-secondary hover:text-neutral-text-primary",
                  )}
                >
                  <span aria-hidden className="inline-flex [&_svg]:size-5">
                    {item.icon}
                  </span>
                  <span className="font-sans text-[11px] leading-none">{item.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    );
  }

  return (
    <aside
      data-collapsed={collapsed || undefined}
      className={cn(
        "border-neutral-border bg-neutral-bg-container flex h-full shrink-0 flex-col border-r",
        "transition-[width] duration-200",
        collapsed ? "w-[76px]" : "w-[248px]",
        className,
      )}
    >
      <div
        className={cn(
          "border-neutral-border flex h-16 shrink-0 items-center border-b",
          collapsed ? "justify-center px-2" : "gap-2 px-md",
        )}
      >
        <span
          aria-hidden
          className="bg-primary-6 text-neutral-bg-layout inline-flex size-9 shrink-0 items-center justify-center rounded-md font-mono text-lg font-semibold"
        >
          {brand.mark ?? brand.name.charAt(0)}
        </span>

        {collapsed ? (
          <span className="sr-only">{brand.name}</span>
        ) : (
          <span className="flex min-w-0 flex-col">
            <span className="text-neutral-text-primary truncate font-sans text-sm font-medium">
              {brand.name}
            </span>
            {brand.tagline ? (
              <span className="text-neutral-text-secondary truncate font-sans text-xs">
                {brand.tagline}
              </span>
            ) : null}
          </span>
        )}
      </div>

      <nav id={navId} aria-label="主导航" className="min-h-0 flex-1 overflow-y-auto px-2 py-3">
        <ul className="flex flex-col gap-0.5">
          {items.map((item) => {
            const active = item.id === activeId;

            return (
              <li key={item.id}>
                <button
                  type="button"
                  aria-current={active ? "page" : undefined}
                  title={collapsed ? item.label : undefined}
                  onClick={() => onNavigate?.(item.id)}
                  className={cn(
                    "relative flex h-10 w-full items-center rounded-sm transition-colors",
                    "focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary-6",
                    collapsed ? "justify-center px-0" : "gap-3 px-3",
                    active
                      ? "bg-neutral-bg-elevated text-neutral-text-primary"
                      : "text-neutral-text-secondary hover:bg-neutral-bg-elevated hover:text-neutral-text-primary",
                  )}
                >
                  {active ? (
                    <span
                      aria-hidden
                      className="bg-primary-6 absolute left-0 h-5 w-[3px] rounded-r-full"
                    />
                  ) : null}
                  <span aria-hidden className="inline-flex shrink-0 [&_svg]:size-4">
                    {item.icon}
                  </span>
                  <span className={cn("truncate font-sans text-sm", collapsed && "sr-only")}>
                    {item.label}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="border-neutral-border flex flex-col gap-1 border-t p-2">
        {footer}
        <button
          type="button"
          // aria-expanded tells assistive tech the nav width is a toggled state,
          // not a theme change; aria-controls names the region that changes.
          aria-expanded={!collapsed}
          aria-controls={navId}
          onClick={() => onCollapsedChange?.(!collapsed)}
          className={cn(
            "text-neutral-text-secondary hover:bg-neutral-bg-elevated hover:text-neutral-text-primary",
            "flex h-9 w-full items-center rounded-sm transition-colors",
            "focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary-6",
            collapsed ? "justify-center px-0" : "gap-3 px-3",
          )}
        >
          {collapsed ? (
            <FiChevronsRight aria-hidden className="size-4 shrink-0" />
          ) : (
            <FiChevronsLeft aria-hidden className="size-4 shrink-0" />
          )}
          <span className={cn("font-sans text-xs", collapsed && "sr-only")}>
            {collapsed ? "展开侧栏" : "收起侧栏"}
          </span>
        </button>
      </div>
    </aside>
  );
}
