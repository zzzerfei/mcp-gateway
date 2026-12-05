import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { CopyButton } from "./CopyButton.tsx";

const meta = {
  title: "Basics/CopyButton",
  component: CopyButton,
  args: {
    text: "example-value-7f3a91c2",
    copy: fn(async () => {}),
    onCopied: fn(),
  },
} satisfies Meta<typeof CopyButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Icon: Story = {};

export const Text: Story = { args: { variant: "text" } };

export const Disabled: Story = {
  args: { disabled: true },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "复制" }));
    await expect(args.copy).not.toHaveBeenCalled();
  },
};

export const CopiesAndConfirms: Story = {
  play: async ({ canvasElement, args }) => {
    const button = within(canvasElement).getByRole("button", { name: "复制" });

    await userEvent.click(button);

    await expect(args.copy).toHaveBeenCalledWith("example-value-7f3a91c2");
    await expect(args.onCopied).toHaveBeenCalledTimes(1);
    // Copying is only useful if the user gets confirmation they can perceive.
    await expect(button).toHaveAccessibleName("已复制");
  },
};

export const CopiedStateResets: Story = {
  args: { resetDelayMs: 50 },
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole("button", { name: "复制" });

    await userEvent.click(button);
    await expect(button).toHaveAccessibleName("已复制");

    // The delay is configurable precisely so this assertion can be fast.
    await waitFor(() => expect(button).toHaveAccessibleName("复制"));
  },
};
