import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, within } from "storybook/test";
import { Divider } from "./Divider.tsx";

const meta = {
  title: "Basics/Divider",
  component: Divider,
} satisfies Meta<typeof Divider>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Horizontal: Story = {
  render: () => (
    <div className="w-full max-w-[24rem]">
      <p className="text-neutral-text-secondary text-sm">基础配置</p>
      <Divider className="my-3" />
      <p className="text-neutral-text-secondary text-sm">高级配置</p>
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("separator")).toBeInTheDocument();
  },
};

export const Vertical: Story = {
  render: () => (
    <div className="flex h-10 items-center gap-3">
      <span className="text-neutral-text-secondary text-sm">运行中</span>
      <Divider orientation="vertical" />
      <span className="text-neutral-text-secondary text-sm">128 项</span>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const separator = within(canvasElement).getByRole("separator");
    await expect(separator).toHaveAttribute("aria-orientation", "vertical");
  },
};
