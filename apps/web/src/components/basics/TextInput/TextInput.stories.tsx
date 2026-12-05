import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, fn, userEvent, within } from "storybook/test";
import { TextInput } from "./TextInput.tsx";

const meta = {
  title: "Basics/TextInput",
  component: TextInput,
  args: { label: "名称", placeholder: "例如 item-001", onChange: fn() },
} satisfies Meta<typeof TextInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Search: Story = {
  args: { label: "搜索", labelHidden: true, variant: "search", placeholder: "搜索" },
};

export const Small: Story = { args: { size: "sm" } };

export const WithError: Story = {
  args: { error: "名称不能为空", value: "" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const input = canvas.getByLabelText("名称");

    // The error must be programmatically associated, not just painted red —
    // a colour-only error state is invisible to a screen reader.
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(input).toHaveAccessibleDescription("名称不能为空");
    await expect(canvas.getByRole("alert")).toHaveTextContent("名称不能为空");
  },
};

export const Disabled: Story = {
  args: { disabled: true, value: "read-only-item" },
  play: async ({ canvasElement }) => {
    const input = within(canvasElement).getByLabelText("名称");
    await expect(input).toBeDisabled();
  },
};

export const LabelHidden: Story = {
  args: { labelHidden: true },
  play: async ({ canvasElement }) => {
    // Hidden visually, still queryable by its accessible name.
    await expect(within(canvasElement).getByLabelText("名称")).toBeInTheDocument();
  },
};

export const Typing: Story = {
  play: async ({ canvasElement, args }) => {
    const input = within(canvasElement).getByLabelText("名称");

    await userEvent.type(input, "item-002");
    await expect(input).toHaveValue("item-002");
    await expect(args.onChange).toHaveBeenCalled();
  },
};
