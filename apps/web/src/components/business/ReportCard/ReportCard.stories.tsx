import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, within } from "storybook/test";
import { ReportCard } from "./ReportCard.tsx";

const DAYS = ["12-01", "12-02", "12-03", "12-04", "12-05", "12-06", "12-07"];

const TREND = DAYS.map((label, index) => ({ label, value: 820 + index * 70 }));
const FAILURE = [1.8, 1.6, 1.7, 1.5, 1.4, 1.3, 1.5].map((value, index) => ({
  label: DAYS[index],
  value,
}));
const SENSITIVE = [120, 180, 140, 240, 280, 190, 210].map((value, index) => ({
  label: DAYS[index],
  value,
}));
const P95_DATA = [
  { label: "wiki", value: 180 },
  { label: "crm-gateway", value: 420 },
  { label: "db-proxy", value: 1800 },
];

const meta = {
  title: "Business/ReportCard",
  component: ReportCard,
  args: {
    variant: "trend",
    data: TREND,
  },
  decorators: [
    (Story) => (
      <div className="w-full max-w-[34rem]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ReportCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Trend: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const card = canvas.getByRole("region", { name: "调用量趋势 · 7d" });

    await expect(within(card).getByRole("figure", { name: "调用量趋势 · 7d" })).toBeVisible();
    // The chart's text alternative carries the same numbers for screen readers.
    await expect(card).toHaveTextContent("12-01: 820");
    await expect(card).toHaveTextContent("12-07: 1,240");
  },
};

export const FailureRate: Story = {
  args: {
    variant: "failure",
    data: FAILURE,
    footnote: "当前 1.3% · 目标 < 2%",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const card = canvas.getByRole("region", { name: "失败率趋势 · 7d" });

    await expect(card).toHaveTextContent("12-05: 1.4%");
    await expect(within(card).getByText("当前 1.3% · 目标 < 2%")).toBeVisible();
  },
};

export const Sensitive: Story = {
  args: {
    variant: "sensitive",
    data: SENSITIVE,
    footnote: "近 7d 触达 1,360 次 · 均为脱敏后统计",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const card = canvas.getByRole("region", { name: "敏感触达 · 7d" });

    await expect(card).toHaveTextContent("12-05: 280");
    await expect(within(card).getByText("近 7d 触达 1,360 次 · 均为脱敏后统计")).toBeVisible();
  },
};

export const P95: Story = {
  args: {
    variant: "p95",
    data: P95_DATA,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const card = canvas.getByRole("region", { name: "上游 P95 耗时 · 7d" });

    // Horizontal charts label every bar visibly; milliseconds are formatted.
    await expect(within(card).getByText("180ms")).toBeVisible();
    await expect(within(card).getByText("1,800ms")).toBeVisible();
    await expect(within(card).getByText("db-proxy")).toBeVisible();
  },
};

export const Empty: Story = {
  args: { data: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const card = canvas.getByRole("region", { name: "调用量趋势 · 7d" });
    await expect(within(card).getByText("暂无数据")).toBeVisible();
  },
};

export const Loading: Story = {
  args: { data: [], loading: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("调用量趋势 · 7d加载中")).toBeInTheDocument();
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
  args: { variant: "failure", data: FAILURE, footnote: "当前 1.3% · 目标 < 2%" },
};
