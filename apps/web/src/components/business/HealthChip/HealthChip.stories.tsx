import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, within } from "storybook/test";
import { HealthChip } from "./HealthChip.tsx";

const meta = {
  title: "Business/HealthChip",
  component: HealthChip,
  args: { status: "healthy", toolCount: 128 },
} satisfies Meta<typeof HealthChip>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Running: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const chip = canvas.getByText("运行中").closest("[data-status]");

    await expect(chip).toHaveAttribute("data-status", "healthy");
    await expect(canvas.getByText(/128 工具/)).toBeVisible();
    // Colour is reinforcement only; the dot is decorative and the label is text.
    const dot = chip?.querySelector("[data-dot]");
    await expect(dot).toHaveAttribute("aria-hidden", "true");
  },
};

export const Unreachable: Story = {
  args: { status: "unreachable", toolCount: undefined, unreachableFor: "3 分钟" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const chip = canvas.getByText("不可达").closest("[data-status]");

    await expect(chip).toHaveAttribute("data-status", "unreachable");
    // "3 分钟" is the failure duration; it must survive without the red frame.
    await expect(canvas.getByText(/3 分钟/)).toBeVisible();
    await expect(canvas.queryByText(/工具/)).not.toBeInTheDocument();
  },
};

export const UnreachableWithoutDuration: Story = {
  args: { status: "unreachable", toolCount: undefined },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("不可达")).toBeVisible();
  },
};

export const FitsTopbarHeight: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const chip = canvas.getByText("运行中").closest("[data-status]") as HTMLElement;

    // PageShell's topbar is 56-64px; the chip must not push it taller.
    await expect(chip.getBoundingClientRect().height).toBeLessThanOrEqual(32);
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
  args: { status: "unreachable", toolCount: undefined, unreachableFor: "3 分钟" },
};
