import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, within } from "storybook/test";
import { Select } from "../Select/Select.tsx";
import { TextInput } from "../TextInput/TextInput.tsx";
import { FormField, type FormFieldProps } from "./FormField.tsx";

function TextField({ hint, error, ...args }: FormFieldProps) {
  return (
    <FormField {...args} hint={hint} error={error}>
      {(control) => <TextInput placeholder="输入名称" {...control} />}
    </FormField>
  );
}

const meta = {
  title: "Basics/FormField",
  component: FormField,
  args: { label: "名称" },
  render: (args) => <TextField {...args} />,
} satisfies Meta<typeof FormField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const TopLabel: Story = {};

export const RightLabel: Story = {
  args: { variant: "right-label" },
  play: async ({ canvasElement }) => {
    const label = within(canvasElement).getByText("名称");
    await expect(getComputedStyle(label).textAlign).toBe("right");
  },
};

export const WithHint: Story = {
  args: { hint: "最多 64 个字符" },
  play: async ({ canvasElement }) => {
    const input = within(canvasElement).getByRole("textbox", { name: "名称" });
    await expect(input).toHaveAccessibleDescription("最多 64 个字符");
  },
};

export const WithError: Story = {
  args: { error: "名称不能为空" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const input = canvas.getByRole("textbox", { name: "名称" });

    // Programmatic association, not just a red border.
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(input).toHaveAccessibleDescription("名称不能为空");
    await expect(canvas.getByRole("alert")).toHaveTextContent("名称不能为空");
  },
};

export const Required: Story = {
  args: { required: true },
  play: async ({ canvasElement }) => {
    const input = within(canvasElement).getByRole("textbox", { name: /名称/ });
    await expect(input).toHaveAccessibleName(/名称\s*（必填）/);
  },
};

export const Disabled: Story = {
  args: { disabled: true, hint: "由系统设置，不能在界面修改" },
  play: async ({ canvasElement }) => {
    const input = within(canvasElement).getByRole("textbox", { name: "名称" });
    await expect(input).toBeDisabled();
  },
};

export const WorksWithSelect: Story = {
  args: { label: "类型", hint: "当前只有一种类型" },
  render: (args) => (
    <FormField {...args}>
      {(control) => (
        <Select
          label="类型"
          labelHidden
          options={[{ value: "one", label: "类型一" }]}
          value="one"
          {...control}
        />
      )}
    </FormField>
  ),
  play: async ({ canvasElement }) => {
    const trigger = within(canvasElement).getByRole("combobox", { name: "类型" });
    await expect(trigger).toHaveAccessibleDescription("当前只有一种类型");
  },
};
