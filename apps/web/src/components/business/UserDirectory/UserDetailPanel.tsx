// Business layer — the detail half of UserDirectory.
//
// Layer contract: may know control-plane roles, account kinds and statuses;
// must NOT fetch. Saving/deactivation are callbacks returning an inline error,
// which is what lets the last-owner 409 stay attached to the form instead of
// disappearing into a toast.
//
// Wireframe S3: role/status edits sit in a right-aligned label column, the
// footer carries 保存 + 停用, and the destructive confirm gives cancel and stop
// equal weight (DESIGN.md §3). Admin/viewer see the same fields as plain boxes:
// read-only is expressed by the absence of controls, not a disabled-looking
// copy that invites a click.

import { type ReactNode, useState } from "react";
import { FiLock } from "react-icons/fi";
import type { ControlRole, UserKind, UserStatus } from "../../../api/types.ts";
import { Button } from "../../basics/Button/Button.tsx";
import { Select } from "../../basics/Select/Select.tsx";
import { Tag } from "../../basics/Tag/Tag.tsx";
import { Tooltip } from "../../basics/Tooltip/Tooltip.tsx";
import { ConfirmDialog } from "../../composites/ConfirmDialog/ConfirmDialog.tsx";
import { ErrorBanner } from "../../composites/ErrorBanner/ErrorBanner.tsx";
import type { UserDirectoryVariant, UserDirectoryUser } from "./filter.ts";
import { RoleBadge } from "../RoleBadge/RoleBadge.tsx";

const CONTROL_ROLE_OPTIONS: Array<{ value: ControlRole; label: string }> = [
  { value: "owner", label: "所有者" },
  { value: "admin", label: "管理员" },
  { value: "viewer", label: "查看者" },
];

const KIND_LABEL: Record<UserKind, string> = {
  human: "人员",
  service: "服务账号",
};

const STATUS_LABEL: Record<UserStatus, string> = {
  active: "启用",
  disabled: "已停用",
};

export interface UserPatch {
  adminRole?: ControlRole;
  toolRole?: string;
  status?: UserStatus;
}

export interface UserDetailPanelProps {
  user: UserDirectoryUser;
  variant: UserDirectoryVariant;
  /** Data-plane roles from GET /api/roles. */
  roleOptions: Array<{ value: string; label: string }>;
  onSave?: (id: number, patch: UserPatch) => Promise<string | null>;
}

function FieldRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[104px_minmax(0,1fr)] sm:items-center sm:gap-md">
      <span className="text-neutral-text-secondary font-sans text-sm sm:text-right">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function ReadonlyValue({ children, mono }: { children: ReactNode; mono?: boolean }) {
  return (
    <span
      className={[
        "border-neutral-border bg-neutral-bg-container flex h-10 min-w-0 items-center rounded-sm border px-3 text-sm",
        mono ? "text-neutral-text-primary font-mono" : "text-neutral-text-primary font-sans",
      ].join(" ")}
    >
      {children}
    </span>
  );
}

