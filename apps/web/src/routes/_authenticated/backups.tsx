import { createFileRoute } from "@tanstack/react-router";
import { PlaceholderPage } from "../../pages/placeholder/PlaceholderPage.tsx";

export const Route = createFileRoute("/_authenticated/backups")({
  component: () => (
    <PlaceholderPage
      title="数据库备份"
      breadcrumb="OPERATIONS / BACKUPS"
      description="手动备份与历史；不承诺自动 cron。"
      batch="B5"
    />
  ),
});
