import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, within } from "storybook/test";
import { ImpactBadge } from "./ImpactBadge.tsx";

const meta = {
  title: "Business/ImpactBadge",
  component: ImpactBadge,
  args: { rules: 2 },
} satisfies Meta<typeof ImpactBadge>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Neutral: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const badge = canvas.getByText(/2 规则/).closest("[data-variant]");

    await expect(badge).toHaveAttribute("data-variant", "neutral");
    // The diamond is decoration; the count is the accessible information.
    await expect(badge).toHaveTextContent("2 规则");
  },
};

export const Warn: Story = {
  args: { rules: 5, variant: "warn" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const badge = canvas.getByText(/5 规则/).closest("[data-variant]");

    // Wireframe S2④: red means a deny rule hits, not "recommended".
    await expect(badge).toHaveAttribute("data-variant", "warn");
    // The warning glyph must not be the only channel; the hidden sentence
    // carries the same meaning to a screen reader.
    await expect(canvas.getByText(/包含拒绝规则/)).toBeInTheDocument();
  },
};

export const ZeroRules: Story = {
  args: { rules: 0 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("0 规则")).toBeVisible();
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
  args: { rules: 5, variant: "warn" },
};
