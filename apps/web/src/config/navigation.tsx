// The console's navigation, shared by the desktop rail, the mobile tabs and the
// router. This is production config, not story data — the stories re-export it
// from mocks/navigation.tsx so the fixture and the app cannot drift.
//
// DESIGN.md §6 defines the two zones and their order:
//   运行 (runtime)    仪表盘 / 上游服务 / 工具目录 / 工具调用 / API Key / 审计日志
//   治理 (governance) 权限矩阵 / 用户 / 变更记录 / 数据报表 / 熔断事件 / 数据库备份
// That is twelve entries; 用户 is absent for a viewer because `users:read` is
// admin-only, and 工具调用 is absent because `tools:call` is runtime-admin.
// Every entry names the capability the route enforces, and `navZonesForRole`
// asks the shared `can()` — the same function the server guard uses, so a
// missing button and a 403 cannot disagree.

import { type AdminAction, type AdminRole, can } from "@app/shared";
import {
  FiBarChart2,
  FiClock,
  FiDatabase,
  FiGrid,
  FiKey,
  FiList,
  FiMenu,
  FiPlay,
  FiServer,
  FiShield,
  FiTool,
  FiUsers,
  FiZap,
} from "react-icons/fi";
import type { NavItem, NavZone, SideNavBrand } from "../components/composites/SideNav/SideNav.tsx";

export type GatewayZoneId = "runtime" | "governance";

/** Every route that appears in the navigation. */
export type GatewayPath =
  | "/"
  | "/upstreams"
  | "/tools"
  | "/tool-console"
  | "/permissions"
  | "/users"
  | "/keys"
  | "/audit"
  | "/changes"
  | "/reports"
  | "/breaker"
  | "/backups";

export interface GatewayNavItem extends NavItem {
  path: GatewayPath;
  zone: GatewayZoneId;
  /** Capability the backend requires for this page's read. */
  action: AdminAction;
}

export interface GatewayNavZone extends NavZone {
  items: GatewayNavItem[];
}

export const GATEWAY_BRAND: SideNavBrand = {
  name: "MCP 网关",
  tagline: "治理控制台 v2.0",
  mark: "M",
};

export const ZONE_LABELS: Record<GatewayZoneId, string> = {
  runtime: "运行",
  governance: "治理",
};

// Icons are decorative; SideNav wraps them with aria-hidden and the button's
// text carries the accessible name.
export const GATEWAY_NAV_ITEMS: GatewayNavItem[] = [
  {
    id: "dashboard",
    label: "仪表盘",
    path: "/",
    zone: "runtime",
    action: "stats:read",
    icon: <FiGrid />,
  },
  {
    id: "upstreams",
    label: "上游服务",
    path: "/upstreams",
    zone: "runtime",
    action: "upstreams:read",
    icon: <FiServer />,
  },
  {
    id: "tools",
    label: "工具目录",
    path: "/tools",
    zone: "runtime",
    action: "tools:read",
    icon: <FiTool />,
  },
  {
    id: "tool-console",
    label: "工具调用",
    path: "/tool-console",
    zone: "runtime",
    action: "tools:call",
    icon: <FiPlay />,
  },
  {
    id: "keys",
    label: "API Key",
    path: "/keys",
    zone: "runtime",
    action: "keys:read",
    icon: <FiKey />,
  },
  {
    id: "audit",
    label: "审计日志",
    path: "/audit",
    zone: "runtime",
    action: "audit:read",
    icon: <FiList />,
  },
  {
    id: "permissions",
    label: "权限矩阵",
    path: "/permissions",
    zone: "governance",
    action: "rbac:read",
    icon: <FiShield />,
  },
  {
    id: "users",
    label: "用户",
    path: "/users",
    zone: "governance",
    action: "users:read",
    icon: <FiUsers />,
  },
  {
    id: "changes",
    label: "变更记录",
    path: "/changes",
    zone: "governance",
    action: "changes:read",
    icon: <FiClock />,
  },
  {
    id: "reports",
    label: "数据报表",
    path: "/reports",
    zone: "governance",
    action: "stats:read",
    icon: <FiBarChart2 />,
  },
  {
    id: "breaker",
    label: "熔断事件",
    path: "/breaker",
    zone: "governance",
    action: "breaker:read",
    icon: <FiZap />,
  },
  {
    id: "backups",
    label: "数据库备份",
    path: "/backups",
    zone: "governance",
    action: "backups:read",
    icon: <FiDatabase />,
  },
];

/** Items the current role may see, in design order. */
export function visibleNavItems(role: AdminRole): GatewayNavItem[] {
  return GATEWAY_NAV_ITEMS.filter((item) => can(role, item.action));
}

/**
 * The two-zone desktop rail. A zone is read-only when the actor lacks every
 * write capability in it — viewer: both zones; admin: governance; owner: none.
 */
export function navZonesForRole(role: AdminRole): GatewayNavZone[] {
  const visible = visibleNavItems(role);
  const zones: Array<{ id: GatewayZoneId; readOnly: boolean }> = [
    { id: "runtime", readOnly: role === "viewer" },
    { id: "governance", readOnly: role !== "owner" },
  ];

  return zones
    .map(({ id, readOnly }) => ({
      id,
      label: ZONE_LABELS[id],
      readOnly,
      items: visible.filter((item) => item.zone === id),
    }))
    .filter((zone) => zone.items.length > 0);
}

/** Wireframe S6: 总览 / 工具 / 权限 / 更多. */
export const GATEWAY_MOBILE_ITEMS: NavItem[] = [
  { id: "dashboard", label: "总览", icon: <FiGrid /> },
  { id: "tools", label: "工具", icon: <FiTool /> },
  { id: "permissions", label: "权限", icon: <FiShield /> },
  { id: "more", label: "更多", icon: <FiMenu /> },
];

/** The utility route behind the mobile "更多" tab. */
export const MORE_PATH = "/more";

/** Longest-prefix match, so nested routes keep their section highlighted. */
export function navItemForPath(pathname: string): GatewayNavItem | undefined {
  if (pathname === "/") return GATEWAY_NAV_ITEMS[0];

  let match: GatewayNavItem | undefined;
  for (const item of GATEWAY_NAV_ITEMS) {
    if (pathname === item.path || pathname.startsWith(`${item.path}/`)) {
      if (!match || item.path.length > match.path.length) match = item;
    }
  }
  return match;
}
