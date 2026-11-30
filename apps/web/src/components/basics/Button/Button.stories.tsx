import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { FiPlus } from "react-icons/fi";
// Note: `storybook/test`, NOT the abandoned `@storybook/test` (stuck at 8.6.x).
import { expect, fn, userEvent, within } from "storybook/test";
import { Button } from "./Button.tsx";

const meta = {
  title: "Basics/Button",
  component: Button,
  args: { children: "保存", onClick: fn() },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

// Basics get full variant coverage — this layer is where a11y regressions are
// cheapest to catch, and every story here is checked by addon-a11y.
export const Primary: Story = {};

export const Subtle: Story = { args: { variant: "subtle" } };

export const Danger: Story = { args: { variant: "danger", children: "删除" } };

export const WithIcon: Story = { args: { icon: <FiPlus aria-hidden />, children: "新建" } };

export const Small: Story = { args: { size: "sm" } };

export const Loading: Story = {
  args: { loading: true },
  play: async ({ canvasElement, args }) => {
    const button = within(canvasElement).getByRole("button");

    // Loading must block activation, or a double-submit ships an extra row.
    await expect(button).toBeDisabled();
    await expect(button).toHaveAttribute("aria-busy", "true");

    await userEvent.click(button);
    await expect(args.onClick).not.toHaveBeenCalled();
  },
};

export const Disabled: Story = {
  args: { disabled: true },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole("button"));
    await expect(args.onClick).not.toHaveBeenCalled();
  },
};

export const ClickAndKeyboard: Story = {
  play: async ({ canvasElement, args }) => {
    const button = within(canvasElement).getByRole("button", { name: "保存" });

    await userEvent.click(button);
    await expect(args.onClick).toHaveBeenCalledTimes(1);

    // Keyboard reachability: the button must be focusable and Enter must
    // activate it. Focus is set directly because tab order from the story
    // root depends on the decorator's DOM, not on the component.
    button.focus();
    await expect(button).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect(args.onClick).toHaveBeenCalledTimes(2);
  },
};
