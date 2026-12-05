import { createFileRoute } from "@tanstack/react-router";
import { PlaceholderPage } from "../../pages/placeholder/PlaceholderPage.tsx";

export const Route = createFileRoute("/_authenticated/tools")({
  component: () => (
    <PlaceholderPage
      title="工具目录"
      breadcrumb="REGISTRY / TOOLS"
      description="按上游分组的工具、影响徽章与上下线。"
      batch="B4b"
    />
  ),
});
