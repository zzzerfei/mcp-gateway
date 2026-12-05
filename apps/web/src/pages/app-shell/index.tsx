// The authenticated app shell connector.
//
// PageShell is the presentation (B3b, frozen); this file supplies everything
// that needs data or routing: the real navigation config, the session-driven
// user chip, the live health chip, logout and refresh. A layout is allowed to
// fetch — the "pages don't fetch" rule applies to page composition, and this is
// the one place every protected page shares.

import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { useLogout } from "../../api/auth.ts";
import { useHealth } from "../../api/health.ts";
import { useTools } from "../../api/tools.ts";
import type { SessionUser } from "../../api/types.ts";
import { ThemeSwitch } from "../../components/basics/ThemeSwitch/ThemeSwitch.tsx";
import { useTheme } from "../../components/basics/ThemeSwitch/theme.ts";
import type { AdminRole } from "../../components/basics/UserChip/UserChip.tsx";
import { HealthChip } from "../../components/business/HealthChip/HealthChip.tsx";
import { PageShell } from "../../components/composites/PageShell/PageShell.tsx";
import {
  GATEWAY_BRAND,
  GATEWAY_MOBILE_ITEMS,
  GATEWAY_NAV_ITEMS,
  MORE_PATH,
  navItemForPath,
} from "../../config/navigation.tsx";

export interface AppLayoutProps {
  session: SessionUser;
  children: ReactNode;
}

function toAdminRole(value: string): AdminRole {
  return value === "owner" || value === "admin" || value === "viewer" ? value : "viewer";
}

export function AppLayout({ session, children }: AppLayoutProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [collapsed, setCollapsed] = useState(false);
  const { choice, setChoice } = useTheme();

  const health = useHealth();
  const tools = useTools();
  const logout = useLogout();

  const current = navItemForPath(pathname);
  const title = pathname === MORE_PATH ? "更多" : (current?.label ?? GATEWAY_BRAND.name);

  const handleNavigate = (id: string) => {
    if (id === "more") {
      void navigate({ href: MORE_PATH });
      return;
    }
    const item = GATEWAY_NAV_ITEMS.find((entry) => entry.id === id);
    if (item) void navigate({ href: item.path });
  };

  const handleLogout = () => {
    logout.mutate(undefined, {
      onSettled: () => {
        void navigate({ href: "/login", replace: true });
      },
    });
  };

  const healthChip = health.isSuccess ? (
    <HealthChip status="healthy" toolCount={tools.data?.length} />
  ) : health.isError ? (
    <HealthChip status="unreachable" />
  ) : null;

  return (
    <PageShell
      title={title}
      brand={GATEWAY_BRAND}
      navItems={GATEWAY_NAV_ITEMS}
      activeNavId={current?.id ?? (pathname === MORE_PATH ? "more" : "")}
      onNavigate={handleNavigate}
      collapsed={collapsed}
      onCollapsedChange={setCollapsed}
      health={healthChip}
      user={{ email: session.email, role: toAdminRole(session.adminRole) }}
      onRefresh={() => void queryClient.invalidateQueries()}
      onLogout={handleLogout}
      actions={
        // The topbar collapses on narrow screens; the "更多" page carries the
        // switch for mobile so the three-state choice stays reachable.
        <span className="hidden sm:inline-flex">
          <ThemeSwitch value={choice} onChange={setChoice} />
        </span>
      }
      mobileNavItems={GATEWAY_MOBILE_ITEMS}
      variant="responsive"
    >
      {children}
    </PageShell>
  );
}
