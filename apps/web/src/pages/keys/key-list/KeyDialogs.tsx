// Issue / rotate / revoke dialogs for the Keys page.
//
// Split from KeysPanel.tsx to stay under the 500-line hard limit. Presentation
// only: open state, draft values, saving and errors all arrive as props; the
// connector owns the mutations and the one-time plaintext.

import type { RevokeReason } from "../../../api/keys.ts";
import { FormField } from "../../../components/basics/FormField/FormField.tsx";
import { Select } from "../../../components/basics/Select/Select.tsx";
import { TextInput } from "../../../components/basics/TextInput/TextInput.tsx";
import { ConfirmDialog } from "../../../components/composites/ConfirmDialog/ConfirmDialog.tsx";
import { FormModal } from "../../../components/composites/FormModal/FormModal.tsx";
import type { KeyRow } from "./map.ts";

export interface KeyDialogState {
  saving: boolean;
  error: string | null;
}

export const EXPIRY_OPTIONS = [
  { value: "30", label: "30 天" },
  { value: "90", label: "90 天" },
  { value: "180", label: "180 天" },
  { value: "never", label: "永不过期" },
];

const GRACE_OPTIONS = [
  { value: "0", label: "立即失效" },
  { value: "3600000", label: "1 小时" },
  { value: "86400000", label: "24 小时" },
];

const REVOKE_REASONS: Array<{ value: RevokeReason; label: string }> = [
  { value: "leave", label: "离职" },
  { value: "leak", label: "泄露" },
  { value: "rotate", label: "轮换" },
  { value: "other", label: "其他" },
];

export interface IssueKeyDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  name: string;
  onNameChange: (value: string) => void;
  toolRole: string;
  onToolRoleChange: (value: string) => void;
  expiry: string;
  onExpiryChange: (value: string) => void;
  roleOptions: Array<{ value: string; label: string }>;
  userId?: number;
  onUserIdChange: (userId: number) => void;
  userOptions?: Array<{ userId: number; email: string }>;
  dialog: KeyDialogState;
  onSubmit: () => void;
}

export function IssueKeyDialog({
  open,
  onOpenChange,
  name,
  onNameChange,
  toolRole,
  onToolRoleChange,
  expiry,
  onExpiryChange,
  roleOptions,
  userId,
  onUserIdChange,
  userOptions,
  dialog,
  onSubmit,
}: IssueKeyDialogProps) {
  const canChooseUser = Boolean(userOptions && userOptions.length > 0);

  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title="签发 API Key"
      description="明文只在签发后的这一次弹窗出现；服务端只存 SHA-256。"
      submitLabel="签发"
      saving={dialog.saving}
      error={dialog.error}
      onSubmit={onSubmit}
    >
      {canChooseUser && userOptions ? (
        <FormField
          label="绑定用户"
          required
          hint="Key 归属该用户；停用该用户会立即让这把 Key 失效。"
        >
          {(control) => (
            <Select
              {...control}
              aria-label="绑定用户"
              options={userOptions.map((user) => ({
                value: String(user.userId),
                label: user.email,
              }))}
              value={userId === undefined ? undefined : String(userId)}
              onValueChange={(value) => onUserIdChange(Number(value))}
              placeholder="请选择用户"
            />
          )}
        </FormField>
      ) : null}

      <FormField label="用途名称" required hint="例如「客服机器人-生产」，用于在列表里辨认。">
        {(control) => (
          <TextInput
            {...control}
            value={name}
            placeholder="例如 客服机器人-生产"
            onChange={(event) => onNameChange(event.target.value)}
          />
        )}
      </FormField>
      <FormField label="数据面角色" required hint="决定这个 Key 在 /mcp 上能调用哪些工具。">
        {(control) => (
          <Select
            {...control}
            aria-label="数据面角色"
            options={roleOptions}
            value={toolRole}
            onValueChange={onToolRoleChange}
            placeholder={roleOptions.length ? "请选择角色" : "暂无可用角色"}
            disabled={roleOptions.length === 0}
          />
        )}
      </FormField>
      <FormField label="有效期">
        {(control) => (
          <Select
            {...control}
            aria-label="有效期"
            options={EXPIRY_OPTIONS}
            value={expiry}
            onValueChange={onExpiryChange}
          />
        )}
      </FormField>
    </FormModal>
  );
}

