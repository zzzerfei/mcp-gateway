import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { useState } from "react";
import { expect, fn, screen, userEvent, within } from "storybook/test";
import { Button } from "../../basics/Button/Button.tsx";
import { Tag } from "../../basics/Tag/Tag.tsx";
import { SidePanelDetail, type SidePanelDetailProps } from "./SidePanelDetail.tsx";

type DemoProps = Omit<SidePanelDetailProps, "open" | "onOpenChange"> & {
  initialOpen?: boolean;
};

function DetailDemo({ initialOpen = false, ...args }: DemoProps) {
  const [open, setOpen] = useState(initialOpen);

  return (
    <>
      <Button onClick={() => setOpen(true)}>打开详情</Button>
      <SidePanelDetail {...args} open={open} onOpenChange={setOpen} />
    </>
  );
}

const ITEMS = [
  { label: "使用者", value: "bot-support / intern" },
  { label: "Key", value: "mgw_7f3a · 客服中台" },
  { label: "工具", value: "crm__secret.export" },
  { label: "耗时", value: "3ms · 队列 0ms" },
  { label: "结果", value: "FORBIDDEN", tone: "danger" as const },
];

const meta = {
  title: "Composites/SidePanelDetail",
  component: DetailDemo,
  args: {
    title: "调用详情 · req_7f3a91",
    description: "tool_call · 2026-12-05 10:41:58",
    items: ITEMS,
    listLabel: "调用详情",
    onRetry: fn(),
    footer: (
      <>
        <Button variant="secondary">关闭</Button>
        <Button>查看完整审计</Button>
      </>
    ),
  },
} satisfies Meta<typeof DetailDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Open: Story = {
  args: { initialOpen: true },
  play: async () => {
    const dialog = await screen.findByRole("dialog");
    await expect(dialog).toHaveAccessibleName("调用详情 · req_7f3a91");
    await expect(dialog).toHaveAccessibleDescription("tool_call · 2026-12-05 10:41:58");

    await expect(within(dialog).getByText("bot-support / intern")).toBeVisible();
    await expect(within(dialog).getByText("FORBIDDEN")).toBeVisible();
  },
};

export const OpensAndTrapsFocus: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const trigger = canvas.getByRole("button", { name: "打开详情" });

    await userEvent.click(trigger);
    const dialog = await screen.findByRole("dialog");
    // Radix moves focus into the drawer; a detail panel that leaves focus on
    // the list behind it is unusable by keyboard.
    await expect(dialog.contains(document.activeElement)).toBe(true);
  },
};

export const Loading: Story = {
  args: { initialOpen: true, loading: true },
  play: async () => {
    const dialog = await screen.findByRole("dialog");
    await expect(within(dialog).getByRole("status")).toHaveTextContent(
      "调用详情 · req_7f3a91加载中",
    );
  },
};

export const ErrorState: Story = {
  args: { initialOpen: true, error: "详情加载失败，请重试", onRetry: fn() },
  play: async ({ args }) => {
    const dialog = await screen.findByRole("dialog");
    await expect(within(dialog).getByRole("alert")).toHaveTextContent("详情加载失败");

    await userEvent.click(within(dialog).getByRole("button", { name: "重试" }));
    await expect(args.onRetry).toHaveBeenCalledTimes(1);
  },
};

export const WithExtraSection: Story = {
  args: {
    initialOpen: true,
    children: (
      <div className="flex flex-col gap-sm">
        <p className="text-neutral-text-secondary font-sans text-xs">参数摘要（已脱敏）</p>
        <Tag variant="warning" size="sm">
          2 处 PII 已入库前脱敏
        </Tag>
      </div>
    ),
  },
  play: async () => {
    const dialog = await screen.findByRole("dialog");
    await expect(within(dialog).getByText("2 处 PII 已入库前脱敏")).toBeVisible();
  },
};

export const Empty: Story = {
  args: { initialOpen: true, items: [], emptyText: "这次调用没有详情" },
  play: async () => {
    const dialog = await screen.findByRole("dialog");
    await expect(within(dialog).getByText("这次调用没有详情")).toBeVisible();
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
  args: { initialOpen: true },
};
