import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, within } from "storybook/test";
import { StatusDot } from "../StatusDot/StatusDot.tsx";
import { Tag } from "../Tag/Tag.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  type TableProps,
} from "./Table.tsx";

const LONG_ITEM_NAME =
  "item-record-with-a-very-long-suffix-for-truncation-and-more-characters-to-force-an-ellipsis";

function ExampleTable(args: TableProps) {
  return (
    <Table {...args}>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="w-[40%]">名称</TableHead>
          <TableHead numeric className="w-[15%]">
            数量
          </TableHead>
          <TableHead className="w-[20%]">状态</TableHead>
          <TableHead numeric className="w-[25%]">
            耗时
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell truncate title="alpha.item">
            alpha.item
          </TableCell>
          <TableCell numeric>12</TableCell>
          <TableCell>
            <StatusDot status="healthy" />
          </TableCell>
          <TableCell numeric>128</TableCell>
        </TableRow>
        <TableRow selected>
          <TableCell truncate title={LONG_ITEM_NAME}>
            {LONG_ITEM_NAME}
          </TableCell>
          <TableCell numeric>3</TableCell>
          <TableCell>
            <StatusDot status="degraded" />
          </TableCell>
          <TableCell numeric>412</TableCell>
        </TableRow>
        <TableRow alert>
          <TableCell truncate title="gamma.item">
            gamma.item
          </TableCell>
          <TableCell numeric>8</TableCell>
          <TableCell>
            <Tag variant="danger" size="sm">
              熔断
            </Tag>
          </TableCell>
          <TableCell numeric>—</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  );
}

const meta = {
  title: "Basics/Table",
  component: Table,
} satisfies Meta<typeof Table>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => <ExampleTable {...args} />,
};

export const Compact: Story = {
  render: (args) => <ExampleTable {...args} variant="compact" />,
};

export const EmptyBody: Story = {
  render: (args) => (
    <Table {...args}>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="w-[40%]">名称</TableHead>
          <TableHead numeric className="w-[15%]">
            数量
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell colSpan={2} className="text-neutral-text-secondary text-center">
            暂无数据
          </TableCell>
        </TableRow>
      </TableBody>
    </Table>
  ),
};

export const RowStatesAreProgrammatic: Story = {
  render: (args) => <ExampleTable {...args} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    const selectedRow = canvas.getByRole("row", { name: /item-record/ });
    await expect(selectedRow).toHaveAttribute("aria-selected", "true");

    const alertRow = canvas.getByRole("row", { name: /gamma\.item/ });
    await expect(alertRow).toHaveAttribute("data-state", "alert");

    // Numbers right-align; that is a typography rule in DESIGN.md §2, not a
    // cosmetic detail, and it is the kind of thing only a browser test sees.
    const latency = within(alertRow).getByText("—");
    await expect(getComputedStyle(latency).textAlign).toBe("right");

    // Long names truncate instead of widening the table.
    const truncated = within(selectedRow).getByText(LONG_ITEM_NAME);
    await expect(getComputedStyle(truncated).textOverflow).toBe("ellipsis");
    // Actually clipped, not merely styled: the fixed layout gives the column a
    // hard width, so the long name overflows the span instead of the table.
    await expect(truncated.scrollWidth).toBeGreaterThan(truncated.clientWidth);
  },
};

// DESIGN.md §7 / AC-UI-2: each row may carry a 3px signal rail on its leading
// edge. The rail is a second, coarser channel than the status chip inside the
// row — scanning a long table finds the problem rows without reading every tag.
export const RowSignalRails: Story = {
  render: (args) => (
    <Table {...args}>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="w-[50%]">名称</TableHead>
          <TableHead className="w-[50%]">状态</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {(
          [
            { name: "crm", state: "healthy", label: "健康" },
            { name: "wiki", state: "degraded", label: "降级" },
            { name: "finance", state: "breaker", label: "熔断" },
            { name: "legacy", state: "offline", label: "已下线" },
            { name: "analytics", state: "unknown", label: "未探测" },
          ] as const
        ).map((row) => (
          <TableRow key={row.name} signal={row.state}>
            <TableCell truncate title={row.name}>
              {row.name}
            </TableCell>
            <TableCell>
              <Tag variant="signal" signal={row.state} size="sm">
                {row.label}
              </Tag>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const rows = [
      { name: "crm", state: "healthy" },
      { name: "wiki", state: "degraded" },
      { name: "finance", state: "breaker" },
      { name: "legacy", state: "offline" },
      { name: "analytics", state: "unknown" },
    ] as const;

    for (const { name, state } of rows) {
      const row = canvas.getByRole("row", { name: new RegExp(`^${name}`) });
      await expect(row).toHaveAttribute("data-signal", state);
      // 3px inset rail actually painted — computed, because Tailwind resolves
      // the arbitrary shadow at build time and a class assertion can lie.
      const shadow = getComputedStyle(row).boxShadow;
      await expect(shadow).not.toBe("none");
      await expect(shadow).toContain("3px");
    }
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
  render: (args) => <ExampleTable {...args} />,
};
