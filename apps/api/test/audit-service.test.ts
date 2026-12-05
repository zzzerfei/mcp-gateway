import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { AuditEntry } from "../src/domain.ts";
import { AuditService } from "../src/governance/audit.service.ts";

function entry(ts: number, args = "{}"): AuditEntry {
  return {
    ts,
    requestId: `req-${ts}`,
    event: "tool_call",
    channel: "mcp",
    keyId: 1,
    userId: 1,
    userName: "owner@example.com",
    role: "admin",
    sessionId: null,
    tool: "crm__customer.get",
    upstream: "crm",
    argsDigest: null,
    argsFull: args,
    resultOk: true,
    errorCode: null,
    durationMs: 12,
    sensitive: false,
    redacted: false,
    callerIp: null,
  };
}

let dir: string;
let fallbackPath: string;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "mgw-audit-test-"));
  fallbackPath = join(dir, "fallback.jsonl");
  process.env.AUDIT_FALLBACK_PATH = fallbackPath;
});

afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
  delete process.env.AUDIT_FALLBACK_PATH;
});

describe("AuditService · 攒批 / fallback / 回放 / 脱敏", () => {
  it("攒批在单个事务里写入，PII 在入库前被掩码并打标记", async () => {
    const insertMany = vi.fn(async (_entries: AuditEntry[]) => {});
    const service = new AuditService({ insertMany } as never);
    service.log(entry(1));
    service.log(entry(2));
    service.log(entry(3, '{"phone":"13800000000"}'));
    expect(service.pending).toBe(3);
    await service.flush();
    expect(insertMany).toHaveBeenCalledTimes(1);
    const batch = insertMany.mock.calls[0][0] as AuditEntry[];
    expect(batch).toHaveLength(3);
    expect(batch[2].redacted).toBe(true);
    expect(batch[2].argsFull).toContain("138****0000");
    expect(batch[2].argsDigest).toBeTruthy();
    expect(service.pending).toBe(0);
    await service.onModuleDestroy();
  });

  it("写盘失败时 append 到 JSONL，不丢失条目", async () => {
    const insertMany = vi.fn(async (_entries: AuditEntry[]) => {
      throw new Error("db down");
    });
    const service = new AuditService({ insertMany } as never);
    service.log(entry(10));
    service.log(entry(11));
    await service.flush();
    expect(existsSync(fallbackPath)).toBe(true);
    const lines = readFileSync(fallbackPath, "utf8").trim().split("\n");
    expect(lines).toHaveLength(2);
    expect(JSON.parse(lines[0]).requestId).toBe("req-10");
    await service.onModuleDestroy();
  });

  it("重启后回放 JSONL 条目并删除文件", async () => {
    const insertMany = vi.fn(async (_entries: AuditEntry[]) => {});
    const service = new AuditService({ insertMany } as never);
    await service.onModuleInit();
    expect(insertMany).toHaveBeenCalledTimes(1);
    const replayed = insertMany.mock.calls[0][0] as AuditEntry[];
    expect(replayed.map((e) => e.requestId)).toEqual(["req-10", "req-11"]);
    expect(existsSync(fallbackPath)).toBe(false);
    await service.onModuleDestroy();
  });
});
