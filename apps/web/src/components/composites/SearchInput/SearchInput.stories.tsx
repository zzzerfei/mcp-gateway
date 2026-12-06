import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { useState } from "react";
import { expect, fn, userEvent, within } from "storybook/test";
import { SearchInput, type SearchInputProps } from "./SearchInput.tsx";

function SearchDemo({ value: initialValue, onChange, ...args }: SearchInputProps) {
  const [value, setValue] = useState(initialValue ?? "");

  return (
    <div className="w-72">
      <SearchInput
        {...args}
        value={value}
        onChange={(next) => {
          setValue(next);
          onChange(next);
        }}
      />
    </div>
  );
}

const meta = {
  title: "Composites/SearchInput",
  component: SearchInput,
  args: { value: "", onChange: fn(), placeholder: "搜索工具名或描述…" },
  render: (args) => <SearchDemo {...args} />,
} satisfies Meta<typeof SearchInput>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

export const Filled: Story = {
  args: { value: "crm__secret" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The clear button only exists while there is something to clear.
    await expect(canvas.getByRole("button", { name: "清除搜索" })).toBeVisible();
  },
};

export const TypingAndClearing: Story = {
  args: { value: "crm", onChange: fn() },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const input = canvas.getByRole("searchbox", { name: "搜索" });

    await userEvent.type(input, "__secret");
    await expect(input).toHaveValue("crm__secret");
    await expect(args.onChange).toHaveBeenLastCalledWith("crm__secret");

    await userEvent.click(canvas.getByRole("button", { name: "清除搜索" }));
    await expect(input).toHaveValue("");
    // Clearing is an edit: the controlled caller must hear about it.
    await expect(args.onChange).toHaveBeenLastCalledWith("");
    // Focus returns to the field so keyboard typing can continue.
    await expect(input).toHaveFocus();
  },
};

export const ClearCallbackWinsOverOnChange: Story = {
  args: { value: "gateway", onChange: fn(), onClear: fn() },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "清除搜索" }));

    await expect(args.onClear).toHaveBeenCalledTimes(1);
    // When the caller owns reset semantics (e.g. also clearing a URL query),
    // the component must not fire a second, competing onChange.
    await expect(args.onChange).not.toHaveBeenCalled();
  },
};

export const HiddenLabel: Story = {
  args: { labelHidden: true, placeholder: "搜索" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // Visually hidden, still the control's accessible name.
    await expect(canvas.getByRole("searchbox", { name: "搜索" })).toBeVisible();
  },
};

export const Disabled: Story = {
  args: { value: "crm", disabled: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("searchbox")).toBeDisabled();
    await expect(canvas.queryByRole("button", { name: "清除搜索" })).not.toBeInTheDocument();
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
  args: { value: "crm__secret" },
};
