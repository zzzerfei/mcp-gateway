import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, fn, userEvent, within } from "storybook/test";
import type { StatsOverview, TimeseriesPoint } from "../../../api/types.ts";
import { StatsPanel } from "./StatsPanel.tsx";

// Fixed timestamps, no Date.now(): a story that derives "today" from the clock
// silently stops covering the intended branch once that date passes.

const START = new Date(2026, 11, 5, 0, 0, 0).getTime();
const HOURLY_TOTALS = [
  10, 6, 4, 8, 18, 36, 22, 58, 94, 120, 96, 84, 132, 110, 150, 168, 140, 118, 96, 72, 54, 40, 28,
  18,
];
const HOURLY_FAILS = [0, 0, 0, 1, 0, 1, 0, 2, 3, 1, 0, 1, 2, 0, 1, 3, 2, 1, 0, 1, 0, 0, 0, 0];

const TIMESERIES: TimeseriesPoint[] = HOURLY_TOTALS.map((total, index) => {
  const fails = HOURLY_FAILS[index] ?? 0;
  return {
    ts: START + index * 3_600_000,
    total,
    fails,
    failPct: total === 0 ? 0 : Number(((fails / total) * 100).toFixed(1)),
    sensitive: 0,
  };
});

const TOTAL_CALLS = HOURLY_TOTALS.reduce((sum, value) => sum + value, 0);
const TOTAL_FAILS = HOURLY_FAILS.reduce((sum, value) => sum + value, 0);
const FAILURE_PCT = ((TOTAL_FAILS / TOTAL_CALLS) * 100).toFixed(1);

const OVERVIEW: StatsOverview = {
  days: 1,
  totalCalls: TOTAL_CALLS,
  totalFails: TOTAL_FAILS,
  topTools: [
    { tool: "wiki__search", count: 782, failPct: 1.2 },
    { tool: "crm__customer.list", count: 394, failPct: 2.8 },
    { tool: "crm__customer.get", count: 211, failPct: 0 },
    { tool: "finance__refund", count: 96, failPct: 12.5 },
  ],
  p95ByUpstream: [
    { upstream: "crm", count: 605, p95Ms: 214 },
    { upstream: "wiki", count: 782, p95Ms: 96 },
  ],
  topUsers: [{ user: "bot-support", count: 980, failPct: 1.1 }],
  rbacMode: "enforce",
  wouldForbidCount: 0,
  liveMetrics: {
    total: TOTAL_CALLS,
    fails: TOTAL_FAILS,
    byUpstream: [
      { upstream: "crm", count: 605, p95Ms: 214 },
      { upstream: "wiki", count: 782, p95Ms: 96 },
    ],
  },
};

const EMPTY_OVERVIEW: StatsOverview = {
  ...OVERVIEW,
  totalCalls: 0,
  totalFails: 0,
  topTools: [],
  p95ByUpstream: [],
  liveMetrics: { total: 0, fails: 0, byUpstream: [] },
};

const meta = {
  title: "Pages/StatsPanel",
  component: StatsPanel,
  args: {
    overview: OVERVIEW,
    timeseries: TIMESERIES,
    activeKeys: 18,
    toolCount: 128,
    breakerUpstreams: 0,
    loading: false,
    error: null,
    onRetry: fn(),
  },
} satisfies Meta<typeof StatsPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Populated: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(canvas.getByText("今日调用")).toBeVisible();
    await expect(canvas.getByText(TOTAL_CALLS.toLocaleString("en-US"))).toBeVisible();
    await expect(canvas.getByText(`${FAILURE_PCT}%`)).toBeVisible();
    await expect(canvas.getAllByText("18").length).toBeGreaterThan(0);
    await expect(canvas.getByText("128")).toBeVisible();
    await expect(canvas.getByText("214")).toBeVisible();

    await expect(canvas.getByRole("figure", { name: "近 24 小时调用趋势" })).toBeVisible();
    const table = canvas.getByRole("table", { name: "Top 工具" });
    await expect(within(table).getByText("wiki__search")).toBeVisible();
    await expect(within(table).getByText("12.5%")).toBeVisible();
  },
};

export const PopulatedDark: Story = {
  globals: { theme: "dark" },
};

export const Loading: Story = {
  args: {
    overview: undefined,
    timeseries: undefined,
    activeKeys: undefined,
    toolCount: undefined,
    breakerUpstreams: undefined,
    loading: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvasElement.querySelector('[aria-busy="true"]')).not.toBeNull();
    await expect(canvas.getAllByRole("status").length).toBeGreaterThan(0);
  },
};

export const Empty: Story = {
  args: {
    overview: EMPTY_OVERVIEW,
    timeseries: [],
    activeKeys: 0,
    toolCount: 0,
    breakerUpstreams: 0,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("暂无工具调用")).toBeVisible();
    await expect(canvas.getAllByText("暂无调用").length).toBeGreaterThan(0);
    await expect(canvas.getAllByText("0").length).toBeGreaterThan(0);
  },
};

export const ErrorState: Story = {
  args: {
    overview: undefined,
    timeseries: undefined,
    error: "请求失败（500）",
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent("请求失败（500）");

    await userEvent.click(canvas.getByRole("button", { name: "重试" }));
    await expect(args.onRetry).toHaveBeenCalledTimes(1);
  },
};
