import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { useState } from "react";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { Button } from "../../basics/Button/Button.tsx";
import { RuleRow } from "../RuleRow/RuleRow.tsx";
import {
  ImpactPreviewDrawer,
  type ImpactPreviewData,
  type ImpactPreviewDrawerProps,
} from "./ImpactPreviewDrawer.tsx";

const IMPACT: ImpactPreviewData = {
  beforeVisible: 412,
  afterVisible: 430,
  affectedKeyCount: 7,
  callsLast7d: 2391,
  blocked: 84,
  newlyAllowed: 12,
  gained: [
    { pattern: "crm__customer.export", callsPerWeek: 6 },
    { pattern: "wiki__page.move", callsPerWeek: 0 },
    { pattern: "db__slow_query", callsPerWeek: 2 },
  ],
  gainedTotal: 18,
  lost: [
    { pattern: "crm__customer.list", callsPerWeek: 62 },
    { pattern: "crm__secret.export", callsPerWeek: 47, sensitive: true },
    { pattern: "crm__secret.read" },
    { pattern: "crm__secret.write" },
  ],
  lostTotal: 4,
  affectedTools: [
    { name: "crm__customer.list", ruleCount: 3 },
    { name: "crm__secret.export", ruleCount: 5 },
  ],
  dailyCalls: [
    { label: "12-01", value: 280 },
    { label: "12-02", value: 340 },
    { label: "12-03", value: 310 },
    { label: "12-04", value: 460 },
    { label: "12-05", value: 390 },
    { label: "12-06", value: 320 },
    { label: "12-07", value: 291 },
  ],
  affectedKeys: [
    { id: "k1", name: "bot-support", hint: "mgw_7f3a" },
    { id: "k2", name: "ops-bot", hint: "mgw_91c2" },
  ],
};

function PreviewDemo({
  initialOpen = true,
  ...args
}: Omit<ImpactPreviewDrawerProps, "open" | "onOpenChange"> & { initialOpen?: boolean }) {
  const [open, setOpen] = useState(initialOpen);

  return <ImpactPreviewDrawer {...args} open={open} onOpenChange={setOpen} />;
}

const meta = {
  title: "Business/ImpactPreviewDrawer",
  component: PreviewDemo,
  args: {
    roleName: "intern",
    impact: IMPACT,
    onApply: fn(),
    onRollback: fn(),
    onRetry: fn(),
    onOpenChanges: fn(),
  },
} satisfies Meta<typeof PreviewDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const DryRun: Story = {
  play: async () => {
    const dialog = await screen.findByRole("dialog", { name: "影响面预演 · intern" });
    await waitFor(() => expect(dialog).toBeVisible());

    // AC-UI-3: 412 / 430 / 7 visible before applying.
    await expect(within(dialog).getByText("412")).toBeVisible();
    await expect(within(dialog).getByText("430")).toBeVisible();
    await expect(within(dialog).getByText("7")).toBeVisible();
    await expect(within(dialog).getByText("变更前可见")).toBeVisible();
    await expect(within(dialog).getByText("变更后可见")).toBeVisible();
    // "受影响 Key" is both the stat label and the section heading.
    await expect(within(dialog).getAllByText("受影响 Key")).toHaveLength(2);
    await expect(within(dialog).getByRole("region", { name: "受影响 Key" })).toBeVisible();

    // The 7d band is the "who loses what" sentence.
    await expect(within(dialog).getByText("近 7d 该角色实际调用 2,391 次")).toBeVisible();
    await expect(within(dialog).getByText("将屏蔽 84 · 新放开 12")).toBeVisible();

    await expect(within(dialog).getByText("新增可见（18）")).toBeVisible();
    await expect(within(dialog).getByText("失去可见（4）")).toBeVisible();
    await expect(within(dialog).getByText("+15 更多")).toBeVisible();
    await expect(within(dialog).getByText("crm__customer.export")).toBeVisible();
    await expect(within(dialog).getByText("crm__secret.read")).toBeVisible();

    // Affected tools and keys are the actionable tail of the preview.
    await expect(within(dialog).getByText("受影响工具")).toBeVisible();
    await expect(within(dialog).getByText("bot-support")).toBeVisible();
    await expect(within(dialog).getByText("ops-bot")).toBeVisible();
    await expect(within(dialog).getByText(/mgw_7f3a/)).toBeVisible();

    await expect(within(dialog).getByRole("button", { name: "再想想" })).toBeVisible();
    await expect(within(dialog).getByRole("button", { name: "应用规则" })).toBeVisible();
  },
};

