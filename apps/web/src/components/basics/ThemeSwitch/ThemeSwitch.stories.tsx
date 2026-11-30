import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, fn, userEvent, within } from "storybook/test";
import { ThemeSwitch } from "./ThemeSwitch.tsx";

const meta = {
  title: "Basics/ThemeSwitch",
  component: ThemeSwitch,
  args: { value: "system", onChange: fn() },
} satisfies Meta<typeof ThemeSwitch>;

export default meta;
type Story = StoryObj<typeof meta>;

export const FollowingSystem: Story = {};

export const Light: Story = { args: { value: "light" } };

export const Dark: Story = { args: { value: "dark" } };

export const ExposesTheSelectedStateToAssistiveTech: Story = {
  args: { value: "dark" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Selection must be in the a11y tree, not conveyed by background colour
    // alone — the whole control is three identical-sized icon buttons.
    await expect(canvas.getByRole("radio", { name: "暗色" })).toBeChecked();
    await expect(canvas.getByRole("radio", { name: "亮色" })).not.toBeChecked();
    await expect(canvas.getByRole("radio", { name: "跟随系统" })).not.toBeChecked();
  },
};

export const CyclesThroughAllThreeStates: Story = {
  // Starts on "light" rather than the meta's "system": a radio that is already
  // checked fires no change event, so ending the cycle on "跟随系统" while it
  // was the initial value would assert against a click the browser never
  // delivered.
  args: { value: "light" },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    // The three-way cycle is the point of the component: "back to system" is
    // what a plain light/dark toggle cannot express (ADR 0002). The component
    // is controlled and `value` stays "light" for the whole story, so each
    // click has to target a radio that is NOT the current one — otherwise the
    // browser suppresses the change event and the assertion tests nothing.
    await userEvent.click(canvas.getByRole("radio", { name: "暗色" }));
    await expect(args.onChange).toHaveBeenLastCalledWith("dark");

    await userEvent.click(canvas.getByRole("radio", { name: "跟随系统" }));
    await expect(args.onChange).toHaveBeenLastCalledWith("system");
  },
};

export const ReachableByKeyboard: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    // Space, not Enter: these are native radios, and Enter does not activate a
    // radio in any browser. Testing the real key is the point — asserting on
    // Enter would only prove the component reimplemented keyboard handling
    // badly, which is exactly what using native inputs avoids.
    canvas.getByRole("radio", { name: "亮色" }).focus();
    await userEvent.keyboard(" ");

    await expect(args.onChange).toHaveBeenCalledWith("light");
  },
};