export interface RotateKeyDialogProps {
  target: KeyRow | null;
  onOpenChange: (open: boolean) => void;
  grace: string;
  onGraceChange: (value: string) => void;
  dialog: KeyDialogState;
  onSubmit: () => void;
}

export function RotateKeyDialog({
  target,
  onOpenChange,
  grace,
  onGraceChange,
  dialog,
  onSubmit,
}: RotateKeyDialogProps) {
  return (
    <FormModal
      open={target !== null}
      onOpenChange={onOpenChange}
      title={`轮换 API Key · ${target?.prefix ?? ""}`}
      description={`${target?.name ?? ""} · 新 Key 立即生效，旧 Key 在宽限期结束后失效。`}
      submitLabel="轮换并生成新 Key"
      saving={dialog.saving}
      error={dialog.error}
      onSubmit={onSubmit}
    >
      <FormField
        label="旧 Key 宽限期"
        hint="宽限期内旧 Key 仍可用，适合滚动发布；到期后立即失效，不可恢复。"
      >
        {(control) => (
          <Select
            {...control}
            aria-label="旧 Key 宽限期"
            options={GRACE_OPTIONS}
            value={grace}
            onValueChange={onGraceChange}
          />
        )}
      </FormField>
      <p className="text-neutral-text-secondary font-sans text-xs">
        轮换会签发一个新 Key；如果只是不再使用，请走「吊销」而不是反复轮换。
      </p>
    </FormModal>
  );
}

export interface RevokeKeyDialogProps {
  target: KeyRow | null;
  onOpenChange: (open: boolean) => void;
  reason: RevokeReason;
  onReasonChange: (reason: RevokeReason) => void;
  dialog: KeyDialogState;
  onConfirm: () => void;
  onCancel: () => void;
}

export function RevokeKeyDialog({
  target,
  onOpenChange,
  reason,
  onReasonChange,
  dialog,
  onConfirm,
  onCancel,
}: RevokeKeyDialogProps) {
  return (
    <ConfirmDialog
      open={target !== null}
      onOpenChange={onOpenChange}
      title={`吊销 API Key · ${target?.prefix ?? ""}`}
      description={`${target?.name ?? ""} · 吊销立即失效，不可恢复；审计与变更记录保留。`}
      tone="danger"
      confirmLabel="确认吊销"
      loading={dialog.saving}
      error={dialog.error}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <fieldset className="flex flex-col gap-sm">
        <legend className="text-neutral-text-secondary mb-1 font-sans text-sm">吊销原因</legend>
        <div className="flex flex-wrap gap-sm">
          {REVOKE_REASONS.map((option) => (
            <label
              key={option.value}
              className={[
                "inline-flex cursor-pointer items-center gap-1.5 rounded-sm border px-2.5 py-1.5 font-sans text-xs transition-colors",
                "has-[:focus-visible]:outline-primary-6 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2",
                reason === option.value
                  ? "border-primary-6 bg-primary-1 text-primary-6"
                  : "border-neutral-border text-neutral-text-secondary hover:bg-neutral-bg-elevated",
              ].join(" ")}
            >
              <input
                type="radio"
                name="revoke-reason"
                className="sr-only"
                value={option.value}
                checked={reason === option.value}
                onChange={() => onReasonChange(option.value)}
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>
      <p className="text-neutral-text-secondary font-sans text-xs">
        如果是正常轮换，请走「轮换」，而不是吊销。
      </p>
    </ConfirmDialog>
  );
}
