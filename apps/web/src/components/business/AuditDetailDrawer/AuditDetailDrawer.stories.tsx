import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { useState } from "react";
import { expect, fn, screen, userEvent, within } from "storybook/test";
import {
  AuditDetailDrawer,
  type AuditDetail,
  type AuditDetailDrawerProps,
} from "./AuditDetailDrawer.tsx";

const FORBIDDEN_DETAIL: AuditDetail = {
  requestId: "req_7f3a91",
  event: "tool_call",
  occurredAt: "2026-12-05 10:41:58",
  user: "bot-support",
  role: "intern",
  keyName: "mgw_7f3a",
  keyLabel: "客服中台",
  tool: "crm__secret.export",
  upstream: "crm-gateway",
  durationMs: 3,
  queueMs: 0,
  result: { status: "forbidden" },
  sensitive: true,
  sourceIp: "10.0.8.12",
  argsSummary: '{"customer_id":"C-1024","fields":["name","phone"]}',
  redactedCount: 2,
  redactedFields: ["name", "phone"],
  originalError: "RBAC deny: crm__secret.*",
  safeMessage: "无权调用该工具",
};

const CALL_DETAIL: AuditDetail = {
  requestId: "req_7f3a03",
  event: "tool_call",
  occurredAt: "2026-12-05 10:42:03",
  user: "bot-support",
  role: "intern",
  keyName: "mgw_7f3a",
  keyLabel: "客服中台",
  tool: "crm__customer.list",
  upstream: "crm-gateway",
  durationMs: 142,
  queueMs: 0,
  result: { status: "success", code: "200" },
  sourceIp: "10.0.8.12",
  argsSummary: '{"page":1,"page_size":20}',
  safeMessage: "返回 20 条客户记录",
};

function DrawerDemo({
  initialOpen = true,
  ...args
}: Omit<AuditDetailDrawerProps, "open" | "onOpenChange"> & { initialOpen?: boolean }) {
  const [open, setOpen] = useState(initialOpen);

  return <AuditDetailDrawer {...args} open={open} onOpenChange={setOpen} />;
}

const meta = {
  title: "Business/AuditDetailDrawer",
  component: DrawerDemo,
  args: {
    detail: FORBIDDEN_DETAIL,
    onRetry: fn(),
  },
} satisfies Meta<typeof DrawerDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ForbiddenCall: Story = {
  play: async () => {
    const dialog = await screen.findByRole("dialog", { name: "审计详情 · req_7f3a91" });
    await expect(dialog).toBeVisible();

    // Wireframe S2③: identity, caller/key, call facts, then the outcome.
    await expect(within(dialog).getByText("bot-support / intern")).toBeVisible();
    await expect(within(dialog).getByText(/mgw_7f3a/)).toBeVisible();
    await expect(within(dialog).getByText("crm__secret.export")).toBeVisible();
    await expect(within(dialog).getByText("3ms · 队列 0ms")).toBeVisible();
    await expect(within(dialog).getByText("FORBIDDEN")).toBeVisible();

    // The redaction notice states how many PII fields were masked.
    await expect(within(dialog).getByText("2 处 PII · 已入库前脱敏")).toBeVisible();

    // The args digest is copyable run data, not prose.
    await expect(within(dialog).getByText("参数摘要")).toBeVisible();
    await expect(
      within(dialog).getByText('{"customer_id":"C-1024","fields":["name","phone"]}'),
    ).toBeVisible();

    // The raw error is explicitly internal-only; the model only sees safeMessage.
    await expect(within(dialog).getByText("错误原文（仅审计可见，不进模型）")).toBeVisible();
    await expect(within(dialog).getByText("RBAC deny: crm__secret.*")).toBeVisible();
    await expect(within(dialog).getByText("返回模型")).toBeVisible();
    await expect(within(dialog).getByText("无权调用该工具")).toBeVisible();
    await expect(
      within(dialog).getByText("错误原文只进审计；模型只看到 safeMessage。"),
    ).toBeVisible();
  },
};

export const SuccessfulCall: Story = {
  args: { detail: CALL_DETAIL },
  play: async () => {
    const dialog = await screen.findByRole("dialog", { name: "审计详情 · req_7f3a03" });
    await expect(dialog).toBeVisible();

    await expect(within(dialog).getByText("200")).toBeVisible();
    // No raw error on a successful call, and no redaction claim either.
    await expect(
      within(dialog).queryByText("错误原文（仅审计可见，不进模型）"),
    ).not.toBeInTheDocument();
    await expect(within(dialog).getByText("未命中 PII")).toBeVisible();
    await expect(within(dialog).getByText("返回 20 条客户记录")).toBeVisible();
  },
};

export const RbacWouldForbid: Story = {
  args: {
    detail: {
      ...FORBIDDEN_DETAIL,
      requestId: "req_7f3a55",
      event: "rbac_would_forbid",
      result: { status: "observe" },
      originalError: undefined,
      safeMessage: "影子模式：已放行",
    },
  },
  play: async () => {
    const dialog = await screen.findByRole("dialog", { name: "审计详情 · req_7f3a55" });
    await expect(dialog).toBeVisible();
    await expect(within(dialog).getByText("rbac_would_forbid")).toBeVisible();
    await expect(within(dialog).getByText("observe")).toBeVisible();
  },
};

export const Loading: Story = {
  args: { detail: null, loading: true },
  play: async () => {
    const dialog = await screen.findByRole("dialog", { name: "审计详情" });
    await expect(within(dialog).getByText(/加载中/)).toBeInTheDocument();
  },
};

export const ErrorState: Story = {
  args: { detail: null, error: "审计详情加载失败" },
  play: async ({ args }) => {
    const dialog = await screen.findByRole("dialog", { name: "审计详情" });
    await expect(within(dialog).getByText("审计详情加载失败")).toBeVisible();
    await userEvent.click(within(dialog).getByRole("button", { name: "重试" }));
    await expect(args.onRetry).toHaveBeenCalledTimes(1);
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
  play: async () => {
    const dialog = await screen.findByRole("dialog", { name: "审计详情 · req_7f3a91" });
    await expect(dialog).toBeVisible();
  },
};
