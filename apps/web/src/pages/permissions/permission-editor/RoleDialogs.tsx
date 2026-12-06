// The owner-only role CRUD dialogs, kept beside the permissions connector so
// that file stays under the 500-line hard limit. Presentation only: open state,
// saving and errors arrive as props; the connector owns the mutations.

import { FormField } from "../../../components/basics/FormField/FormField.tsx";
import { TextInput } from "../../../components/basics/TextInput/TextInput.tsx";
import { ConfirmDialog } from "../../../components/composites/ConfirmDialog/ConfirmDialog.tsx";
import { FormModal } from "../../../components/composites/FormModal/FormModal.tsx";

export interface CreateRoleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  name: string;
  onNameChange: (value: string) => void;
  description: string;
  onDescriptionChange: (value: string) => void;
  saving: boolean;
  error: string | null;
  onSubmit: () => void;
}

export function CreateRoleDialog({
  open,
  onOpenChange,
  name,
  onNameChange,
  description,
  onDescriptionChange,
  saving,
  error,
  onSubmit,
}: CreateRoleDialogProps) {
  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title="创建角色"
      description="角色名同时是 Key 的 toolRole；创建后在规则编辑器里授权。"
      submitLabel="创建"
      saving={saving}
      error={error}
      onSubmit={onSubmit}
    >
      <FormField label="名称" required hint="小写字母开头，2–32 位；例如 ops_reader。">
        {(control) => (
          <TextInput
            {...control}
            value={name}
            placeholder="ops_reader"
            onChange={(event) => onNameChange(event.target.value)}
          />
        )}
      </FormField>
      <FormField label="描述">
        {(control) => (
          <TextInput
            {...control}
            value={description}
            placeholder="例如：只读运维角色"
            onChange={(event) => onDescriptionChange(event.target.value)}
          />
        )}
      </FormField>
    </FormModal>
  );
}

export interface DeleteRoleDialogProps {
  target: string | null;
  onOpenChange: (open: boolean) => void;
  saving: boolean;
  error: string | null;
  onConfirm: () => void;
}

export function DeleteRoleDialog({
  target,
  onOpenChange,
  saving,
  error,
  onConfirm,
}: DeleteRoleDialogProps) {
  return (
    <ConfirmDialog
      open={target !== null}
      onOpenChange={onOpenChange}
      title={`删除角色 · ${target ?? ""}`}
      description="内置角色不可删除；仍被活动 Key 引用的角色也会被服务端拒绝。"
      tone="danger"
      confirmLabel="删除角色"
      loading={saving}
      error={error}
      onConfirm={onConfirm}
      onCancel={() => onOpenChange(false)}
    />
  );
}
