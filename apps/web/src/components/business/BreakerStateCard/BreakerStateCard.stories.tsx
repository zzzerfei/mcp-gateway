import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, within } from "storybook/test";
import { BreakerStateCard } from "./BreakerStateCard.tsx";

const meta = {
  title: "Business/BreakerStateCard",
  component: BreakerStateCard,
  args: {
    name: "crm-gateway",
    state: "closed",
    consecutiveFailures: 0,
    failureThreshold: 5,
    recoveredAt: "10:38",
  },
  decorators: [
    (Story) => (
      <div className="w-[20rem]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof BreakerStateCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const card = canvas.getByRole("article", { name: "crm-gateway 熔断状态" });

    await expect(card).toHaveAttribute("data-state", "closed");
    await expect(within(card).getByText("闭合")).toBeVisible();
    await expect(within(card).getByText("0 / 5")).toBeVisible();
    await expect(card).toHaveTextContent("10:38 恢复");
  },
};

export const HalfOpen: Story = {
  args: {
    state: "half-open",
    consecutiveFailures: 2,
    probeAgo: "1m 前",
    lastEvent: { time: "10:38:40", from: "open", to: "half-open", reason: "冷却 30s 到点" },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const card = canvas.getByRole("article", { name: "crm-gateway 熔断状态" });

    await expect(card).toHaveAttribute("data-state", "half-open");
    await expect(within(card).getByText("半开")).toBeVisible();
    await expect(within(card).getByText("2 / 5")).toBeVisible();
    await expect(within(card).getByText("1m 前探测")).toBeVisible();
    await expect(card).toHaveTextContent("最近事件 10:38:40 · open → half-open");
  },
};

export const Open: Story = {
  args: {
    state: "open",
    consecutiveFailures: 5,
    recoverySeconds: 28,
    lastEvent: {
      time: "10:38:12",
      from: "closed",
      to: "open",
      reason: "ECONNREFUSED 10.0.1.20:3000",
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const card = canvas.getByRole("article", { name: "crm-gateway 熔断状态" });

    await expect(card).toHaveAttribute("data-state", "open");
    await expect(within(card).getByText("熔断")).toBeVisible();
    await expect(within(card).getByText("5 / 5")).toBeVisible();
    // The countdown is precomputed by the caller: the card formats, never ticks.
    await expect(within(card).getByText("恢复倒计时 28s")).toBeVisible();
    await expect(card).toHaveTextContent("ECONNREFUSED 10.0.1.20:3000");
  },
};

export const OpenOverAMinute: Story = {
  args: {
    state: "open",
    consecutiveFailures: 5,
    recoverySeconds: 75,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("恢复倒计时 1m 15s")).toBeVisible();
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
  args: {
    state: "open",
    consecutiveFailures: 5,
    recoverySeconds: 28,
    lastEvent: {
      time: "10:38:12",
      from: "closed",
      to: "open",
      reason: "ECONNREFUSED 10.0.1.20:3000",
    },
  },
};
