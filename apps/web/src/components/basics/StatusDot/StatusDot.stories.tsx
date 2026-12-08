import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, within } from "storybook/test";
import { StatusDot } from "./StatusDot.tsx";

const meta = {
  title: "Basics/StatusDot",
  component: StatusDot,
  args: { status: "healthy" },
} satisfies Meta<typeof StatusDot>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Healthy: Story = {};

export const Degraded: Story = { args: { status: "degraded" } };

export const Breaker: Story = { args: { status: "breaker" } };

export const Offline: Story = { args: { status: "offline" } };

// AC-19: "never probed" is its own state. Painting the offline label on an
// upstream that was simply never contacted claims something the API never said.
export const Unknown: Story = {
  args: { status: "unknown" },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("未探测")).toBeVisible();
  },
};

export const CustomLabel: Story = { args: { status: "degraded", label: "连续失败 3 次" } };

export const AllStatusesCarryText: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-4">
      <StatusDot status="healthy" />
      <StatusDot status="degraded" />
      <StatusDot status="breaker" />
      <StatusDot status="offline" />
      <StatusDot status="unknown" />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // "State is not conveyed by colour alone" is an assertion, not a comment.
    for (const label of ["健康", "降级", "熔断", "已下线", "未探测"]) {
      await expect(canvas.getByText(label)).toBeVisible();
    }
  },
};

export const DarkThemeStatuses: Story = {
  globals: { theme: "dark" },
  render: () => (
    <div className="flex flex-wrap items-center gap-4">
      <StatusDot status="healthy" />
      <StatusDot status="degraded" />
      <StatusDot status="breaker" />
      <StatusDot status="offline" />
      <StatusDot status="unknown" />
    </div>
  ),
};