export const ApplyAndDismiss: Story = {
  play: async ({ args }) => {
    const dialog = await screen.findByRole("dialog", { name: "影响面预演 · intern" });
    await waitFor(() => expect(dialog).toBeVisible());

    await userEvent.click(within(dialog).getByRole("button", { name: "应用规则" }));
    await expect(args.onApply).toHaveBeenCalledTimes(1);

    await userEvent.click(within(dialog).getByRole("button", { name: "再想想" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  },
};

export const Applied: Story = {
  args: { variant: "applied", appliedAt: "2026-12-05 10:42" },
  play: async ({ args }) => {
    const dialog = await screen.findByRole("dialog", { name: "影响面预演 · intern" });
    await waitFor(() => expect(dialog).toBeVisible());

    // The same drawer now shows the applied state and the rollback doorway.
    await expect(within(dialog).getByText(/规则已应用/)).toBeVisible();
    await expect(dialog).toHaveTextContent("2026-12-05 10:42");

    await userEvent.click(within(dialog).getByRole("button", { name: "回滚此变更" }));
    await expect(args.onRollback).toHaveBeenCalledTimes(1);
  },
};

export const OverlaysPageAndKeepsDraft: Story = {
  render: (args) => {
    function PageWithDraft() {
      const [open, setOpen] = useState(false);

      return (
        <div className="flex max-w-[56rem] flex-col gap-md">
          <ul aria-label="草稿规则" className="flex list-none flex-col gap-sm p-0">
            <RuleRow
              effect="allow"
              pattern="crm__customer.*"
              memo="为什么加这条（半年后救命）"
              dirty
            />
          </ul>
          <div>
            <Button onClick={() => setOpen(true)}>保存并预览</Button>
          </div>
          <ImpactPreviewDrawer {...args} open={open} onOpenChange={setOpen} />
        </div>
      );
    }

    return <PageWithDraft />;
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const draft = canvasElement.querySelector('[data-state="dirty"]');
    const trigger = canvas.getByRole("button", { name: "保存并预览" });
    await expect(draft).toHaveTextContent("未保存");

    await userEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "影响面预演 · intern" });
    await waitFor(() => expect(dialog).toBeVisible());

    // The drawer overlays the page; it does not navigate or unmount the draft.
    // The modal marks the background aria-hidden, so assert on the elements
    // captured before opening rather than querying the a11y tree again.
    await expect(draft).toHaveTextContent("未保存");
    await expect(trigger).toBeInTheDocument();
  },
};

export const Loading: Story = {
  args: { loading: true },
  play: async () => {
    const dialog = await screen.findByRole("dialog", { name: "影响面预演 · intern" });
    await expect(within(dialog).getByRole("status")).toHaveTextContent("影响面预演 · intern加载中");
  },
};

export const ErrorState: Story = {
  args: { error: "影响面计算失败，请重试" },
  play: async ({ args }) => {
    const dialog = await screen.findByRole("dialog", { name: "影响面预演 · intern" });
    await expect(within(dialog).getByRole("alert")).toHaveTextContent("影响面计算失败");

    await userEvent.click(within(dialog).getByRole("button", { name: "重试" }));
    await expect(args.onRetry).toHaveBeenCalledTimes(1);
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
};
