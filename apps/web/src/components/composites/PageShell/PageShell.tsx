// Composites layer — see EmptyState.tsx for the layer contract.
//
// The app shell. It knows the *shape* of a console (side rail, location bar,
// scrolling main area, bottom tabs on narrow screens) but none of the product's
// data: navigation, health, user and page actions all arrive through props.
// HealthChip is a B3c business component, so it is a ReactNode slot here — the
// shell must not import upward into business/.
//
// Responsive is a mode, not a media-query afterthought: `desktop` always shows
// the rail, `mobile` always shows the four bottom tabs, and `responsive`
// switches at `md`. Stories use the explicit modes so the shell's two shapes are
// reviewable without resizing Storybook.

import type { ReactNode } from "react";
import { FiLogOut, FiRefreshCw } from "react-icons/fi";
import { IconButton } from "../../basics/IconButton/IconButton.tsx";
import { UserChip, type UserChipProps } from "../../basics/UserChip/UserChip.tsx";
import { cn } from "../../../lib/cn.ts";
import { SideNav, type NavItem, type SideNavBrand } from "../SideNav/SideNav.tsx";

export type PageShellVariant = "responsive" | "desktop" | "mobile";

export interface PageShellProps {
  /** Shown in the topbar as the current location; the page's PageHeader owns the h1. */
  title: string;
  brand: SideNavBrand;
  navItems: NavItem[];
  activeNavId: string;
  onNavigate?: (id: string) => void;
  collapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  /** Slot for the B3c HealthChip; the shell never imports business/. */
  health?: ReactNode;
  /** Rendered with UserChip, including the real admin_role. */
  user?: UserChipProps;
  onRefresh?: () => void;
  onLogout?: () => void;
  /** Extra topbar actions, e.g. a page-level mode switch. */
  actions?: ReactNode;
  mobileNavItems?: NavItem[];
  variant?: PageShellVariant;
  children: ReactNode;
  className?: string;
}

export function PageShell({
  title,
  brand,
  navItems,
  activeNavId,
  onNavigate,
  collapsed = false,
  onCollapsedChange,
  health,
  user,
  onRefresh,
  onLogout,
  actions,
  mobileNavItems,
  variant = "responsive",
  children,
  className,
}: PageShellProps) {
  const showRail = variant !== "mobile";
  const showTabs = variant !== "desktop";

  return (
    <div
      data-variant={variant}
      className={cn("bg-neutral-bg-layout text-neutral-text-primary flex min-h-screen", className)}
    >
      <a
        href="#main-content"
        className="focus:bg-neutral-bg-container focus:text-primary-6 focus:outline-primary-6 sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-sm focus:px-3 focus:py-2 focus:font-sans focus:text-sm focus:outline-2"
      >
        跳到主要内容
      </a>

      {showRail ? (
        <div
          className={cn(
            "sticky top-0 z-20 h-screen shrink-0",
            variant === "responsive" && "hidden md:block",
          )}
        >
          <SideNav
            brand={brand}
            items={navItems}
            activeId={activeNavId}
            onNavigate={onNavigate}
            collapsed={collapsed}
            onCollapsedChange={onCollapsedChange}
          />
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-neutral-border bg-neutral-bg-container sticky top-0 z-30 flex h-14 shrink-0 items-center gap-sm border-b px-md sm:h-16 sm:gap-md sm:px-lg">
          <p className="text-neutral-text-primary min-w-0 flex-1 truncate font-sans text-sm font-medium">
            {title}
          </p>

          {health ? <div className="hidden items-center lg:flex">{health}</div> : null}

          {actions ? <div className="flex shrink-0 items-center gap-sm">{actions}</div> : null}

          {onRefresh ? (
            <IconButton
              label="刷新数据"
              icon={<FiRefreshCw aria-hidden />}
              size="sm"
              onClick={onRefresh}
            />
          ) : null}

          {user ? (
            <div className="ml-1 flex shrink-0 items-center gap-1">
              <span className="hidden sm:inline-flex">
                <UserChip email={user.email} role={user.role} />
              </span>
              <span className="sm:hidden">
                <UserChip email={user.email} role={user.role} variant="compact" />
              </span>

              {onLogout ? (
                <IconButton
                  label="退出登录"
                  icon={<FiLogOut aria-hidden />}
                  size="sm"
                  onClick={onLogout}
                />
              ) : null}
            </div>
          ) : null}
        </header>

        <main
          id="main-content"
          // A skip link must be able to move focus here, not only scroll.
          tabIndex={-1}
          className={cn(
            "min-w-0 flex-1 px-md py-md sm:px-lg sm:py-lg lg:px-xl",
            showTabs && "pb-24 md:pb-lg",
          )}
        >
          {children}
        </main>

        {showTabs ? (
          <div
            className={cn("fixed inset-x-0 bottom-0 z-30", variant === "responsive" && "md:hidden")}
          >
            <SideNav
              variant="mobile"
              brand={brand}
              items={navItems}
              mobileItems={mobileNavItems}
              activeId={activeNavId}
              onNavigate={onNavigate}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
