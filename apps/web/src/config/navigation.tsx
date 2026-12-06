// The console's navigation, shared by the desktop rail, the mobile tabs and the
// router. This is production config, not story data — the B3 stories re-export
// it from mocks/navigation.tsx so the fixture and the app cannot drift.
//
// Wireframe S2 defines the ten Chinese destinations and their order; wireframe
// S6 defines the four mobile tabs (the fourth is "更多", a real route that
// lists the remaining six).

import {
  FiBarChart2,
  FiClock,
  FiDatabase,
  FiGrid,
  FiKey,
  FiList,
  FiMenu,
  FiServer,
  FiShield,
  FiTool,
  FiZap,
} from "react-icons/fi";
import type { NavItem, SideNavBrand } from "../components/composites/SideNav/SideNav.tsx";

/** Every route that appears in the navigation. */
export type GatewayPath =
  | "/"
  | "/upstreams"
  | "/tools"
  | "/permissions"
  | "/keys"
  | "/audit"
  | "/changes"
  | "/reports"
  | "/breaker"
  | "/backups";

export interface GatewayNavItem extends NavItem {
  path: GatewayPath;
}

export const GATEWAY_BRAND: SideNavBrand = {
  name: "MCP 网关",
  tagline: "治理控制台 v2.0",
  mark: "M",
};

// Order and labels come from wireframe S2. Icons are decorative; SideNav wraps
// them with aria-hidden and the button's text carries the accessible name.
export const GATEWAY_NAV_ITEMS: GatewayNavItem[] = [
  { id: "dashboard", label: "仪表盘", path: "/", icon: <FiGrid /> },
  { id: "upstreams", label: "上游服务", path: "/upstreams", icon: <FiServer /> },
  { id: "tools", label: "工具目录", path: "/tools", icon: <FiTool /> },
  { id: "permissions", label: "权限矩阵", path: "/permissions", icon: <FiShield /> },
  { id: "keys", label: "API Key", path: "/keys", icon: <FiKey /> },
  { id: "audit", label: "审计日志", path: "/audit", icon: <FiList /> },
  { id: "changes", label: "变更记录", path: "/changes", icon: <FiClock /> },
  { id: "reports", label: "数据报表", path: "/reports", icon: <FiBarChart2 /> },
  { id: "breaker", label: "熔断事件", path: "/breaker", icon: <FiZap /> },
  { id: "backups", label: "数据库备份", path: "/backups", icon: <FiDatabase /> },
];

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
