// More page connector: routing + role filtering, no data fetching.

import { isAdminRole } from "@app/shared";
import { useNavigate } from "@tanstack/react-router";
import type { SessionUser } from "../../api/types.ts";
import { useTheme } from "../../components/basics/ThemeSwitch/theme.ts";
import { type GatewayNavItem, navZonesForRole } from "../../config/navigation.tsx";
import { MorePage } from "./MorePage.tsx";

export interface MorePageConnectorProps {
  session: SessionUser;
}

export function MorePageConnector({ session }: MorePageConnectorProps) {
  const navigate = useNavigate();
  const { choice, setChoice } = useTheme();
  const role = isAdminRole(session.adminRole) ? session.adminRole : "viewer";

  // The two zones are shown in full, matching wireframe S6: the mobile rail is
  // the same information architecture, not a reduced copy of it.
  const zones = navZonesForRole(role);

  return (
    <MorePage
      zones={zones}
      onNavigate={(path: GatewayNavItem["path"]) => void navigate({ href: path })}
      themeChoice={choice}
      onThemeChange={setChoice}
    />
  );
}
