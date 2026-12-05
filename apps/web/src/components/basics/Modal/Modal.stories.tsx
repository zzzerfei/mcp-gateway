import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { useState } from "react";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import { Button } from "../Button/Button.tsx";
import { TextInput } from "../TextInput/TextInput.tsx";
import { Modal, type ModalProps } from "./Modal.tsx";

function ModalDemo({ initialOpen = false, ...args }: ModalProps & { initialOpen?: boolean }) {
  const [open, setOpen] = useState(initialOpen);

  return (
    <Modal
      {...args}
      trigger={<Button>{initialOpen ? "重新打开" : "打开弹窗"}</Button>}
      open={open}
      onOpenChange={setOpen}
    />
  );
}

const meta = {
  title: "Basics/Modal",
  component: Modal,
  args: {
    open: false,
    onOpenChange: () => {},
    title: "新建条目",
    description: "填写名称后保存，可稍后修改。",
    variant: "form",
    size: "md",
    children: <TextInput label="名称" placeholder="输入名称" />,
    footer: (
      <>
        <Button variant="secondary">取消</Button>
        <Button>保存</Button>
      </>
    ),
  },
  render: (args) => <ModalDemo {...args} />,
} satisfies Meta<typeof Modal>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = {
  render: (args) => <ModalDemo {...args} initialOpen={false} />,
};

export const OpenForm: Story = {
  render: (args) => <ModalDemo {...args} initialOpen />,
  play: async () => {
    const dialog = await screen.findByRole("dialog");
    await expect(dialog).toHaveAccessibleName("新建条目");
    await expect(dialog).toHaveAccessibleDescription("填写名称后保存，可稍后修改。");
  },
};

export const Confirm: Story = {
  args: {
    title: "确认删除条目",
    description: "删除后不可恢复，确定继续吗？",
    variant: "confirm",
    size: "sm",
    children: null,
    footer: (
      <>
        {/* Equal weight on purpose: the dangerous action must not be the most
            visually inviting button on screen (DESIGN.md §3). */}
        <Button variant="secondary">取消</Button>
        <Button variant="secondary">确认删除</Button>
      </>
    ),
  },
  render: (args) => <ModalDemo {...args} initialOpen />,
};

export const SmallSize: Story = {
  args: { size: "sm", children: null },
  render: (args) => <ModalDemo {...args} initialOpen />,
};

export const LargeSize: Story = {
  args: { size: "lg" },
  render: (args) => <ModalDemo {...args} initialOpen />,
};

export const OpensTrapsFocusAndEscCloses: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const trigger = canvas.getByRole("button", { name: "打开弹窗" });

    await userEvent.click(trigger);
    const dialog = await screen.findByRole("dialog");
    await expect(dialog).toHaveAccessibleName("新建条目");

    // Focus must move into the dialog; a modal that leaves focus behind is
    // unusable by keyboard even if it looks right.
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));

    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    // Radix restores focus to the trigger after close.
    await waitFor(() => expect(trigger).toHaveFocus());
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
  args: { size: "md" },
  render: (args) => <ModalDemo {...args} initialOpen />,
};
