import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, fn, userEvent, within } from "storybook/test";
import { CodeBlock } from "./CodeBlock.tsx";

const JSON_CODE = `{
  "name": "example-item",
  "enabled": true,
  "count": 3
}`;

const meta = {
  title: "Basics/CodeBlock",
  component: CodeBlock,
  args: { code: JSON_CODE, language: "json", copy: fn(async () => {}) },
} satisfies Meta<typeof CodeBlock>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Mono: Story = {};

export const Plain: Story = { args: { variant: "plain" } };

export const Small: Story = { args: { size: "sm" } };

export const WithTitle: Story = { args: { title: "配置示例" } };

export const NotCopyable: Story = { args: { copyable: false } };

export const RendersAndCopiesExactText: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    await expect(canvas.getByText(/example-item/)).toBeInTheDocument();

    await userEvent.click(canvas.getByRole("button", { name: "复制" }));
    // Whitespace matters for keys and JSON; the copied string must be the
    // rendered string, not a trimmed display variant.
    await expect(args.copy).toHaveBeenCalledWith(JSON_CODE);
  },
};

export const LongLineScrollsInsideTheBlock: Story = {
  args: {
    code: `{"authorization":"Bearer ${"x".repeat(120)}"}`,
    title: "示例数据",
  },
};
