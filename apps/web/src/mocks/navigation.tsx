// Story fixtures for the app shell.
//
// The shell components stay product-agnostic: brand, navigation and user all
// arrive as props (see DESIGN.md, composites/PageShell). This file is the
// product-shaped data the stories feed them, mirroring wireframe S2's sidebar
// and S6's four mobile tabs. B4 can lift this shape into its route-level config
// rather than importing story data into production code.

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
import type { UserChipProps } from "../components/basics/UserChip/UserChip.tsx";
import type { NavItem, SideNavBrand } from "../components/composites/SideNav/SideNav.tsx";

export const GATEWAY_BRAND: SideNavBrand = {
  name: "MCP 网关",
  tagline: "治理控制台 v2.0",
  mark: "M",
};

// Order and labels come from wireframe S2. Icons are decorative; SideNav wraps
// them with aria-hidden and the button's text carries the accessible name.
export const GATEWAY_NAV_ITEMS: NavItem[] = [
  { id: "dashboard", label: "仪表盘", icon: <FiGrid /> },
  { id: "upstreams", label: "上游服务", icon: <FiServer /> },
  { id: "tools", label: "工具目录", icon: <FiTool /> },
  { id: "permissions", label: "权限矩阵", icon: <FiShield /> },
  { id: "keys", label: "API Key", icon: <FiKey /> },
  { id: "audit", label: "审计日志", icon: <FiList /> },
  { id: "changes", label: "变更记录", icon: <FiClock /> },
  { id: "reports", label: "数据报表", icon: <FiBarChart2 /> },
  { id: "breaker", label: "熔断事件", icon: <FiZap /> },
  { id: "backups", label: "数据库备份", icon: <FiDatabase /> },
];

// Wireframe S6: 总览 / 工具 / 权限 / 更多. The fourth is a disclosure, not a
// route; the page that owns the shell decides what "更多" opens.
export const GATEWAY_MOBILE_ITEMS: NavItem[] = [
  { id: "dashboard", label: "总览", icon: <FiGrid /> },
  { id: "tools", label: "工具", icon: <FiTool /> },
  { id: "permissions", label: "权限", icon: <FiShield /> },
  { id: "more", label: "更多", icon: <FiMenu /> },
];

export const GATEWAY_USER: UserChipProps = {
  email: "admin@example.com",
  role: "admin",
};
