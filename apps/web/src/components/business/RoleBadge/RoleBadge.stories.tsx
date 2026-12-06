import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, within } from "storybook/test";
import { RoleBadge } from "./RoleBadge.tsx";

const meta = {
  title: "Business/RoleBadge",
  component: RoleBadge,
  args: { roleName: "owner" },
} satisfies Meta<typeof RoleBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Owner: Story = {};

export const Admin: Story = { args: { roleName: "admin" } };

export const Viewer: Story = { args: { roleName: "viewer" } };

export const Readonly: Story = { args: { roleName: "readonly" } };

export const AllRoles: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <RoleBadge roleName="owner" />
      <RoleBadge roleName="admin" />
      <RoleBadge roleName="viewer" />
      <RoleBadge roleName="readonly" />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // AC-UI-2: all four variants are present as text, not colour alone.
    for (const label of ["所有者", "管理员", "查看者", "只读"]) {
      await expect(canvas.getByText(label)).toBeVisible();
    }

    const readonly = canvas.getByText("只读");
    await expect(getComputedStyle(readonly).borderStyle).toBe("dashed");
    // 1px outline capsule, DESIGN.md rounded.full.
    await expect(getComputedStyle(readonly).borderTopWidth).toBe("1px");
    await expect(getComputedStyle(readonly).borderTopLeftRadius).not.toBe("0px");
  },
};

export const DarkRoles: Story = {
  globals: { theme: "dark" },
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <RoleBadge roleName="owner" />
      <RoleBadge roleName="admin" />
      <RoleBadge roleName="viewer" />
      <RoleBadge roleName="readonly" />
    </div>
  ),
};
