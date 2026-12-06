import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, within } from "storybook/test";
import { Chart } from "./Chart.tsx";

const CALLS = [
  { label: "00", value: 420 },
  { label: "04", value: 380 },
  { label: "08", value: 310 },
  { label: "12", value: 620 },
  { label: "16", value: 980 },
  { label: "20", value: 1320 },
  { label: "24", value: 1820 },
];

const meta = {
  title: "Composites/Chart",
  component: Chart,
  args: { label: "近 24h 调用趋势", data: CALLS, variant: "bar" },
  decorators: [
    (Story) => (
      <div className="w-[32rem]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Chart>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Bar: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // The chart's numbers are available as text, not pixels only.
    await expect(canvas.getByRole("figure", { name: "近 24h 调用趋势" })).toBeVisible();
    await expect(canvas.getByText("20: 1,320")).toBeInTheDocument();
    await expect(canvas.getByText("24: 1,820")).toBeInTheDocument();
  },
};

export const Line: Story = {
  args: { variant: "line", label: "失败率趋势" },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("figure", { name: "失败率趋势" })).toBeVisible();
  },
};

export const Sparkline: Story = {
  args: { variant: "sparkline", label: "P95 迷你趋势", height: 32 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("figure", { name: "P95 迷你趋势" })).toBeVisible();
    // The sparkline has no axis labels; the screen-reader list still does.
    await expect(canvas.getByText("00: 420")).toBeInTheDocument();
  },
};

export const Horizontal: Story = {
  args: {
    variant: "horizontal",
    label: "上游 P95 耗时",
    valueFormatter: (value: number) => `${value}ms`,
    data: [
      { label: "wiki", value: 180, tone: "default" },
      { label: "crm-gateway", value: 420, tone: "accent" },
      { label: "db-proxy", value: 1800, tone: "danger" },
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("crm-gateway")).toBeVisible();
    await expect(canvas.getByText("420ms")).toBeVisible();
    await expect(canvas.getByText("1800ms")).toBeVisible();
  },
};

export const Loading: Story = {
  args: { loading: true },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("status")).toHaveTextContent(
      "近 24h 调用趋势加载中",
    );
  },
};

export const Empty: Story = {
  args: { data: [], emptyLabel: "暂无趋势数据" },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("暂无趋势数据")).toBeVisible();
    await expect(canvasElement.querySelector("figure")).not.toBeInTheDocument();
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
};
