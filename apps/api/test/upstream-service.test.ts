import { Test } from "@nestjs/testing";
import { describe, expect, it, vi } from "vitest";
import { decryptJson, encryptJson } from "../src/auth/crypto.ts";
import { ErrorCode, GatewayToolError } from "../src/common/errors.ts";
import { CONFIG } from "../src/config.ts";
import type { UpstreamRecord } from "../src/domain.ts";
import { UpstreamAdminService } from "../src/gateway/upstream-admin.service.ts";
import { UpstreamClientService } from "../src/gateway/upstream-client.service.ts";
import { ToolRegistryService, type ToolDef } from "../src/gateway/registry.service.ts";
import { ChangeLogService } from "../src/governance/change-log.service.ts";
import { RegistryRepository } from "../src/repositories/registry-repository.ts";

const SECRET = "test-encryption-secret";
const TOOLS: ToolDef[] = [
  { name: "echo", description: "echo", inputSchema: { type: "object" } },
  { name: "lookup", description: "lookup", inputSchema: { type: "object" } },
];

function upstreamRecord(patch: Partial<UpstreamRecord> = {}): UpstreamRecord {
  return {
    id: 1,
    name: "strict",
    displayName: "strict",
    transport: "http",
    url: "http://127.0.0.1:8788/mcp",
    enabled: true,
    sensitivity: "normal",
    timeoutMs: 20_000,
    concurrency: 20,
    lastStatus: "up",
    lastError: "",
    lastCheckedAt: 1_000,
    hasHeaders: true,
    ...patch,
  };
}

interface BuildOptions {
  existing?: UpstreamRecord | null;
  storedHeaders?: Record<string, string> | null;
  tools?: ToolDef[];
}

async function build(options: BuildOptions = {}) {
  const storedHeaders = options.storedHeaders ?? null;
  const repo = {
    upstreamByName: vi.fn(async (_name: string) => options.existing ?? null),
    headersEncFor: vi.fn(async (_name: string) =>
      storedHeaders ? encryptJson(SECRET, storedHeaders) : null,
    ),
    upsertUpstream: vi.fn(
      async (
        _name: string,
        _url: string,
        _sensitivity: "normal" | "high",
        _headersEnc?: string | null,
      ) => {},
    ),
    setUpstreamStatus: vi.fn(
      async (_name: string, _status: "up" | "down", _error: string, _checkedAt: number) => {},
    ),
    setUpstreamEnabled: vi.fn(async (_name: string, _enabled: boolean) => {}),
    countSnapshotsFor: vi.fn(async (_name: string) => 2),
    listUpstreams: vi.fn(async () => (options.existing ? [options.existing] : [])),
  };
  const client = {
    listTools: vi.fn(
      async (_url: string, _headers: Record<string, string> = {}) => options.tools ?? TOOLS,
    ),
    storedHeaders: vi.fn(async (_name: string) => storedHeaders ?? {}),
    closeUpstream: vi.fn(async (_name: string) => {}),
  };
  const registry = {
    refreshUpstream: vi.fn(
      async (_name: string, _tools: ToolDef[], _sensitivity: "normal" | "high") => {},
    ),
  };
  const changes = { record: vi.fn(async (_record: { before: unknown; after: unknown }) => 1) };

  const module = await Test.createTestingModule({
    providers: [
      UpstreamAdminService,
      { provide: RegistryRepository, useValue: repo },
      { provide: UpstreamClientService, useValue: client },
      { provide: ToolRegistryService, useValue: registry },
      { provide: ChangeLogService, useValue: changes },
      { provide: CONFIG, useValue: { encryptionSecret: SECRET } },
    ],
  }).compile();

  return { service: module.get(UpstreamAdminService), repo, client, registry, changes };
}

