import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { Select } from "./Select.tsx";

const OPTIONS = [
  { value: "alpha", label: "分类一" },
  { value: "beta", label: "分类二" },
  { value: "gamma", label: "分类三", disabled: true },
];

const meta = {
  title: "Basics/Select",
  component: Select,
  args: {
    label: "分类",
    options: OPTIONS,
    placeholder: "选择分类",
    onValueChange: fn(),
  },
} satisfies Meta<typeof Select>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Form: Story = {};

export const Filter: Story = { args: { variant: "filter", size: "sm" } };

export const Small: Story = { args: { size: "sm" } };

export const WithValue: Story = { args: { value: "beta" } };

export const Disabled: Story = {
  args: { disabled: true },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("combobox", { name: "分类" })).toBeDisabled();
  },
};

export const WithDescription: Story = {
  args: { description: "筛选当前列表" },
  play: async ({ canvasElement }) => {
    const trigger = within(canvasElement).getByRole("combobox", { name: "分类" });
    await expect(trigger).toHaveAccessibleDescription("筛选当前列表");
  },
};

export const SelectByPointer: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const trigger = canvas.getByRole("combobox", { name: "分类" });

    await userEvent.click(trigger);
    // Options live in a portal outside the story canvas.
    await userEvent.click(await screen.findByRole("option", { name: "分类一" }));

    await expect(args.onValueChange).toHaveBeenCalledWith("alpha");
    await expect(trigger).toHaveTextContent("分类一");
  },
};

export const SelectByKeyboard: Story = {
  play: async ({ canvasElement, args }) => {
    const trigger = within(canvasElement).getByRole("combobox", { name: "分类" });

    // Enter opens the listbox, arrows move the highlight, Enter commits. These
    // are the parts a styled div loses, so they are asserted explicitly.
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    await screen.findByRole("listbox");
    await userEvent.keyboard("{ArrowDown}{Enter}");

    await expect(args.onValueChange).toHaveBeenCalledWith("beta");
  },
};

export const DisabledOptionIsNotSelectable: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole("combobox", { name: "分类" }));
    const option = await screen.findByRole("option", { name: "分类三" });

    // The primitive also sets pointer-events: none, which is why this asserts
    // state instead of clicking: userEvent refuses to click an unreachable node.
    await expect(option).toHaveAttribute("aria-disabled", "true");
    await expect(args.onValueChange).not.toHaveBeenCalled();

    // Close before the story ends: an open listbox transiently marks the rest
    // of the page aria-hidden, and the a11y scan runs after play().
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
  },
};
