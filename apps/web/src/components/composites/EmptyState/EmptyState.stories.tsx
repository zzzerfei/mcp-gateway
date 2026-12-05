import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { FiInbox } from "react-icons/fi";
import { expect, fn, userEvent, within } from "storybook/test";
import { EmptyState } from "./EmptyState.tsx";

const meta = {
  title: "Composites/EmptyState",
  component: EmptyState,
  args: { title: "还没有任何内容" },
} satisfies Meta<typeof EmptyState>;

export default meta;
type Story = StoryObj<typeof meta>;

export const TitleOnly: Story = {};

export const WithDescriptionAndIcon: Story = {
  args: {
    description: "创建第一条记录后，它会出现在这里。",
    icon: <FiInbox />,
  },
};

export const WithAction: Story = {
  args: { action: { label: "新建", onClick: fn() } },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "新建" }));
    await expect(args.action?.onClick).toHaveBeenCalledTimes(1);
  },
};

export const WithSecondaryAction: Story = {
  args: {
    title: "这个上游还没有工具",
    description: "刷新后仍为空就检查上游的 tools/list。",
    icon: <FiInbox />,
    action: { label: "刷新工具列表", onClick: fn() },
    secondaryAction: { label: "去上游服务", onClick: fn() },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    // The empty state always offers a next step and a way out (S7①).
    await userEvent.click(canvas.getByRole("button", { name: "刷新工具列表" }));
    await userEvent.click(canvas.getByRole("button", { name: "去上游服务" }));

    await expect(args.action?.onClick).toHaveBeenCalledTimes(1);
    await expect(args.secondaryAction?.onClick).toHaveBeenCalledTimes(1);
  },
};

export const Compact: Story = {
  args: {
    variant: "compact",
    title: "暂无数据",
    description: "调整筛选条件后重试。",
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("暂无数据")).toBeVisible();
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
  args: {
    description: "创建第一条记录后，它会出现在这里。",
    icon: <FiInbox />,
    action: { label: "新建", onClick: fn() },
  },
};