describe("UpstreamAdminService · 注册/编辑的 headers 生命周期（AC-2 / AC-3 / AC-4）", () => {
  it("省略 headers 且 origin 未变：复用已存凭据拉 tools/list（AC-2）", async () => {
    const { service, repo, client } = await build({
      existing: upstreamRecord(),
      storedHeaders: { Authorization: "Bearer stored-token" },
    });

    const result = await service.register(
      { name: "strict", url: "http://127.0.0.1:8788/mcp", sensitivity: "normal" },
      "owner@example.com",
    );

    expect(result).toMatchObject({ ok: true, value: { name: "strict", tools: 2 } });
    expect(client.listTools).toHaveBeenCalledWith("http://127.0.0.1:8788/mcp", {
      Authorization: "Bearer stored-token",
    });
    // undefined means "keep the encrypted value as-is".
    expect(repo.upsertUpstream).toHaveBeenCalledWith(
      "strict",
      "http://127.0.0.1:8788/mcp",
      "normal",
      undefined,
    );
  });

  it("省略 headers 但 origin 变化且已有凭据：400（invalid），不拉取也不写库（AC-4）", async () => {
    const { service, repo, client } = await build({
      existing: upstreamRecord(),
      storedHeaders: { Authorization: "Bearer stored-token" },
    });

    const result = await service.register(
      { name: "strict", url: "http://localhost:8788/mcp", sensitivity: "normal" },
      "owner@example.com",
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe("invalid");
      expect(result.message).toContain("origin");
    }
    expect(client.listTools).not.toHaveBeenCalled();
    expect(repo.upsertUpstream).not.toHaveBeenCalled();
  });

  it("显式替换：加密写入新 headers 并刷新快照（AC-3）", async () => {
    const { service, repo, registry } = await build({
      existing: upstreamRecord(),
      storedHeaders: { Authorization: "Bearer old" },
    });

    const result = await service.register(
      {
        name: "strict",
        url: "http://127.0.0.1:8788/mcp",
        sensitivity: "normal",
        headers: { Authorization: "Bearer new" },
      },
      "owner@example.com",
    );

    expect(result.ok).toBe(true);
    const stored = repo.upsertUpstream.mock.calls[0]?.[3];
    expect(typeof stored).toBe("string");
    expect(decryptJson(SECRET, stored as string)).toEqual({ Authorization: "Bearer new" });
    expect(registry.refreshUpstream).toHaveBeenCalledWith("strict", TOOLS, "normal");
  });

  it("显式清除成功：headers_enc 写 null、无 warning、刷新快照（AC-3 / AC-7）", async () => {
    const { service, repo, registry } = await build({
      existing: upstreamRecord(),
      storedHeaders: { Authorization: "Bearer old" },
    });

    const result = await service.register(
      { name: "strict", url: "http://127.0.0.1:8788/mcp", sensitivity: "normal", headers: {} },
      "owner@example.com",
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toEqual({ name: "strict", tools: 2 });
      expect(result.value.warning).toBeUndefined();
    }
    expect(repo.upsertUpstream).toHaveBeenCalledWith(
      "strict",
      "http://127.0.0.1:8788/mcp",
      "normal",
      null,
    );
    expect(registry.refreshUpstream).toHaveBeenCalled();
  });

  it("显式清除但 tools/list 失败：保存 null、返回 warning、健康标 down、保留旧快照（AC-7）", async () => {
    const { service, repo, client, registry, changes } = await build({
      existing: upstreamRecord(),
      storedHeaders: { Authorization: "Bearer old" },
    });
    client.listTools.mockRejectedValue(
      new Error("connect http://10.0.0.1:8788/mcp failed: Bearer secret-token"),
    );

    const result = await service.register(
      { name: "strict", url: "http://127.0.0.1:8788/mcp", sensitivity: "normal", headers: {} },
      "owner@example.com",
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.tools).toBe(2);
      expect(result.value.warning).toContain("清除凭据");
    }
    expect(repo.upsertUpstream).toHaveBeenCalledWith(
      "strict",
      "http://127.0.0.1:8788/mcp",
      "normal",
      null,
    );
    expect(registry.refreshUpstream).not.toHaveBeenCalled();
    const storedError = repo.setUpstreamStatus.mock.calls[0]?.[2] as string;
    expect(repo.setUpstreamStatus).toHaveBeenCalledWith(
      "strict",
      "down",
      storedError,
      expect.any(Number),
    );
    expect(storedError).toContain("[IP]");
    expect(storedError).toContain("[REDACTED]");
    expect(storedError).not.toContain("10.0.0.1");
    expect(storedError).not.toContain("secret-token");
    const logged = JSON.stringify(changes.record.mock.calls);
    expect(logged).not.toContain("secret-token");
  });

  it("带新 headers 拉取失败：返回 5xx 语义且不写库（保留旧健康）（AC-8）", async () => {
    const { service, repo, client } = await build({
      existing: upstreamRecord({ lastStatus: "up", lastCheckedAt: 1_000 }),
      storedHeaders: { Authorization: "Bearer old" },
    });
    client.listTools.mockRejectedValue(new Error("connection refused"));

    const result = await service.register(
      {
        name: "strict",
        url: "http://127.0.0.1:8788/mcp",
        sensitivity: "normal",
        headers: { Authorization: "Bearer new" },
      },
      "owner@example.com",
    );

    expect(result).toMatchObject({ ok: false, reason: "unavailable" });
    expect(repo.upsertUpstream).not.toHaveBeenCalled();
    expect(repo.setUpstreamStatus).not.toHaveBeenCalled();
  });

  it("成功注册置 up、清空 lastError、更新 lastCheckedAt（AC-8）", async () => {
    const { service, repo } = await build({ existing: null });

    const result = await service.register(
      { name: "strict", url: "http://127.0.0.1:8788/mcp", sensitivity: "normal" },
      "owner@example.com",
    );

    expect(result.ok).toBe(true);
    expect(repo.setUpstreamStatus).toHaveBeenCalledWith("strict", "up", "", expect.any(Number));
  });

  it("change_log 只记录 hasHeaders 前后值，不含 header 值（AC-1 / AC-22）", async () => {
    const { service, changes } = await build({
      existing: upstreamRecord({ hasHeaders: true }),
      storedHeaders: { Authorization: "Bearer stored-token" },
    });

    await service.register(
      { name: "strict", url: "http://127.0.0.1:8788/mcp", sensitivity: "normal" },
      "owner@example.com",
    );

    expect(changes.record).toHaveBeenCalledTimes(1);
    const record = changes.record.mock.calls[0]?.[0];
    expect(record.before).toEqual({ hasHeaders: true });
    expect(record.after).toEqual({ hasHeaders: true });
    expect(JSON.stringify(record)).not.toContain("stored-token");
  });
});

