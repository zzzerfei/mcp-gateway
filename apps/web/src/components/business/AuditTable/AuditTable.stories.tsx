import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, fn, userEvent, within } from "storybook/test";
import { AuditTable, type AuditRecord } from "./AuditTable.tsx";

const RECORDS: AuditRecord[] = [
  {
    id: "a1",
    time: "10:42:03",
    event: "tool_call",
    user: "bot-support",
    tool: "crm__customer.list",
    upstream: "crm-gateway",
    durationMs: 142,
    result: { status: "success", code: "200" },
    sourceIp: "10.0.8.12",
    requestId: "req_7f3a01",
  },
  {
    id: "a2",
    time: "10:41:58",
    event: "tool_call",
    user: "bot-support",
    tool: "crm__secret.export",
    upstream: "crm-gateway",
    durationMs: 3,
    result: { status: "forbidden" },
    sensitive: true,
    sourceIp: "10.0.8.12",
    requestId: "req_7f3a91",
  },
  {
    id: "a3",
    time: "10:41:51",
    event: "tool_call",
    user: "ops-bot",
    tool: "db__query",
    upstream: "db-proxy",
    result: { status: "busy" },
    sourceIp: "10.0.9.4",
    requestId: "req_7f3a77",
  },
  {
    id: "a4",
    time: "10:41:40",
    event: "rbac_would_forbid",
    user: "bot-support",
    tool: "crm__secret.export",
    upstream: "crm-gateway",
    result: { status: "observe" },
    sensitive: true,
    sourceIp: "10.0.8.12",
    requestId: "req_7f3a55",
  },
  {
    id: "a5",
    time: "10:41:22",
    event: "tool_call",
    user: "bot-support",
    tool: "wiki__search",
    upstream: "wiki",
    durationMs: 88,
    result: { status: "success", code: "200" },
    sourceIp: "10.0.8.12",
    requestId: "req_7f3a22",
  },
];

const meta = {
  title: "Business/AuditTable",
  component: AuditTable,
  args: {
    records: RECORDS,
    onRowSelect: fn(),
    onRetry: fn(),
    summary: "近 1h · 2,391 条 · 失败 97",
  },
  decorators: [
    (Story) => (
      <div className="w-full max-w-[72rem]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof AuditTable>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const table = canvas.getByRole("table", { name: "审计日志" });

    // Wireframe S2②: the columns the operator filters by, plus the detail cue.
    for (const header of ["时间", "事件", "使用者", "工具", "结果", "敏感"]) {
      await expect(within(table).getByRole("columnheader", { name: header })).toBeVisible();
    }

    await expect(within(table).getByText("crm__customer.list")).toBeVisible();
    await expect(within(table).getByText("142ms")).toBeVisible();
    await expect(table.querySelectorAll('[data-result="success"]')).toHaveLength(2);

    // A failed call paints the row alert, but the result text still says why:
    // colour is never the only signal (AC-UI-8).
    const forbiddenRow = within(table).getByText("FORBIDDEN").closest("tr");
    await expect(forbiddenRow).toHaveAttribute("data-state", "alert");
    await expect(within(table).getByText("UPSTREAM_BUSY")).toBeVisible();

    // Sensitive rows are marked with a tag, not a colour-only dot.
    await expect(table.querySelectorAll('[data-sensitive="true"]')).toHaveLength(2);

    await userEvent.click(within(table).getByRole("button", { name: "查看 req_7f3a91 详情" }));
    await expect(args.onRowSelect).toHaveBeenCalledTimes(1);
    await expect(args.onRowSelect).toHaveBeenCalledWith(
      expect.objectContaining({ id: "a2", requestId: "req_7f3a91" }),
    );
  },
};

export const RbacWouldForbid: Story = {
  args: {
    records: RECORDS.filter((record) => record.event === "rbac_would_forbid"),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const table = canvas.getByRole("table", { name: "审计日志" });

    // The observe row keeps its event label and result word; it is not an
    // error row because nothing was blocked in shadow mode.
    await expect(within(table).getByText("rbac_would_forbid")).toBeVisible();
    await expect(within(table).getByText("observe")).toBeVisible();
    const observeRow = within(table).getByText("rbac_would_forbid").closest("tr");
    await expect(observeRow).not.toHaveAttribute("data-state", "alert");
    await expect(within(observeRow as HTMLElement).getByText("敏感")).toBeVisible();
  },
};

export const Empty: Story = {
  args: { records: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("暂无审计记录")).toBeVisible();
  },
};

export const Loading: Story = {
  args: { records: [], loading: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("审计日志加载中")).toBeInTheDocument();
  },
};

export const ErrorState: Story = {
  args: { records: [], error: "审计日志加载失败" },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("审计日志加载失败")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "重试" }));
    await expect(args.onRetry).toHaveBeenCalledTimes(1);
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
};

export const Paginated: Story = {
  args: {
    pagination: { page: 1, pageCount: 24, onPageChange: fn() },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("第 1 / 24 页")).toBeVisible();
    await expect(canvas.getByRole("button", { name: "下一页" })).toBeVisible();
  },
};
