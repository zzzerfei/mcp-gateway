import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, fn, within } from "storybook/test";
import { Button } from "../../basics/Button/Button.tsx";
import { PageHeader } from "./PageHeader.tsx";

const meta = {
  title: "Composites/PageHeader",
  component: PageHeader,
  args: {
    title: "权限矩阵",
    breadcrumb: "ACCESS CONTROL / RBAC",
    description: "RBAC 通配符：首条命中 · deny 组前置 · 无命中即拒绝。",
  },
} satisfies Meta<typeof PageHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The page's only h1 — PageShell's topbar title is not a heading.
    await expect(canvas.getByRole("heading", { level: 1, name: "权限矩阵" })).toBeVisible();
    await expect(canvas.getByText("ACCESS CONTROL / RBAC")).toBeVisible();
  },
};

export const WithActions: Story = {
  args: {
    actions: (
      <>
        <Button variant="secondary" size="sm">
          影子
        </Button>
        <Button size="sm" onClick={fn()}>
          新建角色
        </Button>
      </>
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "新建角色" })).toBeVisible();
  },
};

export const TitleOnly: Story = {
  args: { breadcrumb: undefined, description: undefined },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
  args: {
    actions: (
      <Button size="sm" onClick={fn()}>
        新建角色
      </Button>
    ),
  },
};
