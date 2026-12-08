import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, fn, screen, userEvent, within } from "storybook/test";
import type { UpstreamRow } from "./UpstreamsPanel.tsx";
import { UpstreamsPanel, type UpstreamsPanelProps } from "./UpstreamsPanel.tsx";

const row = (patch: Partial<UpstreamRow>): UpstreamRow => ({
  id: 1,
  name: "mslearn",
  displayName: "Learn / public",
  url: "https://learn.microsoft.com/api/mcp",
  transport: "http",
  enabled: true,
  sensitivity: "normal",
  status: "healthy",
  toolCount: 3,
  hasHeaders: false,
  lastError: "",
  lastCheckedAt: Date.now() - 12_000,
  lastCheckedText: "12s 前",
  breaker: {
    state: "closed",
    consecutiveFailures: 0,
    failureThreshold: 5,
    timeline: ["closed", "closed", "closed", "closed", "closed"],
  },
  ...patch,
});

const ROWS: UpstreamRow[] = [
  row({ id: 1, name: "mslearn", status: "healthy", toolCount: 3 }),
  row({
    id: 2,
    name: "strict-crm",
    displayName: "内部 CRM",
    status: "healthy",
    hasHeaders: true,
    toolCount: 2,
    lastCheckedText: "30s 前",
  }),
  row({
    id: 3,
    name: "crm",
    displayName: "旧 CRM",
    status: "degraded",
    toolCount: 4,
    lastError: "上游响应超时（已脱敏）",
    breaker: {
      state: "closed",
      consecutiveFailures: 1,
      failureThreshold: 5,
      timeline: ["closed", "closed", "closed", "closed", "half-open"],
    },
  }),
  row({
    id: 4,
    name: "finance",
    displayName: "财务 / 高敏",
    status: "breaker",
    sensitivity: "high",
    toolCount: 1,
    lastError: "UPSTREAM_ERROR",
    breaker: {
      state: "open",
      consecutiveFailures: 5,
      failureThreshold: 5,
      timeline: ["closed", "closed", "half-open", "open", "open"],
    },
  }),
  row({
    id: 5,
    name: "analytics-platform-production-east",
    displayName: "数据平台",
    status: "unknown",
    toolCount: 2,
    lastCheckedAt: null,
    lastCheckedText: "尚未探测",
    breaker: null,
  }),
  row({
    id: 6,
    name: "wiki",
    displayName: "知识库",
    status: "offline",
    enabled: false,
    toolCount: 1,
    lastCheckedAt: null,
    lastCheckedText: "尚未探测",
    breaker: null,
  }),
];

const SUMMARY = { healthy: 2, degraded: 1, breaker: 1, offline: 1, unknown: 1 };

const defaultArgs: UpstreamsPanelProps = {
  rows: ROWS,
  summary: SUMMARY,
  loading: false,
  error: null,
  canWrite: true,
  onRetry: fn(),
  onSave: fn(async () => null),
  onTest: fn(async () => ({ ok: true as const, tools: 2, latencyMs: 124 })),
  onRefresh: fn(async () => null),
  onOffline: fn(async () => null),
  onRestore: fn(async () => null),
};

const meta = {
  title: "Pages/UpstreamsPanel",
  component: UpstreamsPanel,
  args: defaultArgs,
} satisfies Meta<typeof UpstreamsPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText("mslearn").length).toBeGreaterThan(0);
    await expect(canvas.getAllByText("已配置").length).toBeGreaterThan(0);
    await expect(canvas.getAllByText("analytics-platform-production-east").length).toBeGreaterThan(
      0,
    );
  },
};

export const Empty: Story = {
  args: { rows: [], summary: { healthy: 0, degraded: 0, breaker: 0, offline: 0, unknown: 0 } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("还没有上游")).toBeVisible();
    await expect(canvas.getAllByRole("button", { name: "新增上游" }).length).toBeGreaterThan(0);
  },
};

export const Loading: Story = {
  args: { rows: [], loading: true },
};

export const ErrorState: Story = {
  args: { error: "上游列表加载失败，请重试" },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("alert")).toHaveTextContent("上游列表加载失败");
  },
};

export const ViewerReadOnly: Story = {
  args: { canWrite: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // AC-23: no write affordance is rendered for a viewer.
    await expect(canvas.queryByRole("button", { name: "新增上游" })).toBeNull();
    await expect(canvas.queryByRole("button", { name: /^刷新工具 / })).toBeNull();
    await expect(canvas.queryByRole("button", { name: /^编辑 / })).toBeNull();
    await expect(canvas.queryByRole("button", { name: /^下线 / })).toBeNull();

    // ...but the read-only detail drawer stays reachable.
    await userEvent.click(canvas.getByRole("button", { name: "详情 mslearn" }));
    const dialog = await screen.findByRole("dialog");
    await expect(within(dialog).getByText("https://learn.microsoft.com/api/mcp")).toBeVisible();
    await expect(within(dialog).queryByRole("button", { name: "测试连接" })).toBeNull();
    await expect(within(dialog).queryByRole("button", { name: "编辑" })).toBeNull();
  },
};

export const DrawerOpen: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "详情 mslearn" }));
    const dialog = await screen.findByRole("dialog");
    await expect(dialog).toHaveAccessibleName("上游详情 · mslearn");
    await expect(within(dialog).getByText("https://learn.microsoft.com/api/mcp")).toBeVisible();
  },
};

export const CreateForm: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getAllByRole("button", { name: "新增上游" })[0]);
    const dialog = await screen.findByRole("dialog");
    await expect(dialog).toHaveAccessibleName("新增上游");
    await expect(within(dialog).getByLabelText(/^名称/)).toBeVisible();
    await expect(within(dialog).getByRole("button", { name: "添加 header" })).toBeVisible();
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
};
