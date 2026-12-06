// Users page: layout + the 403 boundary.
//
// `users:read` is admin-only in the shared matrix, so a viewer who types
// /users directly gets ForbiddenState rather than an empty list or a white
// screen. The connector below is only mounted when the capability passes; the
// server still enforces it, this is the UI half of the same decision.

import { can, isAdminRole } from "@app/shared";
import { useNavigate } from "@tanstack/react-router";
import type { SessionUser } from "../../api/types.ts";
import { Tag } from "../../components/basics/Tag/Tag.tsx";
import { ForbiddenState } from "../../components/composites/ForbiddenState/ForbiddenState.tsx";
import { PageHeader } from "../../components/composites/PageHeader/PageHeader.tsx";
import { UserDirectoryConnector } from "./user-directory/index.tsx";

export interface UsersPageProps {
  session: SessionUser;
}

export function UsersPage({ session }: UsersPageProps) {
  const navigate = useNavigate();
  const role = isAdminRole(session.adminRole) ? session.adminRole : "viewer";

  const header = (
    <PageHeader
      title="用户"
      breadcrumb="ACCESS / USERS"
      description="邮箱邀请 · 控制面角色 · 数据面默认角色；管理员只读。"
      actions={
        role === "admin" ? (
          <Tag variant="readonly" size="sm">
            治理区只读
          </Tag>
        ) : undefined
      }
    />
  );

  if (!can(role, "users:read")) {
    return (
      <div className="flex flex-col gap-lg">
        {header}
        <ForbiddenState
          description="查看者不能访问用户管理。直接访问 /users 会被服务端拒绝；侧栏也不会出现这个入口。"
          onBack={() => void navigate({ href: "/" })}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-lg">
      {header}
      <UserDirectoryConnector session={session} role={role} />
    </div>
  );
}
