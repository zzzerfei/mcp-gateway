import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { useState } from "react";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import { Button } from "../Button/Button.tsx";
import { StatusDot } from "../StatusDot/StatusDot.tsx";
import { Tag } from "../Tag/Tag.tsx";
import { Drawer, type DrawerProps } from "./Drawer.tsx";

function DrawerDemo({ initialOpen = false, ...args }: DrawerProps & { initialOpen?: boolean }) {
  const [open, setOpen] = useState(initialOpen);

  return (
    <Drawer {...args} trigger={<Button>打开抽屉</Button>} open={open} onOpenChange={setOpen} />
  );
}

const meta = {
  title: "Basics/Drawer",
  component: Drawer,
  args: {
    open: false,
    onOpenChange: () => {},
    title: "详情 · 条目一",
    description: "查看该条目的完整信息与操作",
    variant: "right",
    size: "md",
    children: (
      <div className="flex flex-col gap-3">
        <StatusDot status="healthy" label="状态正常" />
        <p className="text-neutral-text-secondary text-sm">
          包含 430 项，其中 4 项不可用，3 项待确认。
        </p>
        <div className="flex flex-wrap gap-2">
          <Tag size="sm" variant="success">
            新增 18 项
          </Tag>
          <Tag size="sm" variant="danger">
            移除 4 项
          </Tag>
        </div>
      </div>
    ),
    footer: (
      <>
        <Button variant="secondary">取消</Button>
        <Button>应用变更</Button>
      </>
    ),
  },
  render: (args) => <DrawerDemo {...args} />,
} satisfies Meta<typeof Drawer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = {
  render: (args) => <DrawerDemo {...args} initialOpen={false} />,
};

export const OpenRight: Story = {
  render: (args) => <DrawerDemo {...args} initialOpen />,
  play: async () => {
    const dialog = await screen.findByRole("dialog");
    await expect(dialog).toHaveAccessibleName("详情 · 条目一");
    await expect(dialog).toHaveAccessibleDescription("查看该条目的完整信息与操作");
  },
};

export const FullScreenOnMobile: Story = {
  args: { variant: "full-screen-mobile", size: "lg" },
  render: (args) => <DrawerDemo {...args} initialOpen />,
};

export const NoOverlay: Story = {
  // Side detail panels (impact preview, audit detail) keep the page visible
  // behind them; only the scrim is removed, the focus trap remains.
  args: { overlay: "none" },
  render: (args) => <DrawerDemo {...args} initialOpen />,
  play: async () => {
    const dialog = await screen.findByRole("dialog");
    await expect(dialog).toBeVisible();
  },
};

export const OpensTrapsFocusAndEscCloses: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const trigger = canvas.getByRole("button", { name: "打开抽屉" });

    await userEvent.click(trigger);
    const dialog = await screen.findByRole("dialog");

    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));

    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
  render: (args) => <DrawerDemo {...args} initialOpen />,
};
