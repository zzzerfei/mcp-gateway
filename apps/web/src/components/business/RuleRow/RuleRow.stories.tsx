import type { Meta, StoryObj } from "@storybook/tanstack-react";
import type { ReactNode } from "react";
import { expect, within } from "storybook/test";
import { Button } from "../../basics/Button/Button.tsx";
import { RuleRow, type RuleRowProps } from "./RuleRow.tsx";

// RuleRow renders an <li>; a story must provide the list context it will have
// in the permissions page, otherwise axe correctly reports a stray list item.
function RuleList({ children }: { children: ReactNode }) {
  return (
    <ul aria-label="规则列表" className="flex w-full max-w-[44rem] list-none flex-col gap-sm p-0">
      {children}
    </ul>
  );
}

function Demo(props: RuleRowProps) {
  return (
    <RuleList>
      <RuleRow {...props} />
    </RuleList>
  );
}

const meta = {
  title: "Business/RuleRow",
  component: Demo,
  args: {
    effect: "allow",
    pattern: "crm__customer.list",
    memo: "客服查看客户",
  },
} satisfies Meta<typeof Demo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const DenyRule: Story = {
  args: {
    effect: "deny",
    pattern: "crm__secret.*",
    memo: "禁止导出敏感客户数据",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const row = canvas.getByRole("listitem");

    await expect(row).toHaveAttribute("data-state", "default");
    await expect(within(row).getByText("crm__secret.*")).toBeVisible();
    // The visible word is the domain term; screen readers get the meaning.
    await expect(within(row).getByText("效果：拒绝")).toBeInTheDocument();
    await expect(within(row).getByText("禁止导出敏感客户数据")).toBeVisible();

    // Data patterns use the mono stack (DESIGN.md §2).
    const pattern = within(row).getByText("crm__secret.*");
    await expect(getComputedStyle(pattern).fontFamily).toContain("JetBrains Mono");
  },
};

export const AllowRule: Story = {
  args: {
    effect: "allow",
    pattern: "crm__customer.list",
    memo: "客服查看客户",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("效果：允许")).toBeInTheDocument();
  },
};

export const Dirty: Story = {
  args: {
    effect: "allow",
    pattern: "crm__customer.*",
    memo: "为什么加这条（半年后救命）",
    dirty: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const row = canvas.getByRole("listitem");

    await expect(row).toHaveAttribute("data-state", "dirty");
    // "未保存" is textual, not only the red frame.
    await expect(canvas.getByText("未保存")).toBeVisible();
  },
};

export const InvalidRule: Story = {
  args: {
    effect: "deny",
    pattern: "crm__secret.[",
    memo: "禁止导出",
    error: "通配符规则不合法，保存前必须修正",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent("通配符规则不合法");
    await expect(canvas.getByRole("listitem")).toHaveAttribute("data-state", "error");
  },
};

export const WithRowActions: Story = {
  args: {
    effect: "allow",
    pattern: "wiki__*",
    memo: "知识库全文",
    actions: (
      <>
        <Button variant="ghost" size="sm">
          编辑
        </Button>
        <Button variant="ghost" size="sm">
          删除
        </Button>
      </>
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "编辑" })).toBeVisible();
    await expect(canvas.getByRole("button", { name: "删除" })).toBeVisible();
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
  args: {
    effect: "deny",
    pattern: "crm__secret.*",
    memo: "禁止导出敏感客户数据",
    dirty: true,
  },
};
