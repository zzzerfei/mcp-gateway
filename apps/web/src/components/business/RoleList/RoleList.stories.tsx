import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { useState } from "react";
import { expect, fn, userEvent, within } from "storybook/test";
import { RoleList, type RoleListProps, type RoleListRole } from "./RoleList.tsx";

const ROLES: RoleListRole[] = [
  { id: "intern", name: "intern", ruleCount: 12, keyCount: 34 },
  { id: "support", name: "support", ruleCount: 8, keyCount: 12 },
  { id: "auditor", name: "auditor", ruleCount: 3, keyCount: 0 },
  { id: "admin", name: "admin", ruleCount: 21, keyCount: 3, builtin: true },
];

function SelectableDemo({
  activeRoleId: initialActive = "intern",
  onSelect,
  ...args
}: Omit<RoleListProps, "activeRoleId"> & { activeRoleId?: string }) {
  const [active, setActive] = useState(initialActive);

  return (
    <RoleList
      {...args}
      activeRoleId={active}
      onSelect={(id) => {
        setActive(id);
        onSelect?.(id);
      }}
    />
  );
}

const meta = {
  title: "Business/RoleList",
  component: SelectableDemo,
  args: {
    roles: ROLES,
    onCreate: fn(),
  },
  decorators: [
    (Story) => (
      <div className="w-[18rem]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SelectableDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const region = canvas.getByRole("region", { name: "角色" });

    const intern = within(region).getByRole("button", { name: /intern/ });
    await expect(intern).toHaveAttribute("aria-pressed", "true");
    // Counts are split into mono spans for tabular alignment; assert the
    // button's whole accessible text rather than one leaf node.
    await expect(intern).toHaveTextContent("12 规则 · 34 Key");
    await expect(within(region).getByRole("button", { name: /support/ })).toHaveTextContent(
      "8 规则 · 12 Key",
    );
  },
};

export const SwitchingRole: Story = {
  args: { onSelect: fn() },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const region = canvas.getByRole("region", { name: "角色" });

    await userEvent.click(within(region).getByRole("button", { name: /support/ }));

    await expect(args.onSelect).toHaveBeenCalledWith("support");
    await expect(within(region).getByRole("button", { name: /support/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(within(region).getByRole("button", { name: /intern/ })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  },
};

export const BuiltinRole: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const admin = canvas.getByRole("button", { name: /admin/ });

    // The built-in marker is text, not an icon-only lock.
    await expect(within(admin).getByText("内置")).toBeVisible();
  },
};

export const CreatesRole: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const buttons = canvas.getAllByRole("button", { name: "新建角色" });

    await expect(buttons).toHaveLength(2);
    await userEvent.click(buttons[1]);
    await expect(args.onCreate).toHaveBeenCalledTimes(1);
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
};
