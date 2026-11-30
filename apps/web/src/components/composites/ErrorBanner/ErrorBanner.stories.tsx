import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, fn, userEvent, within } from "storybook/test";
import { ErrorBanner } from "./ErrorBanner.tsx";

const meta = {
  title: "Composites/ErrorBanner",
  component: ErrorBanner,
  args: { message: "加载待办失败" },
} satisfies Meta<typeof ErrorBanner>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NotRetryable: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // role=alert is what announces the failure the moment it renders; a
    // red box with no role is invisible to a screen reader.
    await expect(canvas.getByRole("alert")).toHaveTextContent("加载待办失败");

    // Omitting onRetry must omit the button, not render a dead one.
    await expect(canvas.queryByRole("button")).not.toBeInTheDocument();
  },
};

export const Retryable: Story = {
  args: { onRetry: fn() },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "重试" }));
    await expect(args.onRetry).toHaveBeenCalledTimes(1);
  },
};

export const LongMessage: Story = {
  args: {
    message: "服务器返回了一个很长的错误信息，用来确认文案换行时不会把重试按钮挤出容器之外。",
    onRetry: fn(),
  },
};
