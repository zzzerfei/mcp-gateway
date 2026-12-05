import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, within } from "storybook/test";
import { Tag } from "../../basics/Tag/Tag.tsx";
import { Chart } from "../Chart/Chart.tsx";
import { ChartCard } from "./ChartCard.tsx";

const DATA = [
  { label: "12-01", value: 860 },
  { label: "12-02", value: 940 },
  { label: "12-03", value: 880 },
  { label: "12-04", value: 1100 },
  { label: "12-05", value: 1210 },
  { label: "12-06", value: 980 },
  { label: "12-07", value: 1320 },
];

const meta = {
  title: "Composites/ChartCard",
  component: ChartCard,
  args: {
    title: "调用量趋势 · 7d",
    description: "基于审计日志实时聚合。",
    legend: (
      <>
        <Tag variant="neutral" size="sm">
          调用量
        </Tag>
        <Tag variant="info" size="sm">
          目标线
        </Tag>
      </>
    ),
    footnote: "峰值 12-07 · 1,320 次",
    children: <Chart variant="bar" label="调用量趋势" data={DATA} />,
  },
  decorators: [
    (Story) => (
      <div className="w-[34rem]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ChartCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(canvas.getByRole("heading", { level: 3, name: "调用量趋势 · 7d" })).toBeVisible();
    await expect(canvas.getByText("基于审计日志实时聚合。")).toBeVisible();
    await expect(canvas.getByText("峰值 12-07 · 1,320 次")).toBeVisible();
    await expect(canvas.getByText("调用量")).toBeVisible();
  },
};

export const Line: Story = {
  args: {
    title: "失败率趋势 · 7d",
    legend: undefined,
    footnote: "当前 1.3% · 目标 < 2%",
    children: <Chart variant="line" label="失败率趋势" data={DATA} />,
  },
};

export const Loading: Story = {
  args: { loading: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("status")).toHaveTextContent("调用量趋势 · 7d加载中");
    // The frame stays; only the plot is replaced.
    await expect(canvas.getByRole("heading", { level: 3, name: "调用量趋势 · 7d" })).toBeVisible();
  },
};

export const Empty: Story = {
  args: { empty: true, emptyLabel: "窗口内没有调用" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("窗口内没有调用")).toBeVisible();
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
};
