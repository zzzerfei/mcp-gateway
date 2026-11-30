import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, fn, userEvent, within } from "storybook/test";
import { Checkbox } from "./Checkbox.tsx";

const meta = {
  title: "Basics/Checkbox",
  component: Checkbox,
  args: { label: "标记为完成", onChange: fn() },
} satisfies Meta<typeof Checkbox>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Unchecked: Story = {};

export const Checked: Story = { args: { defaultChecked: true } };

export const Disabled: Story = { args: { disabled: true } };

export const ToggleByClickAndSpace: Story = {
  play: async ({ canvasElement, args }) => {
    const box = within(canvasElement).getByRole("checkbox", { name: "标记为完成" });

    await userEvent.click(box);
    await expect(box).toBeChecked();
    await expect(args.onChange).toHaveBeenCalledTimes(1);

    // Space is the native activation key for a checkbox; a styled div loses it.
    await userEvent.keyboard(" ");
    await expect(box).not.toBeChecked();
  },
};

export const ClickingLabelToggles: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Proves the htmlFor/id wiring — the reason useId is in the component.
    await userEvent.click(canvas.getByText("标记为完成"));
    await expect(canvas.getByRole("checkbox")).toBeChecked();
  },
};
