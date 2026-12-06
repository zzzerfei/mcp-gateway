import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, within } from "storybook/test";
import { Skeleton } from "./Skeleton.tsx";

const meta = {
  title: "Composites/Skeleton",
  component: Skeleton,
  args: { variant: "text", label: "加载中" },
  decorators: [
    (Story) => (
      <div className="w-[32rem]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Skeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Text: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The live region announces once; its grey blocks are aria-hidden.
    await expect(canvas.getByRole("status")).toHaveTextContent("加载中");
  },
};

export const Card: Story = { args: { variant: "card" } };

export const Chart: Story = { args: { variant: "chart" } };

export const Table: Story = {
  args: { variant: "table", lines: 5, label: "正在加载列表" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("status")).toHaveTextContent("正在加载列表");
    // The skeleton keeps the row structure rather than collapsing to one block.
    await expect(
      canvasElement.querySelectorAll('[data-variant="table"] .animate-pulse').length,
    ).toBeGreaterThan(5);
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
  args: { variant: "card" },
};
