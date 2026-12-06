import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, within } from "storybook/test";
import { Tag } from "./Tag.tsx";

const meta = {
  title: "Basics/Tag",
  component: Tag,
  args: { children: "正常" },
} satisfies Meta<typeof Tag>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Neutral: Story = { args: { children: "默认" } };

export const Success: Story = { args: { variant: "success", children: "正常" } };

export const Warning: Story = { args: { variant: "warning", children: "注意" } };

export const Danger: Story = { args: { variant: "danger", children: "错误" } };

export const Info: Story = { args: { variant: "info", children: "信息" } };

export const Outline: Story = { args: { variant: "outline", children: "禁用" } };

export const Readonly: Story = {
  args: { variant: "readonly", children: "只读" },
  play: async ({ canvasElement }) => {
    const tag = within(canvasElement).getByText("只读");
    // AC-UI-2: readonly is a dashed outline, distinguishable from severity tags.
    await expect(getComputedStyle(tag).borderStyle).toBe("dashed");
  },
};

export const Small: Story = { args: { size: "sm", children: "12 项" } };

export const AllVariants: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Tag variant="neutral">默认</Tag>
      <Tag variant="success">正常</Tag>
      <Tag variant="warning">注意</Tag>
      <Tag variant="danger">错误</Tag>
      <Tag variant="info">信息</Tag>
      <Tag variant="outline">禁用</Tag>
      <Tag variant="readonly">只读</Tag>
      <Tag size="sm">12 项</Tag>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Every state carries its own text; colour is never the only channel.
    for (const label of ["默认", "正常", "注意", "错误", "信息", "禁用", "只读", "12 项"]) {
      await expect(canvas.getByText(label)).toBeVisible();
    }
  },
};

export const DarkThemeVariants: Story = {
  globals: { theme: "dark" },
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Tag variant="neutral">默认</Tag>
      <Tag variant="success">正常</Tag>
      <Tag variant="warning">注意</Tag>
      <Tag variant="danger">错误</Tag>
      <Tag variant="info">信息</Tag>
      <Tag variant="outline">禁用</Tag>
    </div>
  ),
};
