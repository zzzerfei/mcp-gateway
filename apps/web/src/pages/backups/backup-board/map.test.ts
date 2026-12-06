import { describe, expect, it } from "vitest";
import type { BackupDto, BackupPageDto } from "../../../api/types.ts";
import {
  BACKUP_FOOTNOTE,
  backupsSummaryText,
  formatBackupTime,
  formatSize,
  pageCount,
  toBackupRow,
  toSummaryProps,
} from "./map.ts";

const NOW = new Date(2026, 11, 5, 3, 0).getTime();

function backup(patch: Partial<BackupDto> = {}): BackupDto {
  return {
    id: 1,
    filename: "mgw-20261205-030000-000.dump",
    sizeBytes: 19_293_798,
    createdBy: "admin@example.com",
    createdAt: NOW,
    status: "ok",
    ...patch,
  };
}

function page(patch: Partial<BackupPageDto> = {}): BackupPageDto {
  return {
    items: [],
    total: 0,
    page: 1,
    limit: 20,
    summary: { lastSuccess: null, lastFailure: null },
    ...patch,
  };
}

describe("backups map · 时间、大小与状态", () => {
  it("时间与二进制单位", () => {
    expect(formatBackupTime(NOW)).toBe("12-05 03:00");
    expect(formatSize(0)).toBe("—");
    expect(formatSize(512)).toBe("512B");
    expect(formatSize(20_480)).toBe("20.0KB");
    expect(formatSize(19_293_798)).toBe("18.4MB");
    expect(formatSize(2 * 1024 * 1024 * 1024)).toBe("2.0GB");
  });

  it("行数据：触发始终是手动，失败行大小为破折号", () => {
    expect(toBackupRow(backup())).toMatchObject({
      id: "1",
      time: "12-05 03:00",
      trigger: "手动",
      size: "18.4MB",
      status: "ok",
      statusLabel: "成功",
      statusVariant: "success",
    });
    expect(
      toBackupRow(backup({ status: "failed", sizeBytes: 0, filename: "mgw-failed.dump" })),
    ).toMatchObject({ status: "failed", statusLabel: "失败", statusVariant: "danger", size: "—" });
  });
});

describe("backups map · 摘要只陈述已知事实", () => {
  it("有历史时给出最近成功/失败，且脚注不承诺自动 cron", () => {
    const lastSuccess = backup({ id: 2, createdAt: NOW - 86_400_000 });
    const lastFailure = backup({ id: 3, createdAt: NOW, status: "failed", sizeBytes: 0 });

    const summary = toSummaryProps(page({ total: 2, summary: { lastSuccess, lastFailure } }));

    expect(summary.status).toBe("failed");
    expect(summary.lastSuccess).toEqual({ at: "12-04 03:00", size: "18.4MB" });
    expect(summary.lastFailure).toEqual({
      at: "12-05 03:00",
      reason: "备份进程失败，原因见服务日志",
    });
    expect(summary.nextRun).toBeUndefined();
    expect(summary.footnote).toBe(BACKUP_FOOTNOTE);
    expect(String(summary.footnote)).toContain("不在本期范围");
  });

  it("成功晚于失败时状态为 ok；无历史数据不伪造摘要内容", () => {
    const lastFailure = backup({ id: 1, createdAt: NOW - 86_400_000, status: "failed" });
    const lastSuccess = backup({ id: 2, createdAt: NOW });

    expect(toSummaryProps(page({ total: 1, summary: { lastSuccess, lastFailure } })).status).toBe(
      "ok",
    );
    expect(toSummaryProps(page()).lastSuccess).toBeUndefined();
    expect(toSummaryProps(page()).lastFailure).toBeUndefined();
  });

  it("摘要文案与分页", () => {
    const summary = page({
      total: 6,
      summary: { lastSuccess: backup({ createdAt: NOW }), lastFailure: null },
    });
    expect(backupsSummaryText(summary)).toBe("共 6 次备份 · 最近成功 12-05 03:00");
    expect(backupsSummaryText(page())).toBe("共 0 次备份 · 最近成功 暂无");
    expect(pageCount(0)).toBe(1);
    expect(pageCount(21)).toBe(2);
  });
});
