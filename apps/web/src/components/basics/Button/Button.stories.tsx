import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { FiPlus } from "react-icons/fi";
// Note: `storybook/test`, NOT the abandoned `@storybook/test` (stuck at 8.6.x).
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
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

export const Secondary: Story = { args: { variant: "secondary" } };

export const Ghost: Story = { args: { variant: "ghost" } };

export const Danger: Story = { args: { variant: "danger", children: "删除" } };

export const QuietDanger: Story = { args: { variant: "quiet-danger", children: "删除" } };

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

// AC-UI-6: the primary action is ink in light mode and white in dark mode.
// Asserting computed colours (rather than classes) is deliberate: it proves the
// token indirection actually resolves, which class-name assertions cannot.
export const LightThemePrimaryIsInk: Story = {
  globals: { theme: "light" },
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole("button");

    await waitFor(() => expect(document.documentElement).not.toHaveClass("dark"));
    await expect(getComputedStyle(button).backgroundColor).toBe("rgb(17, 24, 32)");
    await expect(getComputedStyle(button).color).toBe("rgb(243, 245, 248)");
  },
};

export const DarkThemePrimaryIsWhite: Story = {
  globals: { theme: "dark" },
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole("button");

    // The decorator applies the theme in an effect, so wait for the class
    // before reading computed values — otherwise this races the first paint.
    await waitFor(() => expect(document.documentElement).toHaveClass("dark"));
    await expect(getComputedStyle(button).backgroundColor).toBe("rgb(242, 245, 248)");
    await expect(getComputedStyle(button).color).toBe("rgb(7, 9, 12)");
  },
};