export function UserDetailPanel({ user, variant, roleOptions, onSave }: UserDetailPanelProps) {
  const editable = variant === "owner" && Boolean(onSave);
  const [adminRole, setAdminRole] = useState<ControlRole>(user.adminRole);
  const [toolRole, setToolRole] = useState(user.toolRole);
  const [saving, setSaving] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  const dirty = adminRole !== user.adminRole || toolRole !== user.toolRole;

  const save = async () => {
    if (!onSave || !dirty) return;
    setSaving(true);
    setError(null);
    const failure = await onSave(user.id, { adminRole, toolRole });
    setSaving(false);
    if (failure) setError(failure);
  };

  const changeStatus = async (status: UserStatus) => {
    if (!onSave) return;
    setStatusSaving(true);
    setConfirmError(null);
    const failure = await onSave(user.id, { status });
    setStatusSaving(false);
    if (failure) {
      setConfirmError(failure);
      return;
    }
    setConfirmOpen(false);
  };

  return (
    <section
      aria-label={`用户详情 ${user.email}`}
      className="border-neutral-border bg-neutral-bg-container flex min-w-0 flex-col rounded-md border p-lg"
    >
      <header className="flex flex-col gap-1 pb-md">
        <div className="flex min-w-0 items-center gap-2">
          {/* Hover shows the full address; the heading itself carries the full
              text, so keyboard users are not losing information. */}
          <Tooltip content={user.email}>
            <h2 className="text-neutral-text-primary min-w-0 truncate font-mono text-base font-medium">
              {user.email}
            </h2>
          </Tooltip>
          {user.isDemo ? (
            <Tag variant="info" size="sm">
              演示
            </Tag>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <RoleBadge roleName={user.adminRole} size="sm" />
          <Tag variant="outline" size="sm">
            {KIND_LABEL[user.kind]}
          </Tag>
          <Tag variant={user.status === "active" ? "success" : "neutral"} size="sm">
            {STATUS_LABEL[user.status]}
          </Tag>
        </div>
      </header>

      <div className="flex flex-col gap-sm">
        <FieldRow label="控制面角色">
          {editable ? (
            <Select
              aria-label="控制面角色"
              options={CONTROL_ROLE_OPTIONS}
              value={adminRole}
              onValueChange={(value) => setAdminRole(value as ControlRole)}
            />
          ) : (
            <ReadonlyValue>
              <RoleBadge roleName={user.adminRole} />
            </ReadonlyValue>
          )}
        </FieldRow>

        {editable ? (
          <FieldRow label="数据面默认角色">
            <Select
              aria-label="数据面默认角色"
              options={roleOptions}
              value={toolRole}
              onValueChange={setToolRole}
            />
          </FieldRow>
        ) : (
          <FieldRow label="数据面默认角色">
            <ReadonlyValue mono>{user.toolRole}</ReadonlyValue>
          </FieldRow>
        )}

        <FieldRow label="类型">
          <ReadonlyValue>{KIND_LABEL[user.kind]}</ReadonlyValue>
        </FieldRow>

        <FieldRow label="状态">
          <ReadonlyValue>{STATUS_LABEL[user.status]}</ReadonlyValue>
        </FieldRow>
      </div>

      {error ? (
        <div className="pt-md">
          <ErrorBanner message={error} />
        </div>
      ) : null}

      {editable && onSave ? (
        <footer className="border-neutral-divider mt-md flex flex-wrap items-center gap-2 border-t pt-md">
          <Button size="sm" onClick={() => void save()} loading={saving} disabled={!dirty}>
            保存
          </Button>
          {user.status === "active" ? (
            <Button
              size="sm"
              variant="quiet-danger"
              loading={statusSaving}
              onClick={() => {
                setConfirmError(null);
                setConfirmOpen(true);
              }}
            >
              停用
            </Button>
          ) : (
            <Button
              size="sm"
              variant="secondary"
              loading={statusSaving}
              onClick={() => void changeStatus("active")}
            >
              启用
            </Button>
          )}
        </footer>
      ) : null}

      {!editable ? (
        <div className="border-neutral-divider mt-md flex flex-wrap items-center gap-2 border-t pt-md">
          <Tag variant="readonly" size="sm">
            治理区只读
          </Tag>
          <p className="text-neutral-text-secondary font-sans text-xs">
            管理员只能查看用户，不能邀请、改角色或停用。
          </p>
        </div>
      ) : null}

      {editable ? (
        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title="停用用户？"
          description={`${user.email} 将无法登录，其所有 API Key 立即失效；审计与变更记录保留。`}
          tone="danger"
          confirmLabel="停用"
          cancelLabel="取消"
          loading={statusSaving}
          error={confirmError}
          onConfirm={() => void changeStatus("disabled")}
          onCancel={() => setConfirmOpen(false)}
        >
          <p className="text-neutral-text-secondary flex items-start gap-2 font-sans text-xs">
            <FiLock aria-hidden className="mt-0.5 shrink-0" />
            停用不删除账号；需要恢复时在同一位置点「启用」。
          </p>
        </ConfirmDialog>
      ) : null}
    </section>
  );
}
