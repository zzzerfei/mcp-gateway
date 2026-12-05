import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, within } from "storybook/test";
import { DiffSummary } from "./DiffSummary.tsx";

const meta = {
  title: "Composites/DiffSummary",
  component: DiffSummary,
  args: {
    title: "回滚影响",
    description: "当前规则与回滚后的差异；未变更的行不标记。",
    beforeLabel: "当前",
    afterLabel: "回滚后",
    entries: [
      { label: "规则数", before: "12", after: "8", changed: true },
      { label: "可见工具", before: "412", after: "430", changed: true },
      { label: "受影响 Key", before: "7", after: "7" },
      { label: "说明", before: "deny 组前置", after: "deny 组前置" },
    ],
  },
  decorators: [
    (Story) => (
      <div className="w-[40rem]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof DiffSummary>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(canvas.getByRole("region", { name: "回滚影响" })).toBeVisible();
    await expect(canvas.getByText("当前")).toBeVisible();
    await expect(canvas.getByText("回滚后")).toBeVisible();

    // Both sides of a changed row are marked; unchanged rows are not.
    await expect(canvas.getAllByText("已变更")).toHaveLength(4);
    await expect(canvas.getAllByText("12")).toHaveLength(1);
    await expect(canvas.getAllByText("8")).toHaveLength(1);
  },
};

export const UnchangedOnly: Story = {
  args: {
    entries: [
      { label: "Key", before: "7", after: "7" },
      { label: "规则数", before: "12", after: "12" },
    ],
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByText("已变更")).not.toBeInTheDocument();
  },
};

export const MissingSides: Story = {
  args: {
    entries: [
      { label: "新增工具", after: "wiki__page.move", changed: true },
      { label: "移除工具", before: "crm__secret.read", changed: true },
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // A side with no value says so with a dash rather than collapsing the row.
    await expect(canvas.getAllByText("—")).toHaveLength(2);
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
};
