import { createFileRoute } from "@tanstack/react-router";
import { PlaceholderPage } from "../../pages/placeholder/PlaceholderPage.tsx";

export const Route = createFileRoute("/_authenticated/upstreams")({
  component: () => (
    <PlaceholderPage
      title="上游服务"
      breadcrumb="REGISTRY / UPSTREAMS"
      description="注册 HTTP 上游、查看连通性与工具快照。"
      batch="B4b"
    />
  ),
});
