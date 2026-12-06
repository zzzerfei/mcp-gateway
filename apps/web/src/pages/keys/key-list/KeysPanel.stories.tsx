import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, fn, screen, userEvent, within } from "storybook/test";
import type { KeyRow, KeySummary } from "./map.ts";
import { KeysPanel, type KeysPanelProps } from "./KeysPanel.tsx";

const ROWS: KeyRow[] = [
  {
    id: 1,
    prefix: "mgw_admin",
    name: "客服机器人",
    team: "",
    owner: "admin@example.com",
    canManage: true,
    toolRole: "support",
    status: "active",
    expiresAt: null,
    lastUsedAt: null,
    createdAt: 0,
  },
  {
    id: 2,
    prefix: "mgw_owner",
    name: "所有者 Key",
    team: "",
    owner: "owner@example.com",
    canManage: false,
    toolRole: "admin",
    status: "active",
    expiresAt: null,
    lastUsedAt: null,
    createdAt: 0,
  },
  {
    id: 3,
    prefix: "mgw_viewer",
    name: "只读演示",
    team: "",
    owner: "viewer@example.com",
    canManage: true,
    toolRole: "restricted",
    status: "revoked",
    expiresAt: null,
    lastUsedAt: null,
    createdAt: 0,
  },
];

const SUMMARY: KeySummary = { total: 3, active: 2, revoked: 1, expired: 0 };

const ROLE_OPTIONS = [
  { value: "support", label: "support" },
  { value: "restricted", label: "restricted" },
];

const USER_OPTIONS = [
  { userId: 1, email: "owner@example.com" },
  { userId: 2, email: "admin@example.com" },
  { userId: 3, email: "viewer@example.com" },
];

const BASE: KeysPanelProps = {
  rows: ROWS,
  summary: SUMMARY,
  loading: false,
  error: null,
  onRetry: fn(),
  roleOptions: ROLE_OPTIONS,
  defaultToolRole: "support",
  canIssue: true,
  canRotate: true,
  canRevoke: true,
  userOptions: USER_OPTIONS,
  defaultUserId: 1,
  onIssue: fn(async () => ({ error: null })),
  onRotate: fn(async () => ({ error: null })),
  onRevoke: fn(async () => null),
};

const meta = {
  title: "Pages/KeysPanel",
  component: KeysPanel,
  args: BASE,
} satisfies Meta<typeof KeysPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Owner: Story = {
  // The owner can manage every key, including the one an admin cannot touch.
  args: { rows: ROWS.map((row) => ({ ...row, canManage: true })) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "签发 Key" })).toBeVisible();

    const table = canvas.getByRole("table", { name: "API Key" });
    const ownerRow = within(table).getByRole("row", { name: /mgw_owner/ });
    await expect(within(ownerRow).getByRole("button", { name: /^轮换 / })).toBeVisible();

    // The issue dialog binds to a user and shows the filtered tool roles.
    await userEvent.click(canvas.getByRole("button", { name: "签发 Key" }));
    const dialog = await screen.findByRole("dialog");
    // FormField's required marker is part of the labelled name.
    await expect(within(dialog).getByRole("combobox", { name: /绑定用户/ })).toBeVisible();
    await expect(within(dialog).getByRole("combobox", { name: /数据面角色/ })).toBeVisible();
  },
};

export const AdminOwnerKeyReadonly: Story = {
  args: {
    canIssue: true,
    canRotate: true,
    canRevoke: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Admin sees the owner's key (userEmail is real) but cannot manage it.
    const table = canvas.getByRole("table", { name: "API Key" });
    const ownerRow = within(table).getByRole("row", { name: /mgw_owner/ });
    await expect(within(ownerRow).getByText("只读")).toBeVisible();
    await expect(
      within(ownerRow).queryByRole("button", { name: /^轮换 / }),
    ).not.toBeInTheDocument();
    await expect(
      within(ownerRow).queryByRole("button", { name: /^吊销 / }),
    ).not.toBeInTheDocument();

    const adminRow = within(table).getByRole("row", { name: /mgw_admin/ });
    await expect(within(adminRow).getByRole("button", { name: /^吊销 / })).toBeVisible();
  },
};

export const ViewerOwnOnly: Story = {
  args: {
    rows: [ROWS[2]],
    summary: { total: 1, active: 0, revoked: 1, expired: 0 },
    canIssue: false,
    canRotate: false,
    canRevoke: true,
    userOptions: undefined,
    defaultUserId: 3,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // US-17: no issue, no rotate; revoke of its own key stays available.
    await expect(canvas.queryByRole("button", { name: "签发 Key" })).not.toBeInTheDocument();
    const table = canvas.getByRole("table", { name: "API Key" });
    const row = within(table).getByRole("row", { name: /mgw_viewer/ });
    await expect(within(row).queryByRole("button", { name: /^轮换 / })).not.toBeInTheDocument();
  },
};

export const ViewerEmpty: Story = {
  args: {
    rows: [],
    summary: { total: 0, active: 0, revoked: 0, expired: 0 },
    canIssue: false,
    canRotate: false,
    canRevoke: true,
    userOptions: undefined,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/管理员为你签发 Key 后/)).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "签发第一个 Key" })).not.toBeInTheDocument();
  },
};

export const Dark: Story = {
  globals: { theme: "dark" },
};
