import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, within } from "storybook/test";
import { UpstreamStatusCard } from "./UpstreamStatusCard.tsx";

const meta = {
  title: "Business/UpstreamStatusCard",
  component: UpstreamStatusCard,
  args: {
    name: "crm-gateway",
    status: "healthy",
    consecutiveFailures: 0,
    toolCount: 34,
    recoveredAt: "10:38",
  },
  decorators: [
    (Story) => (
      <div className="w-[20rem]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof UpstreamStatusCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Healthy: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const card = canvas.getByRole("article", { name: "crm-gateway 状态" });

    await expect(card).toHaveAttribute("data-status", "healthy");
    await expect(within(card).getByText("健康")).toBeVisible();
    await expect(within(card).getByText("连续失败")).toBeVisible();
    await expect(within(card).getByText("0 / 5")).toBeVisible();
    await expect(within(card).getByText("10:38")).toBeVisible();
    await expect(within(card).getByText("34")).toBeVisible();
  },
};

export const Degraded: Story = {
  args: {
    status: "degraded",
    consecutiveFailures: 2,
    lastProbe: "1m 前",
    toolCount: 12,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const card = canvas.getByRole("article", { name: "crm-gateway 状态" });

    await expect(card).toHaveAttribute("data-status", "degraded");
    await expect(within(card).getByText("降级")).toBeVisible();
    await expect(within(card).getByText("2 / 5")).toBeVisible();
    await expect(card).toHaveTextContent("最近探测 1m 前");
  },
};

export const Breaker: Story = {
  args: {
    status: "breaker",
    consecutiveFailures: 5,
    recoverySeconds: 28,
    toolCount: 0,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const card = canvas.getByRole("article", { name: "crm-gateway 状态" });

    await expect(card).toHaveAttribute("data-status", "breaker");
    await expect(within(card).getByText("熔断")).toBeVisible();
    await expect(within(card).getByText("5 / 5")).toBeVisible();
    // The countdown is the user's next action ("wait, then probe"), so it is
    // text rather than a colour or a spinner.
    await expect(within(card).getByText("恢复倒计时 28s")).toBeVisible();
  },
};

export const BreakerOverAMinute: Story = {
  args: {
    status: "breaker",
    consecutiveFailures: 5,
    recoverySeconds: 75,
    toolCount: 0,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("恢复倒计时 1m 15s")).toBeVisible();
  },
};

export const Offline: Story = {
  args: {
    status: "offline",
    consecutiveFailures: undefined,
    recoveredAt: undefined,
    toolCount: 0,
    note: "已下线后无法从 UI 恢复",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const card = canvas.getByRole("article", { name: "crm-gateway 状态" });

    await expect(card).toHaveAttribute("data-status", "offline");
    await expect(within(card).getByText("已下线")).toBeVisible();
    await expect(canvas.getByText("已下线后无法从 UI 恢复")).toBeVisible();
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
  args: {
    status: "breaker",
    consecutiveFailures: 5,
    recoverySeconds: 28,
    toolCount: 0,
  },
};
