// Story fixtures for the app shell.
//
// The shell components stay product-agnostic: brand, navigation and user all
// arrive as props (see DESIGN.md, composites/PageShell). The real navigation
// lives in src/config/navigation.tsx; the stories re-export it rather than
// keeping a second copy that would drift from the routes.

import type { UserChipProps } from "../components/basics/UserChip/UserChip.tsx";
import { navZonesForRole, visibleNavItems } from "../config/navigation.tsx";

export {
  GATEWAY_BRAND,
  GATEWAY_MOBILE_ITEMS,
  GATEWAY_NAV_ITEMS,
} from "../config/navigation.tsx";

/** Owner: both zones writable, all eleven entries. */
export const GATEWAY_OWNER_ZONES = navZonesForRole("owner");

/** Admin: runtime writable, governance read-only; 用户 is visible. */
export const GATEWAY_NAV_ZONES = navZonesForRole("admin");

/** Viewer: both zones read-only and no 用户 entry. */
export const GATEWAY_VIEWER_NAV_ZONES = navZonesForRole("viewer");

export const GATEWAY_VIEWER_NAV_ITEMS = visibleNavItems("viewer");

export const GATEWAY_OWNER_USER: UserChipProps = {
  email: "owner@example.com",
  role: "owner",
};

export const GATEWAY_USER: UserChipProps = {
  email: "admin@example.com",
  role: "admin",
};

export const GATEWAY_VIEWER_USER: UserChipProps = {
  email: "viewer@example.com",
  role: "viewer",
};
