import { Test } from "@nestjs/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { UpstreamRecord } from "../src/domain.ts";
import { UpstreamClientService } from "../src/gateway/upstream-client.service.ts";
import { UpstreamManagerService } from "../src/gateway/upstream-manager.service.ts";
import { RegistryRepository } from "../src/repositories/registry-repository.ts";

const NOW = new Date("2026-12-08T10:00:00Z").getTime();

function upstreamRecord(patch: Partial<UpstreamRecord> = {}): UpstreamRecord {
  return {
    id: 1,
    name: "crm",
    displayName: "crm",
    transport: "http",
    url: "http://127.0.0.1:8788/mcp",
    enabled: true,
    sensitivity: "normal",
    timeoutMs: 20_000,
    concurrency: 20,
    lastStatus: "unknown",
    lastError: "",
    lastCheckedAt: null,
    hasHeaders: false,
    ...patch,
  };
}

async function build(records: UpstreamRecord[]) {
  const rows = new Map(records.map((record) => [record.name, { ...record }]));
  const repo = {
    listUpstreams: vi.fn(async () => [...rows.values()].map((row) => ({ ...row }))),
    upstreamByName: vi.fn(async (name: string) => {
      const row = rows.get(name);
      return row ? { ...row } : null;
    }),
    setUpstreamStatus: vi.fn(
      async (name: string, status: "up" | "down", error: string, checkedAt: number) => {
        const row = rows.get(name);
        if (!row) return;
        row.lastStatus = status;
        row.lastError = error;
        row.lastCheckedAt = checkedAt;
      },
    ),
    setUpstreamEnabled: vi.fn(async (name: string, enabled: boolean) => {
      const row = rows.get(name);
      if (row) row.enabled = enabled;
    }),
  };
  const client = {
    ping: vi.fn(async (_record: UpstreamRecord) => {}),
    listToolsFor: vi.fn(async (_record: UpstreamRecord) => []),
    callTool: vi.fn(
      async (
        _record: UpstreamRecord,
        _name: string,
        _args: Record<string, unknown>,
        _timeoutMs: number,
      ) => ({ content: [] }),
    ),
  };

  const module = await Test.createTestingModule({
    providers: [
      UpstreamManagerService,
      { provide: RegistryRepository, useValue: repo },
      { provide: UpstreamClientService, useValue: client },
    ],
  }).compile();

  return { service: module.get(UpstreamManagerService), repo, client, rows };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("UpstreamManagerService · 探活节奏（AC-14）", () => {
  it("unknown/down 每 30 秒、up 每 5 分钟、禁用与未到期跳过", async () => {
    const { service, client } = await build([
      upstreamRecord({ name: "unknown", lastStatus: "unknown", lastCheckedAt: null }),
      upstreamRecord({ name: "down-due", lastStatus: "down", lastCheckedAt: NOW - 30_000 }),
      upstreamRecord({ name: "down-recent", lastStatus: "down", lastCheckedAt: NOW - 29_000 }),
      upstreamRecord({ name: "up-due", lastStatus: "up", lastCheckedAt: NOW - 300_000 }),
      upstreamRecord({ name: "up-recent", lastStatus: "up", lastCheckedAt: NOW - 299_000 }),
      upstreamRecord({ name: "disabled", enabled: false, lastCheckedAt: null }),
    ]);

    await service.probeDue(NOW);

    const probed = client.ping.mock.calls.map((call) => call[0].name);
    expect(probed.sort()).toEqual(["down-due", "unknown", "up-due"]);
    service.onModuleDestroy();
  });

  it("探活成功：置 up、清空 lastError、写入 lastCheckedAt（AC-14）", async () => {
    const { service, repo } = await build([
      upstreamRecord({
        name: "crm",
        lastStatus: "down",
        lastError: "old",
        lastCheckedAt: NOW - 60_000,
      }),
    ]);

    await service.probeDue(NOW);

    expect(repo.setUpstreamStatus).toHaveBeenCalledWith("crm", "up", "", NOW);
    service.onModuleDestroy();
  });

  it("探活失败：置 down、lastError 经 safeMessage 脱敏并写入 lastCheckedAt（AC-14 / AC-22）", async () => {
    const { service, repo, client } = await build([
      upstreamRecord({ name: "crm", lastStatus: "up", lastCheckedAt: NOW - 300_000 }),
    ]);
    client.ping.mockRejectedValue(
      new Error("fetch http://10.0.0.1:8788/mcp failed: Bearer leaked-token"),
    );

    await service.probeDue(NOW);

    const storedError = repo.setUpstreamStatus.mock.calls[0]?.[2] as string;
    expect(repo.setUpstreamStatus).toHaveBeenCalledWith("crm", "down", storedError, NOW);
    expect(storedError).toContain("[IP]");
    expect(storedError).toContain("[REDACTED]");
    expect(storedError).not.toContain("10.0.0.1");
    expect(storedError).not.toContain("leaked-token");
    service.onModuleDestroy();
  });

  it("连续 5 次失败自动软下线，之后跳过不再探测（AC-14）", async () => {
    const { service, repo, client, rows } = await build([
      upstreamRecord({ name: "crm", lastStatus: "down", lastCheckedAt: NOW - 30_000 }),
    ]);
    client.ping.mockRejectedValue(new Error("connection refused"));

    for (let i = 0; i < 5; i++) {
      await service.probeDue(NOW + i * 30_000);
    }
    expect(repo.setUpstreamEnabled).toHaveBeenCalledWith("crm", false);
    expect(rows.get("crm")?.enabled).toBe(false);

    // Auto-disabled upstreams never re-enter the probe loop.
    const callsAfterDisable = client.ping.mock.calls.length;
    await service.probeDue(NOW + 10 * 30_000);
    expect(client.ping.mock.calls.length).toBe(callsAfterDisable);
    service.onModuleDestroy();
  });

  it("ping 返回 method-not-found 时回退 tools/list，并视为成功（AC-14）", async () => {
    const { service, repo, client } = await build([
      upstreamRecord({ name: "crm", lastStatus: "unknown", lastCheckedAt: null }),
    ]);
    client.ping.mockRejectedValue(Object.assign(new Error("Method not found"), { code: -32601 }));

    await service.probeDue(NOW);

    expect(client.listToolsFor).toHaveBeenCalledTimes(1);
    expect(repo.setUpstreamStatus).toHaveBeenCalledWith("crm", "up", "", NOW);
    service.onModuleDestroy();
  });

  it("其他 ping 错误不回退 tools/list，直接标 down（AC-14）", async () => {
    const { service, repo, client } = await build([
      upstreamRecord({ name: "crm", lastStatus: "unknown", lastCheckedAt: null }),
    ]);
    client.ping.mockRejectedValue(Object.assign(new Error("boom"), { code: -32603 }));

    await service.probeDue(NOW);

    expect(client.listToolsFor).not.toHaveBeenCalled();
    expect(repo.setUpstreamStatus).toHaveBeenCalledWith("crm", "down", expect.any(String), NOW);
    service.onModuleDestroy();
  });

  it("探活不重叠：上一轮未完成时下一轮直接返回（AC-14）", async () => {
    const { service, client } = await build([
      upstreamRecord({ name: "crm", lastStatus: "unknown", lastCheckedAt: null }),
    ]);
    let release: () => void = () => {};
    client.ping.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );

    const first = service.probeDue(NOW);
    await Promise.resolve();
    await service.probeDue(NOW);
    expect(client.ping).toHaveBeenCalledTimes(1);

    release();
    await first;
    service.onModuleDestroy();
  });
});

describe("UpstreamManagerService · 工具调用不写健康字段（AC-15）", () => {
  it("调用成功只走 breaker/审计路径，不写 lastStatus/lastError/lastCheckedAt", async () => {
    const { service, repo } = await build([upstreamRecord()]);

    await service.callTool("crm", "get", {}, 1_000);

    expect(repo.setUpstreamStatus).not.toHaveBeenCalled();
    service.onModuleDestroy();
  });

  it("调用失败同样不写健康字段", async () => {
    const { service, repo, client } = await build([upstreamRecord()]);
    client.callTool.mockRejectedValue(new Error("tool exploded"));

    await expect(service.callTool("crm", "get", {}, 1_000)).rejects.toThrow("tool exploded");
    expect(repo.setUpstreamStatus).not.toHaveBeenCalled();
    service.onModuleDestroy();
  });
});
