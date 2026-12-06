import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, fn, userEvent, within } from "storybook/test";
import { ForbiddenState } from "./ForbiddenState.tsx";

const meta = {
  title: "Composites/ForbiddenState",
  component: ForbiddenState,
  args: {
    description: "查看者不能访问用户管理。",
    onBack: fn(),
  },
} satisfies Meta<typeof ForbiddenState>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Page: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { name: "无权限" })).toBeVisible();
    await expect(canvas.getByText("查看者不能访问用户管理。")).toBeVisible();

    // AC-UI-3: the error accent is a left line on the 403 card only.
    const section = canvasElement.querySelector("section") as HTMLElement;
    const style = getComputedStyle(section);
    await expect(style.borderLeftWidth).toBe("4px");
    await expect(style.borderTopWidth).toBe("1px");

    // The page variant stacks content; the back action must stay a button-sized
    // control instead of stretching to the card width.
    const back = canvas.getByRole("button", { name: "返回仪表盘" });
    await expect(getComputedStyle(back).alignSelf).toBe("flex-start");

    await userEvent.click(back);
    await expect(args.onBack).toHaveBeenCalledTimes(1);
  },
};

export const Panel: Story = {
  args: { variant: "panel", description: "查看者不能访问用户管理。" },
};

export const CustomTitle: Story = {
  args: { title: "只读模式", description: "管理员只能查看和预演权限规则，不能保存或回滚。" },
};

export const Dark: Story = {
  globals: { theme: "dark" },
  args: { variant: "panel", description: "查看者不能访问用户管理。" },
};
