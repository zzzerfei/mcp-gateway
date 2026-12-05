import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, within } from "storybook/test";
import { Tag } from "../../basics/Tag/Tag.tsx";
import { KeyValueList } from "./KeyValueList.tsx";

const meta = {
  title: "Composites/KeyValueList",
  component: KeyValueList,
  args: {
    label: "审计详情",
    items: [
      { label: "使用者", value: "bot-support / intern" },
      { label: "Key", value: "mgw_7f3a · 客服中台" },
      { label: "工具", value: "crm__secret.export" },
      { label: "耗时", value: "3ms · 队列 0ms" },
      { label: "结果", value: "FORBIDDEN", tone: "danger" },
    ],
  },
  decorators: [
    (Story) => (
      <div className="w-[32rem]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof KeyValueList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // A definition list keeps the label–value pairing in the a11y tree; a grid
    // of divs would read as an undifferentiated stream of text.
    await expect(canvasElement.querySelectorAll("dt")).toHaveLength(5);
    await expect(canvasElement.querySelectorAll("dd")).toHaveLength(5);
    await expect(canvas.getByText("Key")).toBeVisible();
    await expect(canvas.getByText("mgw_7f3a · 客服中台")).toBeVisible();
  },
};

export const StatusTone: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const forbidden = canvas.getByText("FORBIDDEN");

    // Tone is reinforced by the text; the data attribute pins the semantic
    // mapping for tests without asserting a particular hex value.
    await expect(forbidden.closest("dd")).toHaveAttribute("data-tone", "danger");
  },
};

export const WithBadge: Story = {
  args: {
    items: [
      {
        label: "规则",
        value: "crm__customer.*",
        badge: (
          <Tag variant="warning" size="sm">
            已变更
          </Tag>
        ),
      },
      { label: "版本", value: "v42" },
    ],
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("已变更")).toBeVisible();
  },
};

export const ProseValue: Story = {
  args: {
    items: [
      { label: "说明", value: "该规则在 7 天内拦截了 84 次调用。", mono: false },
      { label: "命中链", value: "deny → crm_secret.* → 首条命中", mono: true },
    ],
  },
};

export const Compact: Story = {
  args: { variant: "compact" },
};

export const NamedGroup: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // Several lists can share a drawer; the name identifies which one.
    await expect(canvas.getByRole("region", { name: "审计详情" })).toBeVisible();
  },
};

export const Empty: Story = {
  args: { items: [], emptyText: "暂无详情" },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("暂无详情")).toBeVisible();
    await expect(canvasElement.querySelector("dl")).not.toBeInTheDocument();
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
};
