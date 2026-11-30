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
