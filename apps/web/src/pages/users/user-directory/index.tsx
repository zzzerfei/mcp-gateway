// Users connector — the page's only fetch point.
//
// The presentation owns filtering (pure logic in filter.ts) and the draft edit
// fields; this file owns the queries, the mutations and the mapping from the
// API's UserDto to the directory row. A 409 on PATCH is the last-owner guard;
// it is shown on the detail form, not as a toast, because the operator is
// looking at the control that caused it.

import { useEffect, useMemo, useState } from "react";
import { ApiRequestError } from "../../../api/client.ts";
import { useRoles } from "../../../api/permissions.ts";
import { useUsers, useInviteUser, useUpdateUser } from "../../../api/users.ts";
import type { ControlRole, SessionUser } from "../../../api/types.ts";
import { Toast } from "../../../components/composites/Toast/Toast.tsx";
import { useToasts } from "../../../components/composites/Toast/useToasts.ts";
import {
  InviteUserDrawer,
  type InviteUserInput,
} from "../../../components/business/InviteUserDrawer/InviteUserDrawer.tsx";
import {
  EMPTY_USER_FILTERS,
  type UserDirectoryFilters,
} from "../../../components/business/UserDirectory/filter.ts";
import { UserDirectory } from "../../../components/business/UserDirectory/UserDirectory.tsx";
import type { UserPatch } from "../../../components/business/UserDirectory/UserDetailPanel.tsx";

export interface UserDirectoryConnectorProps {
  session: SessionUser;
  role: ControlRole;
}

function errorText(error: unknown): string {
  return error instanceof ApiRequestError || error instanceof Error
    ? error.message
    : "请求失败，请稍后重试";
}

function mutationError(error: unknown, conflictMessage: string): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 409) return conflictMessage;
    if (error.status === 403) return "无权限执行此操作（403）";
  }
  return errorText(error);
}

export function UserDirectoryConnector({ session, role }: UserDirectoryConnectorProps) {
  const users = useUsers();
  const roles = useRoles();
  const inviteUser = useInviteUser();
  const updateUser = useUpdateUser();
  const toasts = useToasts();

  const [filters, setFilters] = useState<UserDirectoryFilters>(EMPTY_USER_FILTERS);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteSaving, setInviteSaving] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);

  const roleOptions = useMemo(
    () => (roles.data ?? []).map((entry) => ({ value: entry.name, label: entry.name })),
    [roles.data],
  );

  // The first row is selected once the list lands; afterwards selection is the
  // operator's, and a refresh must not jump them to a different user.
  useEffect(() => {
    if (selectedId !== null) return;
    const first = users.data?.[0];
    if (first) setSelectedId(first.id);
  }, [selectedId, users.data]);

  const openInvite = () => {
    setInviteError(null);
    setInviteOpen(true);
  };

  const invite = async (input: InviteUserInput) => {
    setInviteSaving(true);
    setInviteError(null);
    try {
      const created = await inviteUser.mutateAsync(input);
      setInviteOpen(false);
      setSelectedId(created.id);
      toasts.show("success", `已邀请 ${created.email}`);
    } catch (cause) {
      setInviteError(mutationError(cause, "该邮箱已存在"));
    } finally {
      setInviteSaving(false);
    }
  };

  const save = async (id: number, patch: UserPatch): Promise<string | null> => {
    try {
      const updated = await updateUser.mutateAsync({ id, patch });
      setSelectedId(updated.id);
      if (patch.status === "disabled") {
        toasts.show("success", `已停用 ${updated.email}；该用户的 Key 立即失效`);
      } else if (patch.status === "active") {
        toasts.show("success", `已启用 ${updated.email}`);
      } else {
        toasts.show("success", `已保存 ${updated.email} 的角色配置`);
      }
      return null;
    } catch (cause) {
      return mutationError(cause, "不能降级或停用最后一个所有者（409）");
    }
  };

  return (
    <>
      <UserDirectory
        users={users.data ?? []}
        loading={users.isPending}
        error={users.error ? errorText(users.error) : null}
        onRetry={() => {
          void users.refetch();
          void roles.refetch();
        }}
        selectedUserId={selectedId}
        onSelectUser={setSelectedId}
        filters={filters}
        onFiltersChange={setFilters}
        variant={role === "owner" ? "owner" : "admin"}
        roleOptions={roleOptions}
        onInvite={role === "owner" ? openInvite : undefined}
        onSave={role === "owner" ? save : undefined}
      />

      {role === "owner" ? (
        <InviteUserDrawer
          open={inviteOpen}
          onOpenChange={setInviteOpen}
          roleOptions={roleOptions}
          initialToolRole={session.toolRole}
          saving={inviteSaving}
          error={inviteError}
          onSubmit={(input) => void invite(input)}
        />
      ) : null}

      <Toast messages={toasts.messages} onDismiss={toasts.dismiss} />
    </>
  );
}
