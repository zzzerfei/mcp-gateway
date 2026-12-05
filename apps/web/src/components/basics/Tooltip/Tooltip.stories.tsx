import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import { Button } from "../Button/Button.tsx";
import { Tooltip } from "./Tooltip.tsx";

const meta = {
  title: "Basics/Tooltip",
  component: Tooltip,
  args: {
    content: "一段很长的名称，用来演示截断后的全称提示",
    delayDuration: 0,
    children: <Button variant="secondary">查看全称</Button>,
  },
} satisfies Meta<typeof Tooltip>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Text: Story = {};

export const Rich: Story = {
  args: {
    variant: "rich",
    content: (
      <span className="block">
        <span className="text-neutral-text-primary block font-medium">example-item</span>
        <span className="text-neutral-text-secondary block text-xs">
          最近 24 小时有 2,391 次访问
        </span>
      </span>
    ),
  },
};

export const OpensOnFocus: Story = {
  play: async ({ canvasElement }) => {
    const trigger = within(canvasElement).getByRole("button", { name: "查看全称" });

    // Keyboard users must get the same explanation as pointer users.
    trigger.focus();
    const tooltip = await screen.findByRole("tooltip");
    await expect(tooltip).toHaveTextContent("一段很长的名称，用来演示截断后的全称提示");

    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());
  },
};

export const OpensOnHover: Story = {
  play: async ({ canvasElement }) => {
    const trigger = within(canvasElement).getByRole("button", { name: "查看全称" });

    await userEvent.hover(trigger);
    const tooltip = await screen.findByRole("tooltip");

    // Radix measures the content before it has layout, so visibility is not
    // true on the frame the node first appears. waitFor is the honest check.
    await waitFor(() => expect(tooltip).toBeVisible());
    await expect(tooltip).toHaveTextContent("一段很长的名称，用来演示截断后的全称提示");
  },
};

export const RichContentIsStillReadable: Story = {
  args: {
    variant: "rich",
    content: (
      <span className="block">
        <span className="text-neutral-text-primary block font-medium">example-item</span>
        <span className="text-neutral-text-secondary block text-xs">
          最近 24 小时有 2,391 次访问
        </span>
      </span>
    ),
  },
  play: async ({ canvasElement }) => {
    const trigger = within(canvasElement).getByRole("button", { name: "查看全称" });
    await userEvent.hover(trigger);
    const tooltip = await screen.findByRole("tooltip");
    await expect(tooltip).toHaveTextContent("最近 24 小时有 2,391 次访问");
  },
};
