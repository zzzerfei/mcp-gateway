import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { useEffect, useState } from "react";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import type { UserDirectoryFilters, UserDirectoryUser, UserDirectoryVariant } from "./filter.ts";
import { EMPTY_USER_FILTERS } from "./filter.ts";
import { UserDirectory, type UserDirectoryProps } from "./UserDirectory.tsx";

const USERS: UserDirectoryUser[] = [
  {
    id: 1,
    email: "owner@example.com",
    adminRole: "owner",
    toolRole: "admin",
    kind: "human",
    isDemo: false,
    status: "active",
    updatedAt: 1,
  },
  {
    id: 2,
    email: "admin@example.com",
    adminRole: "admin",
    toolRole: "restricted",
    kind: "human",
    isDemo: false,
    status: "active",
    updatedAt: 1,
  },
  {
    id: 3,
    email: "a-very-long-email-address@subdomain.example.com",
    adminRole: "viewer",
    toolRole: "restricted",
    kind: "human",
    isDemo: false,
    status: "active",
    updatedAt: 1,
  },
  {
    id: 4,
    email: "agent-support@service",
    adminRole: "viewer",
    toolRole: "support",
    kind: "service",
    isDemo: false,
    status: "disabled",
    updatedAt: 1,
  },
];

const ROLE_OPTIONS = [
  { value: "admin", label: "admin" },
  { value: "support", label: "support" },
  { value: "restricted", label: "restricted" },
];

interface DemoProps extends UserDirectoryProps {
  initialSelectedId?: number;
}

function UserDirectoryDemo({
  initialSelectedId = 1,
  users,
  filters: initialFilters,
  onFiltersChange,
  selectedUserId: _ignored,
  onSelectUser: _ignoredSelect,
  ...args
}: DemoProps) {
  const [filters, setFilters] = useState<UserDirectoryFilters>(initialFilters);
  const [selectedId, setSelectedId] = useState<number | null>(initialSelectedId);

  // Storybook can land story args after the first render; keep the demo's
  // local state seeded from the final args without turning it fully controlled
  // (the play() tests interact with it).
  useEffect(() => setFilters(initialFilters), [initialFilters]);
  useEffect(() => setSelectedId(initialSelectedId), [initialSelectedId]);

  return (
    <UserDirectory
      {...args}
      users={users}
      filters={filters}
      onFiltersChange={(next) => {
        setFilters(next);
        onFiltersChange(next);
      }}
      selectedUserId={selectedId}
      onSelectUser={setSelectedId}
    />
  );
}

const meta = {
  title: "Business/UserDirectory",
  component: UserDirectoryDemo,
  args: {
    users: USERS,
    loading: false,
    error: null,
    onRetry: fn(),
    selectedUserId: 1,
    onSelectUser: fn(),
    filters: EMPTY_USER_FILTERS,
    onFiltersChange: fn(),
    variant: "owner" as UserDirectoryVariant,
    roleOptions: ROLE_OPTIONS,
    onInvite: fn(),
    onSave: fn(async () => null),
  },
} satisfies Meta<typeof UserDirectoryDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Owner: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const list = canvas.getByRole("region", { name: "用户列表" });
    const detail = canvas.getByRole("region", { name: /用户详情/ });

    // 64px rows and the selected detail; the list count reflects the filters.
    await expect(within(list).getAllByRole("button")).toHaveLength(4);
    await expect(within(detail).getByRole("heading", { level: 2 })).toHaveTextContent(
      "owner@example.com",
    );
    await expect(canvas.getByRole("button", { name: "邀请用户" })).toBeVisible();

    // Selecting another row swaps the detail without leaving the page. The
    // panel remounts (its key includes the row id), so re-query the region.
    await userEvent.click(within(list).getByText("admin@example.com"));
    const nextDetail = canvas.getByRole("region", { name: /用户详情/ });
    await expect(within(nextDetail).getByRole("heading", { level: 2 })).toHaveTextContent(
      "admin@example.com",
    );

    // Role edit → 保存 calls the mutation callback with the patch.
    await userEvent.click(within(nextDetail).getByRole("combobox", { name: "控制面角色" }));
    await userEvent.click(await screen.findByRole("option", { name: "所有者" }));
    await userEvent.click(within(nextDetail).getByRole("button", { name: "保存" }));

    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledWith(2, { adminRole: "owner", toolRole: "restricted" }),
    );
  },
};

