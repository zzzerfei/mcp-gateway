import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { useState } from "react";
import { expect, fn, userEvent, within } from "storybook/test";
import { Checkbox } from "../../basics/Checkbox/Checkbox.tsx";
import { Select } from "../../basics/Select/Select.tsx";
import { TextInput } from "../../basics/TextInput/TextInput.tsx";
import { FilterBar, type FilterBarProps } from "./FilterBar.tsx";

function FilterBarDemo({ search, ...args }: FilterBarProps) {
  const [value, setValue] = useState(search?.value ?? "");

  return (
    <FilterBar
      {...args}
      search={
        search
          ? {
              ...search,
              value,
              onChange: (next) => {
                setValue(next);
                search.onChange(next);
              },
            }
          : undefined
      }
    >
      <div className="w-full sm:w-44">
        <Select
          label="使用者"
          variant="filter"
          options={[
            { value: "all", label: "全部" },
            { value: "bot", label: "bot-support" },
            { value: "ops", label: "ops-bot" },
          ]}
          value="all"
        />
      </div>
      <div className="w-full sm:w-44">
        <TextInput label="工具" placeholder="crm__secret" />
      </div>
      <div className="flex items-center pb-2.5">
        <Checkbox label="仅看已覆写" />
      </div>
    </FilterBar>
  );
}

const meta = {
  title: "Composites/FilterBar",
  component: FilterBar,
  args: {
    search: { value: "", onChange: fn(), label: "关键词", placeholder: "工具名 / 使用者" },
    onSubmit: fn(),
    onReset: fn(),
  },
  render: (args) => <FilterBarDemo {...args} />,
} satisfies Meta<typeof FilterBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The form is a named landmark; a row of loose inputs is not.
    await expect(canvas.getByRole("form", { name: "筛选条件" })).toBeVisible();
    await expect(canvas.getByRole("searchbox", { name: "关键词" })).toBeVisible();
    await expect(canvas.getByRole("combobox", { name: "使用者" })).toBeVisible();
    await expect(canvas.getByRole("checkbox", { name: "仅看已覆写" })).toBeVisible();
  },
};

export const QueryAndReset: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const search = canvas.getByRole("searchbox", { name: "关键词" });

    await userEvent.type(search, "crm__secret");
    // Enter submits through the native form, without a keydown handler.
    await userEvent.keyboard("{Enter}");
    await expect(args.onSubmit).toHaveBeenCalledTimes(1);

    await userEvent.click(canvas.getByRole("button", { name: "重置" }));
    await expect(args.onReset).toHaveBeenCalledTimes(1);
    // Reset is type=button: it must not also submit the form.
    await expect(args.onSubmit).toHaveBeenCalledTimes(1);
  },
};

export const Pending: Story = {
  args: { pending: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "查询" })).toBeDisabled();
    await expect(canvas.getByRole("searchbox", { name: "关键词" })).toBeDisabled();
  },
};

export const Compact: Story = {
  args: { variant: "compact" },
};

export const WithActionsSlot: Story = {
  args: {
    actions: <span className="text-neutral-text-secondary font-sans text-xs">共 128 个工具</span>,
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
};
