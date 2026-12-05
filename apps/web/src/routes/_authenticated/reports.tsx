import { createFileRoute } from "@tanstack/react-router";
import { PlaceholderPage } from "../../pages/placeholder/PlaceholderPage.tsx";

export const Route = createFileRoute("/_authenticated/reports")({
  component: () => (
    <PlaceholderPage
      title="数据报表"
      breadcrumb="OBSERVABILITY / REPORTS"
      description="调用量、失败率、敏感触达与上游 P95。"
      batch="B5"
    />
  ),
});
