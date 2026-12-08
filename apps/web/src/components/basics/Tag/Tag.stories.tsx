import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, within } from "storybook/test";
import { Tag } from "./Tag.tsx";

const meta = {
  title: "Basics/Tag",
  component: Tag,
  args: { children: "正常" },
} satisfies Meta<typeof Tag>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Neutral: Story = { args: { children: "默认" } };

export const Success: Story = { args: { variant: "success", children: "正常" } };

export const Warning: Story = { args: { variant: "warning", children: "注意" } };

export const Danger: Story = { args: { variant: "danger", children: "错误" } };

export const Info: Story = { args: { variant: "info", children: "信息" } };

export const Outline: Story = { args: { variant: "outline", children: "禁用" } };

export const Readonly: Story = {
  args: { variant: "readonly", children: "只读" },
  play: async ({ canvasElement }) => {
    const tag = within(canvasElement).getByText("只读");
    // AC-UI-2: readonly is a dashed outline, distinguishable from severity tags.
    await expect(getComputedStyle(tag).borderStyle).toBe("dashed");
  },
};

export const Small: Story = { args: { size: "sm", children: "12 项" } };

// AC-UI-2 / DESIGN.md §7: the signal variant is a filled chip (status 1-level
// background + 6-level text), with the state word always present. Each state
// carries data-status so the page and tests can tell them apart structurally.
export const SignalStates: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Tag variant="signal" signal="healthy">
        健康
      </Tag>
      <Tag variant="signal" signal="degraded">
        降级
      </Tag>
      <Tag variant="signal" signal="breaker">
        熔断
      </Tag>
      <Tag variant="signal" signal="offline">
        已下线
      </Tag>
      <Tag variant="signal" signal="unknown">
        未探测
      </Tag>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const states = [
      ["healthy", "健康"],
      ["degraded", "降级"],
      ["breaker", "熔断"],
      ["offline", "已下线"],
      ["unknown", "未探测"],
    ] as const;

    for (const [state, label] of states) {
      const chip = canvas.getByText(label);
      await expect(chip).toBeVisible();
      const host = chip.closest("[data-status]") as HTMLElement;
      await expect(host).toHaveAttribute("data-status", state);
      // Filled chip, not a transparent outline: the V2 signal style is the
      // thing this variant exists for. Computed because Tailwind resolves the
      // token at runtime and a class-name assertion would pass on a broken build.
      await expect(getComputedStyle(host).backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
    }
  },
};

export const SignalStatesDarkTheme: Story = {
  globals: { theme: "dark" },
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Tag variant="signal" signal="healthy">
        健康
      </Tag>
      <Tag variant="signal" signal="degraded">
        降级
      </Tag>
      <Tag variant="signal" signal="breaker">
        熔断
      </Tag>
      <Tag variant="signal" signal="offline">
        已下线
      </Tag>
      <Tag variant="signal" signal="unknown">
        未探测
      </Tag>
    </div>
  ),
};

export const AllVariants: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Tag variant="neutral">默认</Tag>
      <Tag variant="success">正常</Tag>
      <Tag variant="warning">注意</Tag>
      <Tag variant="danger">错误</Tag>
      <Tag variant="info">信息</Tag>
      <Tag variant="outline">禁用</Tag>
      <Tag variant="readonly">只读</Tag>
      <Tag size="sm">12 项</Tag>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Every state carries its own text; colour is never the only channel.
    for (const label of ["默认", "正常", "注意", "错误", "信息", "禁用", "只读", "12 项"]) {
      await expect(canvas.getByText(label)).toBeVisible();
    }
  },
};

export const DarkThemeVariants: Story = {
  globals: { theme: "dark" },
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Tag variant="neutral">默认</Tag>
      <Tag variant="success">正常</Tag>
      <Tag variant="warning">注意</Tag>
      <Tag variant="danger">错误</Tag>
      <Tag variant="info">信息</Tag>
      <Tag variant="outline">禁用</Tag>
    </div>
  ),
};
