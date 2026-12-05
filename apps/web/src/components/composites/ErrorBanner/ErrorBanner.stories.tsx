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

export const WithTitleAndExit: Story = {
  args: {
    title: "工具目录加载失败",
    message: "上游返回了 502，列表暂时为空。",
    onRetry: fn(),
    action: { label: "去上游服务", onClick: fn() },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    await expect(canvas.getByText("工具目录加载失败")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "去上游服务" }));
    // The banner offers a retry and an exit; the exit is not a second retry.
    await expect(args.action?.onClick).toHaveBeenCalledTimes(1);
  },
};

export const WarningDoesNotInterrupt: Story = {
  args: { variant: "warning", message: "该角色绑定了 3 个即将过期的 Key。" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // A warning is a status, not an alert: only failures interrupt.
    await expect(canvas.getByRole("status")).toHaveTextContent("3 个即将过期的 Key");
    await expect(canvas.queryByRole("alert")).not.toBeInTheDocument();
  },
};

export const Info: Story = {
  args: { variant: "info", message: "预演只读：不会落库，也不会广播。" },
};

export const LongMessage: Story = {
  args: {
    message: "服务器返回了一个很长的错误信息，用来确认文案换行时不会把重试按钮挤出容器之外。",
    onRetry: fn(),
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
  args: { variant: "error", message: "加载待办失败", onRetry: fn() },
};
