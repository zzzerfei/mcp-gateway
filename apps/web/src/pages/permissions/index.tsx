// Permissions page: layout only. The preview drawer is a sibling of the editor
// (rendered by the module connector), so it overlays this page rather than
// occupying a route — unsaved drafts survive opening and closing it.

import { PageHeader } from "../../components/composites/PageHeader/PageHeader.tsx";
import { PermissionEditorConnector } from "./permission-editor/index.tsx";

export function PermissionsPage() {
  return (
    <div className="flex flex-col gap-lg">
      <PageHeader
        title="权限矩阵"
        breadcrumb="ACCESS CONTROL / RBAC"
        description="RBAC 通配符：首条命中 · deny 组前置 · 无命中即拒绝。改规则前先看影响面，改错可一键回滚。"
      />
      <PermissionEditorConnector />
    </div>
  );
}
