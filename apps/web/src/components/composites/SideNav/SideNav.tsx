// Composites layer — see EmptyState.tsx for the layer contract.
//
// Navigation is a controlled list: brand, zones/items and the active id all
// arrive as props. That is what lets the shell render eleven desktop entries in
// two zones, a collapsed rail, or the four mobile tabs without three copies of
// the markup.
//
// DESIGN.md §6: 运行 (runtime) and 治理 (governance). A zone can be read-only
// for the current actor — admin sees 治理 read-only, viewer sees both — and the
// zone heading carries a dashed 只读 tag; the tag is text, not only colour.
//
// Desktop widths are the DESIGN.md contract (248 / 76) rather than a heuristic;
// the play() test asserts the resolved pixel width, because a broken width
// class still looks plausible in a screenshot.

import { useId, type ReactNode } from "react";
import { FiChevronsLeft, FiChevronsRight, FiMenu } from "react-icons/fi";
import { cn } from "../../../lib/cn.ts";
import { Tag } from "../../basics/Tag/Tag.tsx";

export interface NavItem {
  id: string;
  label: string;
  icon: ReactNode;
}

export interface NavZone {
  id: string;
  label: string;
  items: NavItem[];
  /** True for admin's 治理 zone and for every zone a viewer sees. */
  readOnly?: boolean;
}

export interface SideNavBrand {
  name: string;
  tagline?: string;
  /** Logo glyph. Defaults to the brand name's first character. */
  mark?: ReactNode;
}

export interface SideNavProps {
  brand: SideNavBrand;
  /** Flat fallback used when `zones` is omitted (and by the mobile tabs). */
  items?: NavItem[];
  /** Two-zone desktop navigation; takes precedence over `items`. */
  zones?: NavZone[];
  activeId?: string;
  onNavigate?: (id: string) => void;
  collapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  /** Optional block above the collapse control, e.g. a theme switch. */
  footer?: ReactNode;
  /** Role capsule under the brand (business RoleBadge passed from the shell). */
  roleBadge?: ReactNode;
  variant?: "desktop" | "mobile";
  /** The four bottom tabs. Defaults to the first three items plus "更多". */
  mobileItems?: NavItem[];
  className?: string;
}

interface NavItemButtonProps {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  onNavigate?: (id: string) => void;
}

function NavItemButton({ item, active, collapsed, onNavigate }: NavItemButtonProps) {
  return (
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
        <span aria-hidden className="bg-primary-6 absolute left-0 h-5 w-[3px] rounded-r-full" />
      ) : null}
      <span aria-hidden className="inline-flex shrink-0 [&_svg]:size-4">
        {item.icon}
      </span>
      <span className={cn("truncate font-sans text-sm", collapsed && "sr-only")}>{item.label}</span>
    </button>
  );
}

export function SideNav({
  brand,
  items = [],
  zones,
  activeId,
  onNavigate,
  collapsed = false,
  onCollapsedChange,
  footer,
  roleBadge,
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

  const grouped = zones && zones.length > 0 ? zones : [{ id: "all", label: "", items }];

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

      {roleBadge ? (
        <div
          className={cn(
            "border-neutral-divider flex shrink-0 border-b",
            collapsed ? "justify-center px-1 py-2" : "px-md py-2",
          )}
        >
          {collapsed ? <span className="sr-only">{roleBadge}</span> : roleBadge}
        </div>
      ) : null}

      <nav id={navId} aria-label="主导航" className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {grouped.map((zone) => {
          const headingId = `${navId}-${zone.id}`;
          return (
            <section
              key={zone.id}
              aria-labelledby={zone.label ? headingId : undefined}
              className="flex flex-col gap-0.5 pb-2 last:pb-0"
            >
              {zone.label ? (
                <p
                  id={headingId}
                  className={cn(
                    "text-neutral-text-secondary flex items-center gap-1.5 px-3 pt-2 pb-1 font-sans text-xs",
                    collapsed && "sr-only",
                  )}
                >
                  {zone.label}
                  {zone.readOnly ? (
                    <Tag variant="readonly" size="sm">
                      只读
                    </Tag>
                  ) : null}
                </p>
              ) : null}

              <ul className="flex flex-col gap-0.5">
                {zone.items.map((item) => (
                  <li key={item.id}>
                    <NavItemButton
                      item={item}
                      active={item.id === activeId}
                      collapsed={collapsed}
                      onNavigate={onNavigate}
                    />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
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
