import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { useState } from "react";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { KeyRevealDialog, type KeyRevealDialogProps } from "./KeyRevealDialog.tsx";

const PLAINTEXT_KEY = "mgw_live_7f3a9c2e4b8d1f6a";

function DialogDemo({
  initialOpen = true,
  ...args
}: Omit<KeyRevealDialogProps, "open" | "onOpenChange"> & { initialOpen?: boolean }) {
  const [open, setOpen] = useState(initialOpen);

  return <KeyRevealDialog {...args} open={open} onOpenChange={setOpen} />;
}

const meta = {
  title: "Business/KeyRevealDialog",
  component: DialogDemo,
  args: {
    plaintextKey: PLAINTEXT_KEY,
    owner: "bot-support",
    role: "intern",
    label: "客服中台",
    expiresInDays: 90,
    onConfirm: fn(),
    copy: fn(),
  },
} satisfies Meta<typeof DialogDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Issue: Story = {
  play: async ({ args }) => {
    const dialog = await screen.findByRole("dialog", { name: "API Key 已签发" });
    await waitFor(() => expect(dialog).toBeVisible());

    await expect(
      within(dialog).getByText("明文只出现这一次 · 关闭后无法再次查看，只能轮换"),
    ).toBeVisible();
    await expect(within(dialog).getByText(PLAINTEXT_KEY)).toBeVisible();

    // The warning is the point of the screen: a one-time plaintext must not be
    // pasted into a chat or a ticket.
    await expect(
      within(dialog).getByText("不要贴进聊天 / 工单 · 服务端只存 SHA-256，明文不落库"),
    ).toBeVisible();

    // Key metadata tells the operator what they are about to hand out.
    await expect(within(dialog).getByText("bot-support")).toBeVisible();
    await expect(within(dialog).getByText("intern")).toBeVisible();
    await expect(within(dialog).getByText("客服中台")).toBeVisible();
    await expect(within(dialog).getByText("90 天")).toBeVisible();

    await userEvent.click(within(dialog).getByRole("button", { name: "我已妥善保存" }));
    await expect(args.onConfirm).toHaveBeenCalledTimes(1);
  },
};

export const CopyPlaintext: Story = {
  play: async ({ args }) => {
    const dialog = await screen.findByRole("dialog", { name: "API Key 已签发" });
    await waitFor(() => expect(dialog).toBeVisible());

    await userEvent.click(within(dialog).getByRole("button", { name: "复制" }));
    await waitFor(() => expect(args.copy).toHaveBeenCalledWith(PLAINTEXT_KEY));
    await expect(within(dialog).getByRole("button", { name: "已复制" })).toBeInTheDocument();
  },
};

export const Rotate: Story = {
  args: { variant: "rotate" },
  play: async () => {
    const dialog = await screen.findByRole("dialog", { name: "API Key 已轮换" });
    await waitFor(() => expect(dialog).toBeVisible());

    await expect(within(dialog).getByText("轮换可设置宽限期，让旧 Key 平滑失效")).toBeVisible();
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
};
