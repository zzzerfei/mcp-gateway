// Tool-console page: layout + the capability gate. The module owns the query
// and mutation; this file must stay free of fetching.

import { can, isAdminRole } from "@app/shared";
import { useNavigate } from "@tanstack/react-router";
import type { SessionUser } from "../../api/types.ts";
import { ForbiddenState } from "../../components/composites/ForbiddenState/ForbiddenState.tsx";
import { PageHeader } from "../../components/composites/PageHeader/PageHeader.tsx";
import { ToolConsoleConnector } from "./tool-console/index.tsx";

export interface ToolConsolePageProps {
  session: SessionUser;
}

export function ToolConsolePage({ session }: ToolConsolePageProps) {
  const navigate = useNavigate();
  const role = isAdminRole(session.adminRole) ? session.adminRole : "viewer";
  const canCall = can(role, "tools:call");

  const header = (
    <PageHeader
      title="工具调用"
      breadcrumb="REGISTRY / TOOL CALL"
      description="在控制台调用已连接上游的工具；请求仍走网关的 RBAC、限流、熔断、并发与审计。"
    />
  );

  if (!canCall) {
    return (
      <div className="flex flex-col gap-lg">
        {header}
        <ForbiddenState
          description="只有 owner / admin 能在控制台调用工具。查看者仍可在工具目录查看工具定义；直接访问 /tool-console 会被服务端拒绝。"
          onBack={() => void navigate({ href: "/" })}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-lg">
      {header}
      <ToolConsoleConnector canCall={canCall} />
    </div>
  );
}
