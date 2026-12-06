// Story fixtures for the app shell.
//
// The shell components stay product-agnostic: brand, navigation and user all
// arrive as props (see DESIGN.md, composites/PageShell). B4 moved the real
// navigation into src/config/navigation.tsx; the stories re-export it rather
// than keeping a second copy that would drift from the routes.

import type { UserChipProps } from "../components/basics/UserChip/UserChip.tsx";

export {
  GATEWAY_BRAND,
  GATEWAY_MOBILE_ITEMS,
  GATEWAY_NAV_ITEMS,
} from "../config/navigation.tsx";

export const GATEWAY_USER: UserChipProps = {
  email: "admin@example.com",
  role: "admin",
};
