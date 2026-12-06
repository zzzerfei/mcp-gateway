import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, within } from "storybook/test";
import { BackupSummary } from "./BackupSummary.tsx";

const meta = {
  title: "Business/BackupSummary",
  component: BackupSummary,
  args: {
    status: "ok",
    lastSuccess: { at: "12-05 03:00", size: "18.4MB", durationMs: 412 },
  },
  decorators: [
    (Story) => (
      <div className="w-full max-w-[56rem]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof BackupSummary>;

export default meta;
type Story = StoryObj<typeof meta>;

export const OkManual: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const section = canvas.getByRole("region", { name: "备份摘要" });

    await expect(within(section).getByText("正常")).toBeVisible();
    await expect(within(section).getByText("最近成功")).toBeVisible();
    await expect(within(section).getByText("12-05 03:00")).toBeVisible();
    await expect(within(section).getByText("18.4MB · 412ms")).toBeVisible();

    // Dec 5 spec puts backup cron out of scope: without a caller-provided
    // schedule the next-run card is omitted rather than invented.
    await expect(within(section).queryByText("下次运行")).not.toBeInTheDocument();
    await expect(section).not.toHaveTextContent(/cron/i);
    await expect(
      within(section).getByText("备份由手动或外部调度触发；网关不内置自动备份任务。"),
    ).toBeVisible();
  },
};

export const ConfiguredSchedule: Story = {
  args: {
    nextRun: {
      label: "外部调度 · 每日 03:00",
      hint: "由部署侧配置，网关不内置调度",
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const section = canvas.getByRole("region", { name: "备份摘要" });

    // The caller may describe an external schedule; the card does not promise
    // that the gateway itself runs one.
    await expect(within(section).getByText("下次运行")).toBeVisible();
    await expect(within(section).getByText("外部调度 · 每日 03:00")).toBeVisible();
    await expect(within(section).getByText("由部署侧配置，网关不内置调度")).toBeVisible();
  },
};

export const Failed: Story = {
  args: {
    status: "failed",
    lastSuccess: { at: "12-04 03:00", size: "17.9MB", durationMs: 398 },
    lastFailure: { at: "12-05 03:00", reason: "磁盘空间不足" },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const section = canvas.getByRole("region", { name: "备份摘要" });

    await expect(within(section).getAllByText("最近失败")).toHaveLength(2);
    await expect(within(section).getByText("12-05 03:00")).toBeVisible();
    await expect(within(section).getByText("磁盘空间不足")).toBeVisible();
    // The alert marker is text, not only the red border.
    await expect(within(section).getByText("需关注")).toBeVisible();
  },
};

export const Running: Story = {
  args: {
    status: "running",
    runningSince: "10:02",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const section = canvas.getByRole("region", { name: "备份摘要" });

    await expect(within(section).getByText("进行中")).toBeVisible();
    await expect(within(section).getByText(/备份进行中/)).toBeVisible();
    await expect(within(section).getByText(/10:02/)).toBeVisible();
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
  args: {
    status: "failed",
    lastSuccess: { at: "12-04 03:00", size: "17.9MB", durationMs: 398 },
    lastFailure: { at: "12-05 03:00", reason: "磁盘空间不足" },
  },
};
