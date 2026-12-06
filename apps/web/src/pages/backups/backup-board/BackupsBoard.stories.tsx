import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, fn, userEvent, within } from "storybook/test";
import type { BackupPageDto } from "../../../api/types.ts";
import { BackupsBoard, type BackupsBoardProps } from "./BackupsBoard.tsx";

const DATA: BackupPageDto = {
  items: [
    {
      id: 2,
      filename: "mgw-2026-12-06.dump",
      sizeBytes: 1_048_576,
      createdBy: "owner@example.com",
      createdAt: new Date(2026, 11, 6, 9, 30).getTime(),
      status: "ok",
    },
    {
      id: 1,
      filename: "mgw-2026-12-05.dump",
      sizeBytes: 1_000_000,
      createdBy: "owner@example.com",
      createdAt: new Date(2026, 11, 5, 9, 30).getTime(),
      status: "failed",
    },
  ],
  total: 2,
  page: 1,
  limit: 20,
  summary: { lastSuccess: null, lastFailure: null },
};

const BASE: BackupsBoardProps = {
  data: DATA,
  loading: false,
  error: null,
  creating: false,
  canWrite: true,
  onRetry: fn(),
  onPageChange: fn(),
  onCreate: fn(),
};

const meta = {
  title: "Pages/BackupsBoard",
  component: BackupsBoard,
  args: BASE,
} satisfies Meta<typeof BackupsBoard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OwnerWritable: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "立即备份" })).toBeVisible();
    const table = canvas.getByRole("table", { name: "备份历史" });
    await expect(within(table).getByText("mgw-2026-12-06.dump")).toBeVisible();

    await userEvent.click(canvas.getByRole("button", { name: "立即备份" }));
    await expect(args.onCreate).toHaveBeenCalledTimes(1);
  },
};

export const AdminReadonly: Story = {
  args: { canWrite: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // AC-9: admin sees the history and loses the manual trigger.
    await expect(canvas.queryByRole("button", { name: "立即备份" })).not.toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: "刷新备份历史" })).toBeVisible();
    const table = canvas.getByRole("table", { name: "备份历史" });
    await expect(within(table).getByText("mgw-2026-12-06.dump")).toBeVisible();
  },
};

export const ViewerEmptyReadonly: Story = {
  args: {
    canWrite: false,
    data: {
      items: [],
      total: 0,
      page: 1,
      limit: 20,
      summary: { lastSuccess: null, lastFailure: null },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("暂无备份记录")).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "立即备份" })).not.toBeInTheDocument();
    await expect(canvas.getByText(/只有所有者可以触发手动备份/)).toBeVisible();
  },
};

export const Dark: Story = {
  globals: { theme: "dark" },
};
