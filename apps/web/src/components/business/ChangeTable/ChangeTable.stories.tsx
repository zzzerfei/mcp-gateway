import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, fn, userEvent, within } from "storybook/test";
import { ChangeTable, type ChangeRecord } from "./ChangeTable.tsx";

const RECORDS: ChangeRecord[] = [
  {
    id: "c1",
    time: "12-05 10:42",
    actor: "admin",
    objectType: "role-rule",
    objectLabel: "权限规则 · intern",
    action: "update",
    summary: "新增 allow wiki__*；4 个工具失去可见",
  },
  {
    id: "c2",
    time: "12-04 18:20",
    actor: "admin",
    objectType: "key",
    objectLabel: "API Key · mgw_91c2",
    action: "revoke",
    summary: "吊销原因：离职",
  },
  {
    id: "c3",
    time: "12-04 18:25",
    actor: "admin",
    objectType: "role-rule",
    objectLabel: "权限规则 · support",
    action: "rollback",
    summary: "恢复到 12-04 18:20 之前的快照",
  },
  {
    id: "c4",
    time: "12-03 09:10",
    actor: "ops",
    objectType: "upstream",
    objectLabel: "上游 · legacy-crm",
    action: "update",
    summary: "启用状态：上线 → 下线",
  },
];

const meta = {
  title: "Business/ChangeTable",
  component: ChangeTable,
  args: {
    records: RECORDS,
    onRollback: fn(),
    onRetry: fn(),
  },
  decorators: [
    (Story) => (
      <div className="w-full max-w-[64rem]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ChangeTable>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const table = canvas.getByRole("table", { name: "变更记录" });

    for (const header of ["时间", "操作人", "对象", "动作", "变更摘要", "操作"]) {
      await expect(within(table).getByRole("columnheader", { name: header })).toBeVisible();
    }

    // The three action variants are words, not only colours.
    await expect(within(table).getAllByText("update")).toHaveLength(2);
    await expect(within(table).getByText("revoke")).toBeVisible();
    await expect(within(table).getByText("rollback")).toBeVisible();

    // Wireframe S3⑤: only a role-rule change offers a rollback entry.
    const roleRows = within(table).getAllByText("权限规则 · intern");
    await expect(roleRows).toHaveLength(1);
    const roleRow = roleRows[0].closest("tr") as HTMLElement;
    await expect(within(roleRow).getByRole("button", { name: /回滚/ })).toBeVisible();

    const keyRow = within(table).getByText("API Key · mgw_91c2").closest("tr") as HTMLElement;
    await expect(within(keyRow).queryByRole("button", { name: /回滚/ })).not.toBeInTheDocument();

    const upstreamRow = within(table).getByText("上游 · legacy-crm").closest("tr") as HTMLElement;
    await expect(
      within(upstreamRow).queryByRole("button", { name: /回滚/ }),
    ).not.toBeInTheDocument();

    await userEvent.click(within(roleRow).getByRole("button", { name: /回滚/ }));
    await expect(args.onRollback).toHaveBeenCalledTimes(1);
    await expect(args.onRollback).toHaveBeenCalledWith(
      expect.objectContaining({ id: "c1", objectType: "role-rule" }),
    );
  },
};

export const Empty: Story = {
  args: { records: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("暂无变更记录")).toBeVisible();
  },
};

export const Loading: Story = {
  args: { records: [], loading: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("变更记录加载中")).toBeInTheDocument();
  },
};

export const ErrorState: Story = {
  args: { records: [], error: "变更记录加载失败" },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("变更记录加载失败")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "重试" }));
    await expect(args.onRetry).toHaveBeenCalledTimes(1);
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
};
