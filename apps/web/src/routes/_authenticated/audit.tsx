import { createFileRoute } from "@tanstack/react-router";
import { PlaceholderPage } from "../../pages/placeholder/PlaceholderPage.tsx";

export const Route = createFileRoute("/_authenticated/audit")({
  component: () => (
    <PlaceholderPage
      title="审计日志"
      breadcrumb="AUDIT / CALL LEDGER"
      description="按时间与工具检索调用台账，含敏感标记与影子拒绝。"
      batch="B4c"
    />
  ),
});
