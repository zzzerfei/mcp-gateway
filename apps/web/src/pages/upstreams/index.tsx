// Upstreams page: layout only. The module owns its query and mutations.

import { can, isAdminRole } from "@app/shared";
import type { SessionUser } from "../../api/types.ts";
import { PageHeader } from "../../components/composites/PageHeader/PageHeader.tsx";
import { UpstreamListConnector } from "./upstream-list/index.tsx";

export interface UpstreamsPageProps {
  session: SessionUser;
}

export function UpstreamsPage({ session }: UpstreamsPageProps) {
  const role = isAdminRole(session.adminRole) ? session.adminRole : "viewer";

  return (
    <div className="flex flex-col gap-lg">
      <PageHeader
        title="上游服务"
        breadcrumb="REGISTRY / UPSTREAMS"
        description="聚合的 MCP Server 来源，仅支持 HTTP 传输。注册或刷新会立即拉取 tools/list；健康度取自后台探测。"
      />
      <UpstreamListConnector canWrite={can(role, "upstreams:write")} />
    </div>
  );
}
