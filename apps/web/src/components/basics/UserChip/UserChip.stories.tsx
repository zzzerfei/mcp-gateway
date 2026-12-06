import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, within } from "storybook/test";
import { UserChip } from "./UserChip.tsx";

const meta = {
  title: "Basics/UserChip",
  component: UserChip,
  args: { email: "owner@example.com", role: "owner" },
} satisfies Meta<typeof UserChip>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Owner: Story = {};

export const Admin: Story = { args: { email: "admin@example.com", role: "admin" } };

export const Viewer: Story = { args: { email: "viewer@example.com", role: "viewer" } };

export const Compact: Story = {
  args: { email: "admin@example.com", role: "admin", variant: "compact" },
};

export const LongEmailTruncates: Story = {
  args: {
    email: "a-very-long-operator-address-that-must-not-stretch-the-topbar@example.com",
    role: "admin",
  },
  render: (args) => (
    <div className="w-56">
      <UserChip {...args} />
    </div>
  ),
};

export const ShowsRoleNotAStaticAdminLabel: Story = {
  args: { email: "olivia@example.com", role: "viewer" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // The product has three admin roles; the chip must show the real one.
    await expect(canvas.getByText("olivia@example.com")).toBeVisible();
    await expect(canvas.getByText("查看者")).toBeVisible();
    await expect(canvas.queryByText("管理员")).not.toBeInTheDocument();
  },
};

export const CompactKeepsIdentityInAccessibleName: Story = {
  args: { email: "admin@example.com", role: "admin", variant: "compact" },
  play: async ({ canvasElement }) => {
    const chip = within(canvasElement).getByRole("img");
    await expect(chip).toHaveAccessibleName("admin@example.com（管理员）");
  },
};
