import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, fn, userEvent, within } from "storybook/test";
import type { RoleListRole } from "../../../components/business/RoleList/RoleList.tsx";
import { PermissionEditor, type PermissionEditorProps } from "./PermissionEditor.tsx";

const ROLES: RoleListRole[] = [
  { id: "intern", name: "intern", ruleCount: 2, keyCount: 1, builtin: true },
  { id: "custom_support", name: "custom_support", ruleCount: 1, keyCount: 3, builtin: false },
];

const RULES: PermissionEditorProps["rules"] = [
  { id: "r1", effect: "deny", pattern: "crm__secret.*", memo: "敏感", dirty: false },
  { id: "r2", effect: "allow", pattern: "crm__customer.*", memo: "客服", dirty: false },
];

const BASE: Partial<PermissionEditorProps> = {
  roles: ROLES,
  rolesLoading: false,
  rolesError: null,
  onRetryRoles: fn(),
  activeRole: "intern",
  activeDescription: "内置角色",
  onSelectRole: fn(),
  rules: RULES,
  rulesLoading: false,
  rulesError: null,
  onRetryRules: fn(),
  dirty: false,
  mode: "enforce",
  modeSaving: false,
  onModeChange: fn(),
  onAddRule: fn(() => null),
  onRemoveRule: fn(),
  onPreview: fn(),
  previewLoading: false,
};

const meta = {
  title: "Pages/PermissionEditor",
  component: PermissionEditor,
  args: {
    ...BASE,
    canWrite: true,
    canPreview: true,
    canWriteSettings: true,
    onCreateRole: fn(),
    onDeleteRole: fn(),
  } as PermissionEditorProps,
} satisfies Meta<typeof PermissionEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OwnerWritable: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    await expect(canvas.getByRole("button", { name: "保存（预览影响）" })).toBeDisabled();
    await expect(canvas.getByRole("button", { name: "添加规则" })).toBeVisible();

    // The header icon and the footer button share the same accessible name.
    const createButtons = canvas.getAllByRole("button", { name: "新建角色" });
    await expect(createButtons[0]).toBeVisible();

    // Built-ins have no delete; the custom role does, and only the owner sees it.
    await expect(canvas.getByRole("button", { name: "删除角色 custom_support" })).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "删除角色 intern" })).not.toBeInTheDocument();

    await userEvent.click(createButtons[0]);
    await expect(args.onCreateRole).toHaveBeenCalledTimes(1);

    await userEvent.click(canvas.getByRole("button", { name: "删除角色 custom_support" }));
    await expect(args.onDeleteRole).toHaveBeenCalledWith("custom_support");
  },
};

export const AdminReadonly: Story = {
  args: {
    canWrite: false,
    canPreview: true,
    canWriteSettings: false,
    onCreateRole: undefined,
    onDeleteRole: undefined,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // AC-2: admin may read and preview, but no save/rollback/role CRUD.
    await expect(
      canvas.queryByRole("button", { name: "保存（预览影响）" }),
    ).not.toBeInTheDocument();
    await expect(canvas.queryByRole("button", { name: "添加规则" })).not.toBeInTheDocument();
    await expect(canvas.queryByRole("button", { name: /删除规则/ })).not.toBeInTheDocument();
    await expect(canvas.queryByRole("button", { name: "新建角色" })).not.toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: "预览影响" })).toBeEnabled();
    await expect(canvas.getByText(/管理员可以预览影响/)).toBeVisible();

    // The RBAC mode switch is a settings write, so admin sees it disabled.
    await expect(canvas.getByRole("radio", { name: "强制执行" })).toBeDisabled();
  },
};

export const ViewerReadonly: Story = {
  args: {
    canWrite: false,
    canPreview: false,
    canWriteSettings: false,
    onCreateRole: undefined,
    onDeleteRole: undefined,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(canvas.queryByRole("button", { name: "预览影响" })).not.toBeInTheDocument();
    await expect(
      canvas.queryByRole("button", { name: "保存（预览影响）" }),
    ).not.toBeInTheDocument();
    await expect(canvas.getByText(/查看者不能修改权限规则/)).toBeVisible();
    await expect(canvas.getByRole("radio", { name: "强制执行" })).toBeDisabled();
  },
};

export const DarkAdminReadonly: Story = {
  globals: { theme: "dark" },
  args: {
    canWrite: false,
    canPreview: true,
    canWriteSettings: false,
    onCreateRole: undefined,
    onDeleteRole: undefined,
  },
};
