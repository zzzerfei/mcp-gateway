import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, fn, userEvent, within } from "storybook/test";
import { TextInput } from "./TextInput.tsx";

const meta = {
  title: "Basics/TextInput",
  component: TextInput,
  args: { label: "标题", placeholder: "输入待办标题", onChange: fn() },
} satisfies Meta<typeof TextInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithError: Story = {
  args: { error: "标题不能为空", value: "" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const input = canvas.getByLabelText("标题");

    // The error must be programmatically associated, not just painted red —
    // a colour-only error state is invisible to a screen reader.
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(canvas.getByRole("alert")).toHaveTextContent("标题不能为空");
  },
};

export const LabelHidden: Story = {
  args: { labelHidden: true },
  play: async ({ canvasElement }) => {
    // Hidden visually, still queryable by its accessible name.
    await expect(within(canvasElement).getByLabelText("标题")).toBeInTheDocument();
  },
};

export const Typing: Story = {
  play: async ({ canvasElement, args }) => {
    const input = within(canvasElement).getByLabelText("标题");

    await userEvent.type(input, "写文档");
    await expect(input).toHaveValue("写文档");
    await expect(args.onChange).toHaveBeenCalled();
  },
};
