// Business layer.
//
// Layer contract (see frontend-architecture.md):
//   - May know control-plane roles and the human/service account distinction.
//   - Must NOT fetch; the async submit is a callback and saving/error are props.
//
// DESIGN.md §6 / wireframe S2: inviting happens in a right-side Drawer, not a
// new route, so the user list stays visible (足不出户). The form owns only its
// draft fields; the connector owns the mutation, so the saving state can be
// pinned in a story without a network.

import { useEffect, useRef, useState } from "react";
import { Button } from "../../basics/Button/Button.tsx";
import { FormField } from "../../basics/FormField/FormField.tsx";
import { SegmentedControl } from "../../basics/SegmentedControl/SegmentedControl.tsx";
import { Select } from "../../basics/Select/Select.tsx";
import { TextInput } from "../../basics/TextInput/TextInput.tsx";
import { Drawer } from "../../basics/Drawer/Drawer.tsx";
import { ErrorBanner } from "../../composites/ErrorBanner/ErrorBanner.tsx";
import type { ControlRole, UserKind } from "../../../api/types.ts";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const CONTROL_ROLE_OPTIONS: Array<{ value: ControlRole; label: string }> = [
  { value: "owner", label: "所有者" },
  { value: "admin", label: "管理员" },
  { value: "viewer", label: "查看者" },
];

export interface InviteUserInput {
  email: string;
  adminRole: ControlRole;
  toolRole: string;
  kind: UserKind;
}

export interface InviteUserDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Data-plane roles from GET /api/roles. */
  roleOptions: Array<{ value: string; label: string }>;
  initialToolRole?: string;
  saving?: boolean;
  error?: string | null;
  onSubmit: (input: InviteUserInput) => void;
}

export function InviteUserDrawer({
  open,
  onOpenChange,
  roleOptions,
  initialToolRole,
  saving = false,
  error,
  onSubmit,
}: InviteUserDrawerProps) {
  const initialToolRoleValue = initialToolRole ?? roleOptions[0]?.value ?? "";
  // An initial role that is absent from the options (e.g. an admin issuer who
  // cannot grant `admin`) must not leave the select on a value it cannot show.
  const fallbackToolRole =
    initialToolRole !== undefined && roleOptions.some((option) => option.value === initialToolRole)
      ? initialToolRole
      : (roleOptions[0]?.value ?? "");

  const [email, setEmail] = useState("");
  const [adminRole, setAdminRole] = useState<ControlRole>("viewer");
  const [toolRole, setToolRole] = useState(initialToolRoleValue);
  const [kind, setKind] = useState<UserKind>("human");
  const [validationError, setValidationError] = useState<string | null>(null);

  // Reopening starts a fresh invite; keeping the previous address would invite
  // the wrong person on the second try. The ref makes the reset fire only on the
  // closed → open edge: roleOptions can land after the drawer opened, and
  // resetting on that would wipe an invite the operator is already typing.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !wasOpen.current) {
      setEmail("");
      setAdminRole("viewer");
      setToolRole(initialToolRoleValue);
      setKind("human");
      setValidationError(null);
    }
    wasOpen.current = open;
  }, [open, initialToolRoleValue]);

  // Once the roles arrive, fill the select only if it has no valid value. A
  // role the operator has already chosen is always preserved.
  useEffect(() => {
    if (!open) return;
    setToolRole((current) => {
      if (current && roleOptions.some((option) => option.value === current)) return current;
      return fallbackToolRole;
    });
  }, [open, roleOptions, fallbackToolRole]);

  const submit = () => {
    const trimmed = email.trim();
    if (!EMAIL_PATTERN.test(trimmed)) {
      setValidationError("请输入有效邮箱");
      return;
    }
    if (!toolRole) {
      setValidationError("请选择数据面默认角色");
      return;
    }
    setValidationError(null);
    onSubmit({ email: trimmed, adminRole, toolRole, kind });
  };

  const footer = (
    <div className="flex w-full justify-end gap-2">
      <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={saving}>
        取消
      </Button>
      <Button onClick={submit} loading={saving}>
        发送邀请
      </Button>
    </div>
  );

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title="邀请用户"
      description="用户用邮箱验证码登录，不需要初始密码。"
      variant="full-screen-mobile"
      size="md"
      footer={footer}
    >
      <div className="flex flex-col gap-md">
        <FormField label="邮箱" required error={validationError}>
          {(control) => (
            <TextInput
              {...control}
              type="email"
              autoComplete="off"
              value={email}
              placeholder="new@example.com"
              onChange={(event) => setEmail(event.target.value)}
            />
          )}
        </FormField>

        <FormField label="控制面角色" required>
          {(control) => (
            <Select
              {...control}
              aria-label="控制面角色"
              options={CONTROL_ROLE_OPTIONS}
              value={adminRole}
              onValueChange={(value) => setAdminRole(value as ControlRole)}
            />
          )}
        </FormField>

        <FormField label="数据面默认角色" required hint="决定该用户签发的 Key 默认能调用哪些工具。">
          {(control) => (
            <Select
              {...control}
              aria-label="数据面默认角色"
              options={roleOptions}
              value={toolRole}
              onValueChange={setToolRole}
              placeholder={roleOptions.length ? "请选择角色" : "暂无可用角色"}
              disabled={roleOptions.length === 0}
            />
          )}
        </FormField>

        <FormField
          label="类型"
          hint={
            kind === "service"
              ? "服务账号不能登录，只能持有 API Key，适合共享机器人。"
              : "人员账号可以用密码或邮箱验证码登录。"
          }
        >
          {() => (
            <SegmentedControl
              label="账号类型"
              options={[
                { value: "human", label: "人员" },
                { value: "service", label: "服务账号" },
              ]}
              value={kind}
              onValueChange={(value) => setKind(value === "service" ? "service" : "human")}
            />
          )}
        </FormField>

        {error ? <ErrorBanner message={error} /> : null}
      </div>
    </Drawer>
  );
}
