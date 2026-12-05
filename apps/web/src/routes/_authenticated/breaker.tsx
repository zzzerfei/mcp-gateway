import { createFileRoute } from "@tanstack/react-router";
import { PlaceholderPage } from "../../pages/placeholder/PlaceholderPage.tsx";

export const Route = createFileRoute("/_authenticated/breaker")({
  component: () => (
    <PlaceholderPage
      title="熔断事件"
      breadcrumb="OBSERVABILITY / BREAKERS"
      description="三态熔断、连续失败与最近恢复事件。"
      batch="B5"
    />
  ),
});
