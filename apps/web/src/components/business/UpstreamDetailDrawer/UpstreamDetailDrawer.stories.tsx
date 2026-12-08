import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { useState } from "react";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { Button } from "../../basics/Button/Button.tsx";
import {
  UpstreamDetailDrawer,
  type UpstreamDetail,
  type UpstreamDetailDrawerProps,
} from "./UpstreamDetailDrawer.tsx";

type DemoProps = Omit<UpstreamDetailDrawerProps, "open" | "onOpenChange"> & {
  initialOpen?: boolean;
};

function Demo({ initialOpen = false, ...args }: DemoProps) {
  const [open, setOpen] = useState(initialOpen);
  return <UpstreamDetailDrawer {...args} open={open} onOpenChange={setOpen} />;
}

const DETAIL: UpstreamDetail = {
  name: "strict-e2e",
  displayName: "内部 CRM",
  url: "https://crm.internal.example.com/mcp",
  transport: "http",
  sensitivity: "high",
  status: "breaker",
  lastCheckedText: "12s 前",
  lastError: "连接超时（已脱敏）",
  hasHeaders: true,
  breaker: {
    state: "open",
    consecutiveFailures: 5,
    failureThreshold: 5,
    timeline: ["closed", "closed", "half-open", "open", "open"],
  },
};

const meta = {
  title: "Business/UpstreamDetailDrawer",
  component: Demo,
  args: {
    upstream: DETAIL,
    canWrite: true,
    onTest: fn(),
    onEdit: fn(),
    onRetry: fn(),
  },
} satisfies Meta<typeof Demo>;

export default meta;
type Story = StoryObj<typeof meta>;

// AC-18: the drawer is the one place that answers "why is this upstream
// unusable" — URL, probe time, credentials, breaker and the redacted error.
export const FullDetail: Story = {
  args: { initialOpen: true },
  play: async () => {
    const dialog = await screen.findByRole("dialog");
    await expect(dialog).toHaveAccessibleName("上游详情 · strict-e2e");

    await expect(within(dialog).getByText("https://crm.internal.example.com/mcp")).toBeVisible();
    await expect(within(dialog).getByText("12s 前")).toBeVisible();
    await expect(within(dialog).getByText("已配置")).toBeVisible();
    await expect(within(dialog).getByText("连接超时（已脱敏）")).toBeVisible();
    await expect(within(dialog).getByText("5 / 5")).toBeVisible();

    // AC-18: the read-only drawer only offers test + edit. Offline/restore stay
    // in the row actions, where the consequence can be confirmed.
    await expect(within(dialog).getByRole("button", { name: "测试连接" })).toBeVisible();
    await expect(within(dialog).getByRole("button", { name: "编辑" })).toBeVisible();
    await expect(within(dialog).queryByRole("button", { name: /下线|恢复/ })).toBeNull();
  },
};

// AC-UI-4: five breaker segments, oldest to newest, each 18×4px.
export const BreakerTimeline: Story = {
  args: { initialOpen: true },
  play: async () => {
    const dialog = await screen.findByRole("dialog");
    const timeline = within(dialog).getByRole("list", { name: /熔断时间线/ });
    const segments = timeline.querySelectorAll("li");

    await expect(segments).toHaveLength(5);
    await expect(getComputedStyle(segments[0]).width).toBe("18px");
    await expect(getComputedStyle(segments[0]).height).toBe("4px");
    await expect(segments[4]).toHaveAttribute("data-state", "open");
    await expect(segments[0]).toHaveAttribute("data-state", "closed");
  },
};

// AC-12: the drawer repeats the same composite state the list row shows.
export const UnknownStatus: Story = {
  args: {
    initialOpen: true,
    upstream: {
      ...DETAIL,
      status: "unknown",
      lastCheckedText: null,
      lastError: null,
      hasHeaders: false,
      breaker: null,
    },
  },
  play: async () => {
    const dialog = await screen.findByRole("dialog");
    await expect(within(dialog).getByText("未探测")).toBeVisible();
    await expect(within(dialog).getByText("尚未探测")).toBeVisible();
    await expect(within(dialog).getByText("未配置")).toBeVisible();
    // Breaker data unavailable must not invent a state or block the drawer.
    await expect(within(dialog).queryByText("熔断状态")).toBeNull();
  },
};

// AC-23: a viewer sees health and credentials, but every write affordance is
// absent — not disabled, absent.
export const ViewerReadOnly: Story = {
  args: { initialOpen: true, canWrite: false },
  play: async () => {
    const dialog = await screen.findByRole("dialog");
    await expect(within(dialog).getByText("https://crm.internal.example.com/mcp")).toBeVisible();
    await expect(within(dialog).queryByRole("button", { name: "测试连接" })).toBeNull();
    await expect(within(dialog).queryByRole("button", { name: "编辑" })).toBeNull();
  },
};

export const OfflineUpstream: Story = {
  args: {
    initialOpen: true,
    upstream: {
      ...DETAIL,
      status: "offline",
      lastError: null,
      breaker: { state: "closed", consecutiveFailures: 0, failureThreshold: 5 },
    },
  },
  play: async () => {
    const dialog = await screen.findByRole("dialog");
    await expect(within(dialog).getByText("已下线")).toBeVisible();
    await expect(within(dialog).getByText("无记录")).toBeVisible();
  },
};

// AC-13: the error is displayed verbatim; redaction happened before storage,
// so the drawer must not re-expose anything by formatting it differently.
export const RedactedError: Story = {
  args: {
    initialOpen: true,
    upstream: {
      ...DETAIL,
      status: "degraded",
      lastError: "上游返回 401（凭据可能已失效；原始地址已隐藏）",
      breaker: { state: "closed", consecutiveFailures: 1, failureThreshold: 5 },
    },
  },
  play: async () => {
    const dialog = await screen.findByRole("dialog");
    await expect(
      within(dialog).getByText("上游返回 401（凭据可能已失效；原始地址已隐藏）"),
    ).toBeVisible();
  },
};

export const Loading: Story = {
  args: { initialOpen: true, upstream: null, loading: true },
  play: async () => {
    const dialog = await screen.findByRole("dialog");
    await expect(within(dialog).getByRole("status")).toHaveTextContent("上游详情加载中");
  },
};

export const ErrorState: Story = {
  args: { initialOpen: true, upstream: null, error: "详情加载失败，请重试" },
  play: async ({ args }) => {
    const dialog = await screen.findByRole("dialog");
    await expect(within(dialog).getByRole("alert")).toHaveTextContent("详情加载失败");
    await userEvent.click(within(dialog).getByRole("button", { name: "重试" }));
    await expect(args.onRetry).toHaveBeenCalledTimes(1);
  },
};

// AC-18 focus contract: Esc closes the drawer and returns focus to the row
// action that opened it, so keyboard users do not restart from the page top.
export const EscReturnsFocusToTrigger: Story = {
  args: { initialOpen: false, trigger: <Button>打开详情</Button> },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const trigger = canvas.getByRole("button", { name: "打开详情" });

    await userEvent.click(trigger);
    const dialog = await screen.findByRole("dialog");
    await userEvent.keyboard("{Escape}");

    await waitFor(async () => {
      await expect(dialog).not.toBeInTheDocument();
      await expect(trigger).toHaveFocus();
    });
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
  args: { initialOpen: true },
};