export const OwnerLongEmailTooltip: Story = {
  args: { initialSelectedId: 3 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const list = canvas.getByRole("region", { name: "用户列表" });
    const email = within(list).getByText("a-very-long-email-address@subdomain.example.com");

    await userEvent.hover(email);
    const tooltip = await screen.findByRole("tooltip");
    await expect(tooltip).toHaveTextContent("a-very-long-email-address@subdomain.example.com");
  },
};

export const OwnerDeactivateConfirm: Story = {
  play: async ({ canvasElement }) => {
    const detail = within(within(canvasElement).getByRole("region", { name: /用户详情/ }));

    await userEvent.click(detail.getByRole("button", { name: "停用" }));
    const dialog = await screen.findByRole("dialog");
    await expect(dialog).toHaveTextContent("停用用户？");

    // DESIGN.md §3: cancel and stop carry the same weight. Both are present
    // and enabled; neither is dressed up as the bright primary action.
    const cancel = within(dialog).getByRole("button", { name: "取消" });
    const stop = within(dialog).getByRole("button", { name: "停用" });
    await expect(cancel).toBeEnabled();
    await expect(stop).toBeEnabled();

    await userEvent.click(cancel);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  },
};

export const AdminReadonly: Story = {
  args: { variant: "admin" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole("button", { name: "邀请用户" })).not.toBeInTheDocument();
    await expect(canvas.queryByRole("button", { name: "保存" })).not.toBeInTheDocument();
    await expect(canvas.queryByRole("button", { name: "停用" })).not.toBeInTheDocument();
    await expect(canvas.getAllByText("治理区只读").length).toBeGreaterThan(0);
  },
};

export const Readonly: Story = {
  args: { variant: "readonly" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole("button", { name: "邀请用户" })).not.toBeInTheDocument();
    await expect(canvas.queryByRole("button", { name: "保存" })).not.toBeInTheDocument();
  },
};

export const Loading: Story = {
  args: { loading: true, users: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("用户列表加载中")).toBeInTheDocument();
    await expect(canvas.getByText("用户详情加载中")).toBeInTheDocument();
  },
};

export const Empty: Story = {
  args: { users: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("还没有用户")).toBeVisible();
    await expect(canvas.getAllByRole("button", { name: "邀请用户" }).length).toBeGreaterThan(0);
  },
};

function EmptySearchDemo(args: UserDirectoryProps) {
  const [filters, setFilters] = useState<UserDirectoryFilters>({
    query: "nobody",
    adminRole: "all",
    status: "all",
  });
  const [selectedId, setSelectedId] = useState<number | null>(1);

  return (
    <UserDirectory
      {...args}
      filters={filters}
      onFiltersChange={setFilters}
      selectedUserId={selectedId}
      onSelectUser={setSelectedId}
    />
  );
}

export const EmptySearch: Story = {
  render: (args) => <EmptySearchDemo {...args} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("没有匹配的用户")).toBeVisible();

    await userEvent.click(canvas.getByRole("button", { name: "清除筛选" }));
    await expect(canvas.queryByText("没有匹配的用户")).not.toBeInTheDocument();
    const list = canvas.getByRole("region", { name: "用户列表" });
    await expect(within(list).getByText("owner@example.com")).toBeVisible();
  },
};

export const LoadFailed: Story = {
  args: { error: "加载用户失败，请稍后重试" },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent("加载用户失败");
    await userEvent.click(canvas.getByRole("button", { name: "重试" }));
    await expect(args.onRetry).toHaveBeenCalledTimes(1);
  },
};

export const NarrowMobile: Story = {
  args: { initialSelectedId: 3 },
  decorators: [
    (Story) => (
      <div className="w-[390px]">
        <Story />
      </div>
    ),
  ],
};

export const Dark: Story = {
  globals: { theme: "dark" },
  args: { initialSelectedId: 3 },
};
