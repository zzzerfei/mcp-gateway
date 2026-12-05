import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, fn, userEvent, within } from "storybook/test";
import { Pagination } from "./Pagination.tsx";

const meta = {
  title: "Basics/Pagination",
  component: Pagination,
  args: { page: 5, pageCount: 10, onPageChange: fn() },
} satisfies Meta<typeof Pagination>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Full: Story = {};

export const Simple: Story = { args: { variant: "simple" } };

export const FirstPage: Story = { args: { page: 1 } };

export const LastPage: Story = { args: { page: 10 } };

export const Disabled: Story = {
  args: { disabled: true },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    await userEvent.click(canvas.getByRole("button", { name: "第 1 页" }));
    await userEvent.click(canvas.getByRole("button", { name: "下一页" }));
    await expect(args.onPageChange).not.toHaveBeenCalled();
  },
};

export const PageButtonChangesPage: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    // The current page is marked for assistive tech, not just coloured.
    await expect(canvas.getByRole("button", { name: "第 5 页" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    await userEvent.click(canvas.getByRole("button", { name: "第 6 页" }));
    await expect(args.onPageChange).toHaveBeenCalledWith(6);
  },
};

export const PreviousAndNext: Story = {
  args: { page: 2, pageCount: 4 },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    await userEvent.click(canvas.getByRole("button", { name: "下一页" }));
    await expect(args.onPageChange).toHaveBeenLastCalledWith(3);

    await userEvent.click(canvas.getByRole("button", { name: "上一页" }));
    await expect(args.onPageChange).toHaveBeenLastCalledWith(1);
  },
};

export const EdgeButtonsAreDisabled: Story = {
  args: { page: 1 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "上一页" })).toBeDisabled();
    await expect(canvas.getByRole("button", { name: "下一页" })).toBeEnabled();
  },
};
