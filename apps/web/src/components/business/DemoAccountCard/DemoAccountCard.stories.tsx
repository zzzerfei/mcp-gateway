import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, fn, userEvent, within } from "storybook/test";
import { DemoAccountCard } from "./DemoAccountCard.tsx";

const meta = {
  title: "Business/DemoAccountCard",
  component: DemoAccountCard,
  args: {
    email: "test@example.com",
    password: "test123456",
    onFill: fn(),
  },
} satisfies Meta<typeof DemoAccountCard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Enabled: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { name: "演示账号" })).toBeVisible();
    await expect(canvas.getByText("test@example.com")).toBeVisible();
    await expect(canvas.getByText("test123456")).toBeVisible();

    // AC-UI-4: dashed, unlike the solid sign-in card.
    const card = canvasElement.querySelector("aside") as HTMLElement;
    await expect(getComputedStyle(card).borderStyle).toBe("dashed");

    await userEvent.click(canvas.getByRole("button", { name: "填入" }));
    await expect(args.onFill).toHaveBeenCalledTimes(1);
  },
};

export const Disabled: Story = {
  args: { enabled: false },
  play: async ({ canvasElement }) => {
    // DEMO_MODE=false: no card, no credentials, no dashed box.
    const canvas = within(canvasElement);
    await expect(canvas.queryByText("演示账号")).not.toBeInTheDocument();
    await expect(canvas.queryByText("test@example.com")).not.toBeInTheDocument();
  },
};

export const Dark: Story = {
  globals: { theme: "dark" },
};
