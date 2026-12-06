import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { ImpactPopover, type ImpactPopoverData } from "./ImpactPopover.tsx";

const DENIED: ImpactPopoverData = {
  toolName: "crm__secret.export",
  ruleCount: 5,
  decision: "denied",
  summary: "受 5 条规则影响 · 敏感",
  hits: [
    {
      effect: "deny",
      pattern: "crm__secret.*",
      role: "intern",
      note: "deny 组前置，先于 allow 命中",
    },
    {
      effect: "allow",
      pattern: "crm__customer.*",
      role: "support",
      note: "命中前先被 deny 拦下",
    },
    { effect: "allow", pattern: "*", role: "admin", note: "放行" },
  ],
  blockedLastHour: 47,
  callsLastHour: 3,
  failuresLastHour: 1,
};

const ALLOWED: ImpactPopoverData = {
  toolName: "crm__customer.list",
  ruleCount: 2,
  decision: "allowed",
  summary: "受 2 条规则影响",
  hits: [
    { effect: "allow", pattern: "crm__customer.*", role: "support", note: "命中即放行" },
    { effect: "allow", pattern: "*", role: "admin", note: "放行" },
  ],
  blockedLastHour: 0,
  callsLastHour: 128,
  failuresLastHour: 0,
};

const meta = {
  title: "Business/ImpactPopover",
  component: ImpactPopover,
  args: {
    data: DENIED,
    onOpenPermissions: fn(),
  },
} satisfies Meta<typeof ImpactPopover>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OpensOnHover: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const trigger = canvas.getByRole("button", { name: /crm__secret\.export 的规则影响/ });

    await userEvent.hover(trigger);
    const popover = await screen.findByRole("dialog", { name: "crm__secret.export 规则影响" });
    // Radix positions the popper before it becomes visible; findByRole can
    // resolve on the frame before that, so wait for visibility explicitly.
    await waitFor(() => expect(popover).toBeVisible());

    await expect(popover).toHaveTextContent("受 5 条规则影响 · 敏感");
    // The hit chain must name effect, pattern and role; the memo explains why.
    await expect(within(popover).getByText("crm__secret.*")).toBeVisible();
    await expect(within(popover).getByText(/intern/)).toBeVisible();
    await expect(within(popover).getByText("命中前先被 deny 拦下")).toBeVisible();
    await expect(within(popover).getByText("近 1h 拦截 47 次")).toBeVisible();
    await expect(within(popover).getByText("近 1h 调用 3 · 失败 1")).toBeVisible();
  },
};

export const AllowedTool: Story = {
  args: { data: ALLOWED },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /crm__customer\.list 的规则影响/ }));

    const popover = await screen.findByRole("dialog", { name: "crm__customer.list 规则影响" });
    await waitFor(() => expect(popover).toBeVisible());
    await expect(within(popover).getByText("已放行")).toBeVisible();
    await expect(within(popover).getByText("近 1h 拦截 0 次")).toBeVisible();
  },
};

export const OpensOnKeyboardAndEscCloses: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const trigger = canvas.getByRole("button", { name: /crm__secret\.export 的规则影响/ });

    trigger.focus();
    await expect(trigger).toHaveFocus();
    await userEvent.keyboard("{Enter}");

    const popover = await screen.findByRole("dialog", { name: "crm__secret.export 规则影响" });
    await waitFor(() => expect(popover).toBeVisible());

    // Radix owns Esc and outside-click dismissal; the story pins the contract.
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  },
};

export const ClosesOnNavigation: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const trigger = canvas.getByRole("button", { name: /crm__secret\.export 的规则影响/ });

    await userEvent.click(trigger);
    const popover = await screen.findByRole("dialog", { name: "crm__secret.export 规则影响" });
    await waitFor(() => expect(popover).toBeVisible());

    await userEvent.click(within(popover).getByRole("button", { name: /打开权限矩阵/ }));

    await expect(args.onOpenPermissions).toHaveBeenCalledTimes(1);
    // Navigating away must not leave a floating layer over the next screen.
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.hover(canvas.getByRole("button", { name: /crm__secret\.export 的规则影响/ }));
    const popover = await screen.findByRole("dialog", { name: "crm__secret.export 规则影响" });
    await waitFor(() => expect(popover).toBeVisible());
  },
};
