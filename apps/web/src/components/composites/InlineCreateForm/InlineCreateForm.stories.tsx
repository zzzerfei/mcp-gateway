import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, fn, userEvent, within } from "storybook/test";
import { InlineCreateForm } from "./InlineCreateForm.tsx";

const meta = {
  title: "Composites/InlineCreateForm",
  component: InlineCreateForm,
  args: {
    label: "新事项",
    placeholder: "该做什么？",
    onSubmit: fn(),
  },
} satisfies Meta<typeof InlineCreateForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Pending: Story = { args: { pending: true } };

// Composites test only what the COMBINATION adds. Button's own click handling
// and TextInput's own error wiring are already covered in Basics — repeating
// them here would just be slower duplicate coverage.
export const SubmitsTrimmedValueAndClears: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const input = canvas.getByLabelText("新事项");

    await userEvent.type(input, "  写架构文档  ");
    await userEvent.click(canvas.getByRole("button", { name: "添加" }));

    // null, not "": an omitted date is absent, and the caller has to be able to
    // tell "no date" from "a date it failed to read".
    await expect(args.onSubmit).toHaveBeenCalledWith("写架构文档", null);
    // Clearing after success is what makes repeated entry usable.
    await expect(input).toHaveValue("");
  },
};

export const EnterKeySubmits: Story = {
  play: async ({ canvasElement, args }) => {
    const input = within(canvasElement).getByLabelText("新事项");

    await userEvent.type(input, "用回车提交{Enter}");
    await expect(args.onSubmit).toHaveBeenCalledWith("用回车提交", null);
  },
};

export const WithDateField: Story = {
  args: { dateLabel: "截止日期" },
};

export const SubmitsTheChosenDateAlongsideTheTitle: Story = {
  args: { dateLabel: "截止日期" },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    await userEvent.type(canvas.getByLabelText("新事项"), "带截止日期");
    await userEvent.type(canvas.getByLabelText("截止日期"), "2026-08-20");
    await userEvent.click(canvas.getByRole("button", { name: "添加" }));

    // The raw yyyy-mm-dd string is passed up untouched: turning it into an
    // epoch is a domain decision that belongs to the caller, not here.
    await expect(args.onSubmit).toHaveBeenCalledWith("带截止日期", "2026-08-20");
  },
};

export const DateIsOptional: Story = {
  args: { dateLabel: "截止日期" },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    await userEvent.type(canvas.getByLabelText("新事项"), "不设日期");
    await userEvent.click(canvas.getByRole("button", { name: "添加" }));

    await expect(args.onSubmit).toHaveBeenCalledWith("不设日期", null);
  },
};

export const ClearsTheDateAfterSubmitting: Story = {
  args: { dateLabel: "截止日期" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const dateField = canvas.getByLabelText("截止日期");

    await userEvent.type(canvas.getByLabelText("新事项"), "第一条");
    await userEvent.type(dateField, "2026-08-20");
    await userEvent.click(canvas.getByRole("button", { name: "添加" }));

    // A date left behind would silently attach itself to the NEXT todo.
    await expect(dateField).toHaveValue("");
  },
};

export const BlocksInvalidValue: Story = {
  args: {
    validate: (value: string) => (value.trim() ? null : "不能为空"),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    await userEvent.click(canvas.getByRole("button", { name: "添加" }));

    // The injected rule must gate the callback, not merely paint an error.
    await expect(args.onSubmit).not.toHaveBeenCalled();
    await expect(canvas.getByRole("alert")).toHaveTextContent("不能为空");
  },
};

export const ErrorClearsOnEdit: Story = {
  args: {
    validate: (value: string) => (value.trim() ? null : "不能为空"),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await userEvent.click(canvas.getByRole("button", { name: "添加" }));
    await expect(canvas.getByRole("alert")).toBeInTheDocument();

    await userEvent.type(canvas.getByLabelText("新事项"), "改好了");
    await expect(canvas.queryByRole("alert")).not.toBeInTheDocument();
  },
};
