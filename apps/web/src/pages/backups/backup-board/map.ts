// Backups page view model.
//
// The backing table has no trigger/duration/error columns, so the page only
// states what it knows: when, which file, how big, and whether it succeeded.
// It never invents a schedule — the Dec 5 spec puts the automatic backup cron
// out of scope, and the footnote says so on every render.
//
// Status is derived by comparing the newest success and the newest failure:
// a failure that happened after the last success is what "最近失败" means.

import type { BackupDto, BackupPageDto } from "../../../api/types.ts";
import type { TagVariant } from "../../../components/basics/Tag/Tag.tsx";
import type { BackupSummaryProps } from "../../../components/business/BackupSummary/BackupSummary.tsx";

export const BACKUP_PAGE_SIZE = 20;

export const BACKUP_CRON_NOTE = "自动备份 cron 不在本期范围；本期只支持手动备份与历史查看。";

export const BACKUP_FOOTNOTE =
  "自动备份 cron 不在本期范围；备份由管理员手动触发（pg_dump），本页不承诺定时任务。";

export type BackupStatus = "ok" | "failed";

export interface BackupRow {
  id: string;
  time: string;
  filename: string;
  trigger: string;
  size: string;
  status: BackupStatus;
  statusLabel: string;
  statusVariant: TagVariant;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** "12-05 03:00" — the wireframe's history column. */
export function formatBackupTime(ts: number): string {
  const date = new Date(ts);
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Binary units; zero means the file was never written (failed run). */
export function formatSize(bytes: number): string {
  if (bytes <= 0) return "—";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(1)}GB`;
  if (mb >= 1) return `${mb.toFixed(1)}MB`;
  const kb = bytes / 1024;
  return kb >= 1 ? `${kb.toFixed(1)}KB` : `${bytes}B`;
}

export function statusLabel(status: BackupStatus): string {
  return status === "ok" ? "成功" : "失败";
}

export function statusTagVariant(status: BackupStatus): TagVariant {
  return status === "ok" ? "success" : "danger";
}

export function toBackupRow(backup: BackupDto): BackupRow {
  return {
    id: String(backup.id),
    time: formatBackupTime(backup.createdAt),
    filename: backup.filename,
    // The gateway has no scheduler, so every recorded run was manual.
    trigger: "手动",
    size: formatSize(backup.sizeBytes),
    status: backup.status,
    statusLabel: statusLabel(backup.status),
    statusVariant: statusTagVariant(backup.status),
  };
}

/**
 * The summary card exists only when something has run. An empty history gets
 * the explicit out-of-scope note plus the table's empty state instead of a
 * green "正常" tile that would imply a healthy schedule.
 */
export function toSummaryProps(page: BackupPageDto): BackupSummaryProps {
  const { lastSuccess, lastFailure } = page.summary;
  const failureIsLatest =
    lastFailure !== null && (lastSuccess === null || lastFailure.createdAt > lastSuccess.createdAt);

  return {
    status: failureIsLatest ? "failed" : "ok",
    lastSuccess: lastSuccess
      ? {
          at: formatBackupTime(lastSuccess.createdAt),
          size: formatSize(lastSuccess.sizeBytes),
        }
      : undefined,
    lastFailure: lastFailure
      ? {
          at: formatBackupTime(lastFailure.createdAt),
          // The schema has no error column; the detail stays in the service log.
          reason: "备份进程失败，原因见服务日志",
        }
      : undefined,
    footnote: BACKUP_FOOTNOTE,
  };
}

export function backupsSummaryText(page: BackupPageDto): string {
  return `共 ${page.total.toLocaleString("zh-CN")} 次备份 · 最近成功 ${lastSuccessLabel(page)}`;
}

function lastSuccessLabel(page: BackupPageDto): string {
  return page.summary.lastSuccess ? formatBackupTime(page.summary.lastSuccess.createdAt) : "暂无";
}

export function pageCount(total: number, limit = BACKUP_PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / limit));
}
