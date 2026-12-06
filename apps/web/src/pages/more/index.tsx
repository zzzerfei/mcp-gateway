// More page connector: routing + theme state, no data fetching.

import { useNavigate } from "@tanstack/react-router";
import { useTheme } from "../../components/basics/ThemeSwitch/theme.ts";
import { GATEWAY_NAV_ITEMS, type GatewayPath } from "../../config/navigation.tsx";
import { MorePage } from "./MorePage.tsx";

const MOBILE_TAB_IDS = new Set(["dashboard", "tools", "permissions"]);

export function MorePageConnector() {
  const navigate = useNavigate();
  const { choice, setChoice } = useTheme();
  const items = GATEWAY_NAV_ITEMS.filter((item) => !MOBILE_TAB_IDS.has(item.id));

  return (
    <MorePage
      items={items}
      onNavigate={(path: GatewayPath) => void navigate({ href: path })}
      themeChoice={choice}
      onThemeChange={setChoice}
    />
  );
}
