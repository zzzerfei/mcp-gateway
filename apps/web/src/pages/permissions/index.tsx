// Permissions page: layout only. The preview drawer is a sibling of the editor
// (rendered by the module connector), so it overlays this page rather than
// occupying a route — unsaved drafts survive opening and closing it.
//
// Role gating (DESIGN.md §6): owner saves/previews/rolls back and manages
// custom roles; admin keeps read + preview; viewer is read-only. The badge in
// the header makes the admin's governance read-only state visible on the page,
// not only in the rail.

import { isAdminRole } from "@app/shared";
import type { ControlRole, SessionUser } from "../../api/types.ts";
import { Tag } from "../../components/basics/Tag/Tag.tsx";
import { PageHeader } from "../../components/composites/PageHeader/PageHeader.tsx";
import { PermissionEditorConnector } from "./permission-editor/index.tsx";

export interface PermissionsPageProps {
  session: SessionUser;
}

export function PermissionsPage({ session }: PermissionsPageProps) {
  const role: ControlRole = isAdminRole(session.adminRole) ? session.adminRole : "viewer";

  return (
    <div className="flex flex-col gap-lg">
      <PageHeader
        title="权限矩阵"
        breadcrumb="ACCESS CONTROL / RBAC"
        description="RBAC 通配符：首条命中 · deny 组前置 · 无命中即拒绝。改规则前先看影响面，改错可一键回滚。"
        actions={
          role === "owner" ? undefined : (
            <Tag variant="readonly" size="sm">
              {role === "admin" ? "治理区只读" : "只读"}
            </Tag>
          )
        }
      />
      <PermissionEditorConnector role={role} />
    </div>
  );
}
