import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { ImpactPopover, type ImpactPopoverData } from "../ImpactPopover/ImpactPopover.tsx";
import { ToolTable, type ToolTableGroup, type ToolTableItem } from "./ToolTable.tsx";

const GROUP_CRM: ToolTableGroup = {
  id: "crm",
  upstream: "crm-gateway",
  tools: [
    {
      id: "tool-1",
      name: "crm__customer.list",
      description: "查询客户列表",
      impact: { ruleCount: 2, hasDeny: false },
      rateLimit: "60/min",
      state: "enabled",
    },
    {
      id: "tool-2",
      name: "crm__customer.export",
      description: "批量导出客户信息",
      impact: { ruleCount: 3, hasDeny: true },
      rateLimit: "60/min",
      state: "enabled",
      overridden: true,
    },
    {
      id: "tool-3",
      name: "crm__secret.export",
      description: "导出敏感客户字段",
      impact: { ruleCount: 5, hasDeny: true },
      state: "enabled",
      sensitive: true,
    },
  ],
};

const GROUP_WIKI: ToolTableGroup = {
  id: "wiki",
  upstream: "wiki",
  tools: [
    {
      id: "tool-4",
      name: "wiki__search",
      description: "知识库全文检索",
      impact: { ruleCount: 1, hasDeny: false },
      rateLimit: "120/min",
      state: "enabled",
    },
    {
      id: "tool-5",
      name: "wiki__page.move",
      description: "移动知识库页面",
      impact: { ruleCount: 1, hasDeny: false },
      state: "enabled",
    },
  ],
};

const GROUP_DB: ToolTableGroup = {
  id: "db",
  upstream: "db-proxy",
  tools: [
    {
      id: "tool-6",
      name: "db__query",
      description: "执行只读 SQL",
      impact: { ruleCount: 2, hasDeny: false },
      state: "enabled",
    },
    {
      id: "tool-7",
      name: "db__slow_query",
      description: "慢查询分析",
      impact: { ruleCount: 2, hasDeny: true },
      state: "offline",
    },
  ],
};

const GROUPS = [GROUP_CRM, GROUP_WIKI, GROUP_DB];

function toPopoverData(tool: ToolTableItem): ImpactPopoverData {
  return {
    toolName: tool.name,
    ruleCount: tool.impact.ruleCount,
    decision: tool.impact.hasDeny ? "denied" : "allowed",
    summary: tool.sensitive
      ? `受 ${tool.impact.ruleCount} 条规则影响 · 敏感`
      : `受 ${tool.impact.ruleCount} 条规则影响`,
    hits: tool.impact.hasDeny
      ? [
          { effect: "deny", pattern: "crm__secret.*", role: "intern", note: "deny 组前置" },
          { effect: "allow", pattern: "*", role: "admin", note: "放行" },
        ]
      : [{ effect: "allow", pattern: "*", role: "admin", note: "放行" }],
    blockedLastHour: tool.impact.hasDeny ? 47 : 0,
    callsLastHour: 3,
    failuresLastHour: 1,
  };
}

const meta = {
  title: "Business/ToolTable",
  component: ToolTable,
  args: {
    groups: GROUPS,
    onRetry: fn(),
  },
  decorators: [
    (Story) => (
      <div className="w-full max-w-[64rem]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ToolTable>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // One table per upstream group (wireframe S2④).
    await expect(canvas.getAllByRole("table")).toHaveLength(3);
    await expect(canvas.getByRole("table", { name: "crm-gateway 工具" })).toBeVisible();
    await expect(canvas.getByRole("table", { name: "wiki 工具" })).toBeVisible();
    await expect(canvas.getByRole("table", { name: "db-proxy 工具" })).toBeVisible();

    const secret = canvas.getByRole("row", { name: /crm__secret\.export/ });
    await expect(within(secret).getByText("敏感")).toBeVisible();
    // The warn badge is the deny-hit signal, not a recommendation.
    await expect(within(secret).getByText(/5 规则/)).toBeVisible();

    const slow = canvas.getByRole("row", { name: /db__slow_query/ });
    await expect(within(slow).getByText("下线")).toBeVisible();
  },
};

export const OfflineTool: Story = {
  args: {
    groups: [
      {
        ...GROUP_DB,
        tools: GROUP_DB.tools.filter((tool) => tool.name === "db__slow_query"),
      },
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const row = canvas.getByRole("row", { name: /db__slow_query/ });

    await expect(within(row).getByText("下线")).toBeVisible();
    // Offline is a state, not an error frame; the row stays readable.
    await expect(within(row).getByText("慢查询分析")).toBeVisible();
  },
};

export const WithActions: Story = {
  args: {
    renderActions: (tool) => (
      <>
        <button type="button" className="text-status-info-6 font-sans text-xs hover:underline">
          编辑 {tool.name}
        </button>
        <button type="button" className="text-status-error-6 font-sans text-xs hover:underline">
          下线 {tool.name}
        </button>
      </>
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "编辑 crm__customer.list" })).toBeVisible();
    await expect(canvas.getByRole("button", { name: "下线 crm__customer.list" })).toBeVisible();
  },
};

export const MobileCards: Story = {
  decorators: [
    (Story) => (
      <div className="w-[24rem]">
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Below 28rem of the table's own container the table is hidden, not
    // squeezed into a horizontal scrollbar (DESIGN.md §4 / AC-UI-7).
    await expect(canvasElement.querySelector("table")).not.toBeVisible();

    const cards = canvas.getByRole("list", { name: "crm-gateway 工具（卡片视图）" });
    await expect(within(cards).getByText("crm__secret.export")).toBeVisible();
    await expect(within(cards).getByText("敏感")).toBeVisible();
  },
};

export const Loading: Story = {
  args: { groups: [], loading: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("status")).toHaveTextContent("工具目录加载中");
  },
};

export const Empty: Story = {
  args: {
    groups: [],
    emptyTitle: "网关还没有聚合到工具",
    emptyDescription: "检查上游的 tools/list，或先注册一个 HTTP 上游。",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("网关还没有聚合到工具")).toBeVisible();
  },
};

export const ErrorState: Story = {
  args: { groups: [], error: "工具目录加载失败", onRetry: fn() },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent("工具目录加载失败");

    await userEvent.click(canvas.getByRole("button", { name: "重试" }));
    await expect(args.onRetry).toHaveBeenCalledTimes(1);
  },
};

export const WithImpactPopover: Story = {
  args: {
    groups: [GROUP_CRM],
    renderImpact: (tool) => <ImpactPopover data={toPopoverData(tool)} onOpenPermissions={fn()} />,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const trigger = canvas.getByRole("button", {
      name: "查看 crm__secret.export 的规则影响",
    });

    await userEvent.hover(trigger);
    const popover = await screen.findByRole("dialog", { name: "crm__secret.export 规则影响" });
    await waitFor(() => expect(popover).toBeVisible());
    await expect(within(popover).getByText("近 1h 拦截 47 次")).toBeVisible();
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
};
