import { createFileRoute } from "@tanstack/react-router";
import { PlaceholderPage } from "../../pages/placeholder/PlaceholderPage.tsx";

export const Route = createFileRoute("/_authenticated/changes")({
  component: () => (
    <PlaceholderPage
      title="变更记录"
      breadcrumb="AUDIT / CHANGES"
      description="写操作的 before/after 留痕与一键回滚。"
      batch="B5"
    />
  ),
});
