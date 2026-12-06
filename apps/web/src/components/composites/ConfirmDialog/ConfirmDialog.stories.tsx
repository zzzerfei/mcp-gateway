import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { useState } from "react";
import { expect, fn, screen, userEvent, within } from "storybook/test";
import { Button } from "../../basics/Button/Button.tsx";
import { ConfirmDialog, type ConfirmDialogProps } from "./ConfirmDialog.tsx";

type DemoProps = Omit<ConfirmDialogProps, "open" | "onOpenChange"> & {
  initialOpen?: boolean;
};

function ConfirmDemo({ initialOpen = false, ...args }: DemoProps) {
  const [open, setOpen] = useState(initialOpen);

  return (
    <>
      <Button onClick={() => setOpen(true)}>打开确认框</Button>
      <ConfirmDialog {...args} open={open} onOpenChange={setOpen} />
    </>
  );
}

const meta = {
  title: "Composites/ConfirmDialog",
  component: ConfirmDemo,
  args: {
    title: "确认下线工具",
    description: "下线后该工具会从 tools/list 消失，调用返回 TOOL_NOT_FOUND。",
    confirmLabel: "确认下线",
    onConfirm: fn(),
    onCancel: fn(),
  },
} satisfies Meta<typeof ConfirmDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { initialOpen: true },
  play: async () => {
    const dialog = await screen.findByRole("dialog");
    await expect(dialog).toHaveAccessibleName("确认下线工具");
    await expect(dialog).toHaveAccessibleDescription(/TOOL_NOT_FOUND/);
  },
};

export const Danger: Story = {
  args: {
    initialOpen: true,
    tone: "danger",
    title: "确认吊销 Key",
    description: "吊销后立即失效；轮换的旧 Key 仍在宽限期内。",
    confirmLabel: "吊销",
  },
  play: async () => {
    const dialog = await screen.findByRole("dialog");
    const cancel = within(dialog).getByRole("button", { name: "取消" });
    const confirm = within(dialog).getByRole("button", { name: "吊销" });

    // Equal visual weight: same secondary variant and the same width. The
    // danger colour lives on the label, not on a filled primary button.
    await expect(cancel.className).toContain("min-w-20");
    await expect(confirm.className).toContain("min-w-20");
    await expect(confirm.className).toContain("text-status-error-6");
  },
};

export const Confirms: Story = {
  args: { initialOpen: true, onConfirm: fn() },
  play: async ({ args }) => {
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "确认下线" }));
    await expect(args.onConfirm).toHaveBeenCalledTimes(1);
  },
};

export const Cancels: Story = {
  args: { initialOpen: true, onCancel: fn() },
  play: async ({ args }) => {
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "取消" }));
    await expect(args.onCancel).toHaveBeenCalledTimes(1);
  },
};

export const Loading: Story = {
  args: { initialOpen: true, loading: true },
  play: async () => {
    const dialog = await screen.findByRole("dialog");
    await expect(within(dialog).getByRole("button", { name: "确认下线" })).toBeDisabled();
  },
};

export const ErrorState: Story = {
  args: { initialOpen: true, error: "下线失败：该工具仍被 2 个角色引用" },
  play: async () => {
    const dialog = await screen.findByRole("dialog");
    await expect(within(dialog).getByRole("alert")).toHaveTextContent("仍被 2 个角色引用");
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
  args: { initialOpen: true, tone: "danger" },
};
