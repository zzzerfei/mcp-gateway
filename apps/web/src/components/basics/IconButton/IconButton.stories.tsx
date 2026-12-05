import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { FiTrash2 } from "react-icons/fi";
import { expect, fn, userEvent, within } from "storybook/test";
import { IconButton } from "./IconButton.tsx";

const meta = {
  title: "Basics/IconButton",
  component: IconButton,
  args: { label: "删除", icon: <FiTrash2 aria-hidden />, onClick: fn() },
} satisfies Meta<typeof IconButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Neutral: Story = {};

export const Danger: Story = { args: { variant: "danger" } };

export const Small: Story = { args: { size: "sm" } };

export const Disabled: Story = { args: { disabled: true } };

export const HasAccessibleName: Story = {
  play: async ({ canvasElement, args }) => {
    // An icon-only button with no accessible name is the most common a11y bug
    // in this layer, so the name is asserted rather than assumed.
    const button = within(canvasElement).getByRole("button", { name: "删除" });

    await userEvent.click(button);
    await expect(args.onClick).toHaveBeenCalledTimes(1);
  },
};

export const DisabledDoesNotFire: Story = {
  args: { disabled: true },
  play: async ({ canvasElement, args }) => {
    const button = within(canvasElement).getByRole("button", { name: "删除" });

    await userEvent.click(button);
    await expect(args.onClick).not.toHaveBeenCalled();
    await expect(button).toBeDisabled();
  },
};
