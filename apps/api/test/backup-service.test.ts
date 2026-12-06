import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import type { AppConfig } from "../src/config.ts";
import type { BackupRecord } from "../src/domain.ts";
import { BackupService } from "../src/governance/backup.service.ts";
import type { BackupRepository } from "../src/repositories/backup-repository.ts";

const dir = mkdtempSync(join(tmpdir(), "mgw-backup-service-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function config(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    databaseUrl: "postgres://127.0.0.1:1/nope?connect_timeout=2",
    port: 0,
    jwtSecret: "test",
    encryptionSecret: "test",
    publicOrigin: "http://127.0.0.1",
    allowedOrigins: [],
    bootstrapEmail: "owner@example.com",
    bootstrapPassword: "test",
    smtpHost: "",
    smtpPort: 587,
    smtpUser: "",
    smtpPassword: "",
    smtpFrom: "noreply@example.com",
    testModeEmailCode: true,
    demoMode: false,
    maxSessions: 10,
    sessionIdleTimeoutS: 60,
    backupDir: dir,
    ...overrides,
  };
}

describe("BackupService · 手动备份的真实结果", () => {
  it("pg_dump 失败时记录 failed 行并返回 unavailable，而不是伪造成功", async () => {
    const inserted: BackupRecord[] = [];
    const repo = {
      insert: async (record: Omit<BackupRecord, "id">) => {
        const saved = { id: inserted.length + 1, ...record };
        inserted.push(saved);
        return saved;
      },
    } as unknown as BackupRepository;

    const service = new BackupService(repo, config());
    const result = await service.createManual("admin@example.com");

    expect(result.ok).toBe(false);
    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toMatchObject({
      createdBy: "admin@example.com",
      status: "failed",
      sizeBytes: 0,
    });
    expect(inserted[0].filename).toMatch(/^mgw-.*\.dump$/);
  });

  it("列表把最近成功与最近失败分开返回，摘要不依赖可见页", async () => {
    const page = (id: number, status: "ok" | "failed"): BackupRecord => ({
      id,
      filename: `f-${id}.dump`,
      sizeBytes: 10,
      createdBy: "admin@example.com",
      createdAt: id,
      status,
    });
    const repo = {
      list: async () => [page(3, "failed")],
      count: async () => 3,
      latestByStatus: async (status: "ok" | "failed") =>
        status === "ok" ? page(2, "ok") : page(3, "failed"),
    } as unknown as BackupRepository;

    const service = new BackupService(repo, config());
    const result = await service.list({ page: 2, limit: 20 });

    expect(result).toMatchObject({ total: 3, page: 2, limit: 20 });
    expect(result.summary.lastSuccess?.id).toBe(2);
    expect(result.summary.lastFailure?.id).toBe(3);
  });
});
