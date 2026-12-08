import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, within } from "storybook/test";
import { CredentialsBadge } from "./CredentialsBadge.tsx";

const meta = {
  title: "Business/CredentialsBadge",
  component: CredentialsBadge,
  args: { configured: true, variant: "signal" },
} satisfies Meta<typeof CredentialsBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

// AC-1 / DESIGN.md §7: the configured badge is a filled info chip with a lock;
// it says "credentials exist", never what they are.
export const Configured: Story = {
  play: async ({ canvasElement }) => {
    const badge = within(canvasElement).getByText("已配置");
    await expect(badge).toBeVisible();
    const host = badge.closest("[data-state]") as HTMLElement;
    await expect(host).toHaveAttribute("data-state", "configured");
    // Filled info chip, not a transparent outline. Computed because the token
    // resolves at runtime — a class-name assertion would pass on a broken build.
    await expect(getComputedStyle(host).backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
  },
};

export const Unconfigured: Story = {
  args: { configured: false },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("未配置")).toBeVisible();
  },
};

export const Outline: Story = {
  args: { variant: "outline" },
};

export const BothStates: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <CredentialsBadge configured variant="signal" />
      <CredentialsBadge configured={false} variant="signal" />
      <CredentialsBadge configured variant="outline" />
      <CredentialsBadge configured={false} variant="outline" />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // Both states carry their word; the lock is decorative.
    await expect(canvas.getAllByText("已配置")).toHaveLength(2);
    await expect(canvas.getAllByText("未配置")).toHaveLength(2);
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <CredentialsBadge configured variant="signal" />
      <CredentialsBadge configured={false} variant="signal" />
    </div>
  ),
};