describe("UpstreamAdminService · 测试连接（AC-9 / AC-10）", () => {
  it("返回工具数与耗时，不写快照、不写 change_log、不写库（AC-9）", async () => {
    const { service, repo, client, registry, changes } = await build();

    const result = await service.testConnection({
      url: "http://127.0.0.1:8788/mcp",
      headers: { Authorization: "Bearer probe" },
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.ok).toBe(true);
      expect(result.value.tools).toBe(2);
      expect(result.value.latencyMs).toBeGreaterThanOrEqual(0);
    }
    expect(client.listTools).toHaveBeenCalledWith("http://127.0.0.1:8788/mcp", {
      Authorization: "Bearer probe",
    });
    expect(repo.upsertUpstream).not.toHaveBeenCalled();
    expect(repo.setUpstreamStatus).not.toHaveBeenCalled();
    expect(registry.refreshUpstream).not.toHaveBeenCalled();
    expect(changes.record).not.toHaveBeenCalled();
  });

  it("同名同 URL 测试成功：更新 lastStatus / lastError / lastCheckedAt（AC-10）", async () => {
    const { service, repo } = await build({
      existing: upstreamRecord({ name: "strict", url: "http://127.0.0.1:8788/mcp" }),
    });

    const result = await service.testConnection({
      name: "strict",
      url: "http://127.0.0.1:8788/mcp",
      headers: { Authorization: "Bearer probe" },
    });

    expect(result.ok).toBe(true);
    expect(repo.setUpstreamStatus).toHaveBeenCalledWith("strict", "up", "", expect.any(Number));
    expect(repo.upsertUpstream).not.toHaveBeenCalled();
  });

  it("同名同 URL 测试失败：健康标 down、错误脱敏，返回 502 语义（AC-10 / AC-22）", async () => {
    const { service, repo, client } = await build({
      existing: upstreamRecord({ name: "strict", url: "http://127.0.0.1:8788/mcp" }),
    });
    client.listTools.mockRejectedValue(new Error("fetch http://10.1.2.3:9/mcp Bearer probe-token"));

    const result = await service.testConnection({
      name: "strict",
      url: "http://127.0.0.1:8788/mcp",
      headers: { Authorization: "Bearer probe-token" },
    });

    expect(result).toMatchObject({ ok: false, reason: "unavailable" });
    const storedError = repo.setUpstreamStatus.mock.calls[0]?.[2] as string;
    expect(storedError).toContain("[IP]");
    expect(storedError).not.toContain("10.1.2.3");
    expect(storedError).not.toContain("probe-token");
  });

  it("同名但 URL 不同：不更新已存上游的健康", async () => {
    const { service, repo } = await build({
      existing: upstreamRecord({ name: "strict", url: "http://127.0.0.1:8788/mcp" }),
    });

    await service.testConnection({
      name: "strict",
      url: "http://127.0.0.1:9999/mcp",
      headers: { Authorization: "Bearer probe" },
    });

    expect(repo.setUpstreamStatus).not.toHaveBeenCalled();
  });

  it("省略 headers 且同名同 origin：复用已存凭据；origin 变化则 400（AC-10 / AC-4）", async () => {
    const same = await build({
      existing: upstreamRecord({ name: "strict", url: "http://127.0.0.1:8788/mcp" }),
      storedHeaders: { Authorization: "Bearer stored-token" },
    });
    await same.service.testConnection({ name: "strict", url: "http://127.0.0.1:8788/mcp" });
    expect(same.client.listTools).toHaveBeenCalledWith("http://127.0.0.1:8788/mcp", {
      Authorization: "Bearer stored-token",
    });

    const changed = await build({
      existing: upstreamRecord({ name: "strict", url: "http://127.0.0.1:8788/mcp" }),
      storedHeaders: { Authorization: "Bearer stored-token" },
    });
    const result = await changed.service.testConnection({
      name: "strict",
      url: "http://localhost:8788/mcp",
    });
    expect(result).toMatchObject({ ok: false, reason: "invalid" });
    expect(changed.client.listTools).not.toHaveBeenCalled();
  });

  it("SSRF 拒绝映射为 forbidden（AC-10）", async () => {
    const { service, client } = await build();
    client.listTools.mockRejectedValue(new GatewayToolError(ErrorCode.FORBIDDEN, "出站地址被拒绝"));

    const result = await service.testConnection({ url: "http://10.0.0.1:8788/mcp" });

    expect(result).toMatchObject({ ok: false, reason: "forbidden" });
  });
});
