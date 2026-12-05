import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, within } from "storybook/test";
import { MetricCard } from "./MetricCard.tsx";

const meta = {
  title: "Composites/MetricCard",
  component: MetricCard,
  args: { label: "今日调用", value: "12,480" },
} satisfies Meta<typeof MetricCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithUnit: Story = {
  args: { label: "P95 耗时", value: "214", unit: "ms" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("214")).toBeVisible();
    await expect(canvas.getByText("ms")).toBeVisible();
  },
};

export const PositiveTrend: Story = {
  args: {
    label: "成功率",
    value: "99.2",
    unit: "%",
    trend: { value: "较昨日 +0.4%", direction: "up", sentiment: "positive" },
  },
};

export const NegativeTrend: Story = {
  args: {
    label: "失败率",
    value: "1.3",
    unit: "%",
    trend: { value: "较昨日 +0.3%", direction: "up", sentiment: "negative" },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The direction is spoken as well as painted; colour alone is not a state
    // channel for a screen reader or a greyscale screenshot.
    await expect(canvas.getByText(/较昨日 \+0\.3%/)).toBeVisible();
    await expect(canvas.getByText("，上升", { exact: false })).toBeInTheDocument();
  },
};

export const Alert: Story = {
  args: { label: "熔断上游", value: "2", alert: true, hint: "db-proxy · wiki" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("需关注")).toBeVisible();
    await expect(canvas.getByText("db-proxy · wiki")).toBeVisible();
  },
};

export const Small: Story = {
  args: { size: "sm", label: "活跃 Key", value: "18" },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
  args: { label: "今日调用", value: "12,480" },
};
