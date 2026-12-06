import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { FiInbox } from "react-icons/fi";
import { expect, fn, userEvent, within } from "storybook/test";
import { Tag } from "../../basics/Tag/Tag.tsx";
import { DataTable, type DataTableProps } from "./DataTable.tsx";

interface Row {
  id: string;
  tool: string;
  description: string;
  calls: number;
  state: "online" | "offline";
}

const ROWS: Row[] = [
  {
    id: "1",
    tool: "crm__customer.list",
    description: "查询客户列表",
    calls: 1904,
    state: "online",
  },
  {
    id: "2",
    tool: "crm__secret.export",
    description: "导出敏感客户字段",
    calls: 412,
    state: "offline",
  },
  {
    id: "3",
    tool: "wiki__search",
    description: "知识库全文检索",
    calls: 9822,
    state: "online",
  },
];

const COLUMNS = [
  {
    id: "tool",
    header: "工具",
    width: "w-[36%]",
    truncate: true,
    title: (row: Row) => row.tool,
    render: (row: Row) => row.tool,
  },
  {
    id: "description",
    header: "描述",
    width: "w-[36%]",
    truncate: true,
    title: (row: Row) => row.description,
    render: (row: Row) => row.description,
  },
  {
    id: "calls",
    header: "调用量",
    numeric: true,
    width: "w-[14%]",
    render: (row: Row) => row.calls.toLocaleString("en-US"),
  },
  {
    id: "state",
    header: "状态",
    width: "w-[14%]",
    render: (row: Row) => (
      <Tag variant={row.state === "online" ? "success" : "neutral"} size="sm">
        {row.state === "online" ? "在线" : "下线"}
      </Tag>
    ),
  },
];

function DemoTable(props: Omit<DataTableProps<Row>, "columns" | "rowKey">) {
  return <DataTable columns={COLUMNS} rowKey={(row) => row.id} {...props} />;
}

const meta = {
  title: "Composites/DataTable",
  component: DemoTable,
  args: {
    label: "工具清单",
    rows: ROWS,
    summary: "近 1h · 3 条",
    pagination: { page: 1, pageCount: 24, onPageChange: fn() },
  },
  decorators: [
    (Story) => (
      <div className="w-full max-w-[56rem]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof DemoTable>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(canvas.getByRole("table", { name: "工具清单" })).toBeVisible();
    await expect(canvas.getByRole("row", { name: /crm__customer\.list/ })).toBeVisible();

    // Numbers right-align per DESIGN.md §2; a table of left-aligned numbers is
    // a visual defect that no text assertion would catch.
    const calls = within(canvas.getByRole("row", { name: /crm__customer\.list/ })).getByText(
      "1,904",
    );
    await expect(getComputedStyle(calls).textAlign).toBe("right");
  },
};

export const Pagination: Story = {
  args: { pagination: { page: 1, pageCount: 24, onPageChange: fn() } },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "下一页" }));
    await expect(args.pagination?.onPageChange).toHaveBeenCalledWith(2);
  },
};

export const Loading: Story = {
  args: { loading: true, rows: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("status")).toHaveTextContent("工具清单加载中");
    // The structure stays: a skeleton is not a spinner.
    await expect(canvasElement.querySelectorAll(".animate-pulse").length).toBeGreaterThan(0);
  },
};

export const Empty: Story = {
  args: {
    rows: [],
    empty: {
      title: "这个上游还没有工具",
      description: "刷新后仍为空就检查上游的 tools/list。",
      icon: <FiInbox />,
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("这个上游还没有工具")).toBeVisible();
    await expect(canvas.queryByRole("table")).not.toBeInTheDocument();
  },
};

export const ErrorState: Story = {
  args: { rows: [], error: "加载工具清单失败", onRetry: fn() },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent("加载工具清单失败");
    await userEvent.click(canvas.getByRole("button", { name: "重试" }));
    await expect(args.onRetry).toHaveBeenCalledTimes(1);
  },
};

export const MobileCards: Story = {
  args: {
    renderMobileRow: (row) => (
      <div className="border-neutral-border bg-neutral-bg-container rounded-md border p-md">
        <p className="truncate font-mono text-sm">{row.tool}</p>
        <p className="text-neutral-text-secondary mt-1 font-sans text-xs">{row.description}</p>
        <p className="text-neutral-text-secondary mt-2 font-sans text-xs">
          调用 {row.calls.toLocaleString("en-US")} · {row.state === "online" ? "在线" : "下线"}
        </p>
      </div>
    ),
  },
  decorators: [
    (Story) => (
      <div className="w-[24rem]">
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const table = canvasElement.querySelector("table");
    // Below 28rem of the table's own container the table is removed visually,
    // not just squeezed into a horizontal scrollbar. The table's own computed
    // display stays `table`; its wrapper is what the container query hides.
    await expect(table).not.toBeNull();
    await expect(table).not.toBeVisible();

    const cards = canvas.getByRole("list", { name: "工具清单（卡片视图）" });
    await expect(within(cards).getByText("crm__customer.list")).toBeVisible();
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
};
