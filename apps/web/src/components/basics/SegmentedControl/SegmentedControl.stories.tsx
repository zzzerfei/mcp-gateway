import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, fn, userEvent, within } from "storybook/test";
import { SegmentedControl } from "./SegmentedControl.tsx";

const OPTIONS = [
  { value: "all", label: "全部" },
  { value: "active", label: "进行中" },
  { value: "done", label: "已完成" },
];

const meta = {
  title: "Basics/SegmentedControl",
  component: SegmentedControl,
  args: { label: "视图", options: OPTIONS, value: "all", onValueChange: fn() },
} satisfies Meta<typeof SegmentedControl>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Compact: Story = { args: { variant: "compact" } };

export const Disabled: Story = {
  args: { disabled: true },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole("radio", { name: "进行中" }));
    await expect(args.onValueChange).not.toHaveBeenCalled();
  },
};

export const ExposesSelectionToAssistiveTech: Story = {
  args: { value: "active" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // Radix renders a single-select ToggleGroup with radio semantics, so the
    // selected state is aria-checked — not aria-pressed, as a multi-select
    // toolbar would use.
    await expect(canvas.getByRole("radio", { name: "进行中" })).toBeChecked();
    await expect(canvas.getByRole("radio", { name: "全部" })).not.toBeChecked();
  },
};

export const ClickToSwitch: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole("radio", { name: "已完成" }));
    await expect(args.onValueChange).toHaveBeenCalledWith("done");
  },
};

export const KeyboardNavigation: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const selected = canvas.getByRole("radio", { name: "全部" });

    // Roving focus is the reason this is a ToggleGroup: one Tab stop, arrow
    // keys inside it. Space commits the focused segment.
    selected.focus();
    await expect(selected).toHaveFocus();
    await userEvent.keyboard("{ArrowRight}");
    await expect(canvas.getByRole("radio", { name: "进行中" })).toHaveFocus();
    await userEvent.keyboard(" ");

    await expect(args.onValueChange).toHaveBeenCalledWith("active");
  },
};
