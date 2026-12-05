import { createFileRoute } from "@tanstack/react-router";
import { PlaceholderPage } from "../../pages/placeholder/PlaceholderPage.tsx";

export const Route = createFileRoute("/_authenticated/permissions")({
  component: () => (
    <PlaceholderPage
      title="权限矩阵"
      breadcrumb="ACCESS CONTROL / RBAC"
      description="RBAC 通配符：首条命中 · deny 组前置 · 无命中即拒绝。"
      batch="B4b"
    />
  ),
});
