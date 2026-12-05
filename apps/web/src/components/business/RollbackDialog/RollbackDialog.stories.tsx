import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { useState } from "react";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { RollbackDialog, type RollbackDialogProps } from "./RollbackDialog.tsx";

function DialogDemo({
  initialOpen = true,
  ...args
}: Omit<RollbackDialogProps, "open" | "onOpenChange"> & { initialOpen?: boolean }) {
  const [open, setOpen] = useState(initialOpen);

  return <RollbackDialog {...args} open={open} onOpenChange={setOpen} />;
}

const meta = {
  title: "Business/RollbackDialog",
  component: DialogDemo,
  args: {
    title: "回滚角色规则 · intern",
    snapshotAt: "2026-12-05 10:42",
    current: { visible: 430, ruleCount: 21 },
    target: { visible: 412, ruleCount: 20 },
    affectedCallsLast7d: 84,
    affectedKeys: 7,
    onConfirm: fn(),
    onCancel: fn(),
  },
} satisfies Meta<typeof DialogDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ args }) => {
    const dialog = await screen.findByRole("dialog", { name: "回滚角色规则 · intern" });
    await waitFor(() => expect(dialog).toBeVisible());

    // Wireframe S3⑤: the snapshot point and both sides of the diff.
    await expect(
      within(dialog).getByText("将恢复到 2026-12-05 10:42 变更之前的快照"),
    ).toBeVisible();
    await expect(within(dialog).getByText("当前")).toBeVisible();
    await expect(within(dialog).getByText("回滚后")).toBeVisible();
    await expect(within(dialog).getAllByText("可见工具")).toHaveLength(2);
    await expect(within(dialog).getAllByText("规则数")).toHaveLength(2);
    await expect(within(dialog).getByText("430")).toBeVisible();
    await expect(within(dialog).getByText("412")).toBeVisible();

    // The impact band is the sentence that makes the user pause.
    await expect(
      within(dialog).getByText("受影响调用（近 7d）84 次 · 受影响 Key 7 个"),
    ).toBeVisible();
    await expect(
      within(dialog).getByText("回滚本身会写入一条新的变更记录，不删除原记录。"),
    ).toBeVisible();

    // DESIGN.md §3: the dangerous action is not dressed up as the primary CTA.
    const cancel = within(dialog).getByRole("button", { name: "取消" });
    const confirm = within(dialog).getByRole("button", { name: "确认回滚" });
    await expect(cancel.className).toContain("min-w-20");
    await expect(confirm.className).toContain("min-w-20");
    await expect(confirm.className).not.toContain("bg-primary-6");

    await userEvent.click(confirm);
    await expect(args.onConfirm).toHaveBeenCalledTimes(1);

    await userEvent.click(cancel);
    await expect(args.onCancel).toHaveBeenCalledTimes(1);
  },
};

export const Loading: Story = {
  args: { loading: true },
  play: async () => {
    const dialog = await screen.findByRole("dialog", { name: "回滚角色规则 · intern" });
    await waitFor(() => expect(dialog).toBeVisible());
    await expect(within(dialog).getByRole("button", { name: "取消" })).toBeDisabled();
  },
};

export const ErrorState: Story = {
  args: { error: "回滚失败：规则版本已变化，请重新预演" },
  play: async () => {
    const dialog = await screen.findByRole("dialog", { name: "回滚角色规则 · intern" });
    await waitFor(() => expect(dialog).toBeVisible());
    const banner = await within(dialog).findByRole("alert");
    await expect(banner).toHaveTextContent("回滚失败：规则版本已变化，请重新预演");
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
};
