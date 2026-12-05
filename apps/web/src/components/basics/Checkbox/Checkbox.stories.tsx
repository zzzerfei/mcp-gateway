import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, fn, userEvent, within } from "storybook/test";
import { Checkbox } from "./Checkbox.tsx";

const meta = {
  title: "Basics/Checkbox",
  component: Checkbox,
  args: { label: "仅看已覆写", onCheckedChange: fn() },
} satisfies Meta<typeof Checkbox>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Unchecked: Story = {};

export const Checked: Story = { args: { defaultChecked: true } };

export const WithDescription: Story = {
  args: { description: "同时应用到当前筛选" },
};

export const Disabled: Story = { args: { disabled: true } };

export const DisabledChecked: Story = { args: { disabled: true, defaultChecked: true } };

export const ToggleByClickAndSpace: Story = {
  play: async ({ canvasElement, args }) => {
    const box = within(canvasElement).getByRole("checkbox", { name: "仅看已覆写" });

    await userEvent.click(box);
    await expect(box).toBeChecked();
    await expect(args.onCheckedChange).toHaveBeenLastCalledWith(true);

    // Space is the activation key for a checkbox; Radix must preserve it.
    box.focus();
    await userEvent.keyboard(" ");
    await expect(box).not.toBeChecked();
    await expect(args.onCheckedChange).toHaveBeenLastCalledWith(false);
  },
};

export const ClickingLabelToggles: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Proves the htmlFor/id wiring — the reason useId is in the component.
    await userEvent.click(canvas.getByText("仅看已覆写"));
    await expect(canvas.getByRole("checkbox")).toBeChecked();
  },
};

export const DisabledDoesNotToggle: Story = {
  args: { disabled: true },
  play: async ({ canvasElement, args }) => {
    const box = within(canvasElement).getByRole("checkbox", { name: "仅看已覆写" });

    await userEvent.click(box);
    await expect(box).not.toBeChecked();
    await expect(args.onCheckedChange).not.toHaveBeenCalled();
  },
};
