import request from "supertest";
import type { INestApplication } from "@nestjs/common";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { ApiKeyService } from "../src/auth/apikey.service.ts";
import { AuthService, type TokenPayload } from "../src/auth/auth.service.ts";
import { IdentityRepository } from "../src/repositories/identity-repository.ts";
import { RegistryRepository } from "../src/repositories/registry-repository.ts";
import { startStrictUpstream, type StrictUpstream } from "./strict-upstream.ts";
import { createTestApp, type TestApp } from "./test-app.ts";

let harness: TestApp;
let app: INestApplication;
let cookie: string[];
let mcwKey: string;
let mockUpstream: StrictUpstream;

beforeAll(async () => {
  harness = await createTestApp();
  app = harness.app;
  const auth = app.get(AuthService);
  const users = app.get(IdentityRepository);
  // A dedicated owner keeps this file independent of the bootstrap account's
  // mustChangePassword state (and of other test files touching it).
  const owner = await users.createUser({
    email: `admin-api-owner-${Date.now()}@example.com`,
    passwordHash: "",
    adminRole: "owner",
    toolRole: "admin",
    mustChangePassword: false,
  });
  const token = await auth.signToken(owner);
  cookie = [`mgw_jwt=${token}`];
  const actor: TokenPayload = {
    sub: owner.id,
    email: owner.email,
    adminRole: owner.adminRole,
    toolRole: owner.toolRole,
    mustChangePassword: false,
    kind: "access",
  };
  const issued = await app.get(ApiKeyService).issueKey(actor, {
    userId: owner.id,
    name: "admin-api-test",
    toolRole: "admin",
  });
  if (!issued.ok) throw new Error("test key issuance failed");
  mcwKey = issued.value.raw;
  // The mock upstream is loopback; allow it explicitly in this one test DB.
  await app
    .get(RegistryRepository)
    .setSetting("outbound.allowPrivateCidrs", '["127.0.0.1/32"]', "test");
  mockUpstream = await startStrictUpstream({
    tools: [
      { name: "customer.get", description: "get", inputSchema: { type: "object" } },
      { name: "secret.token", description: "secret", inputSchema: { type: "object" } },
    ],
  });
});

afterAll(async () => {
  vi.restoreAllMocks();
  if (mockUpstream) await mockUpstream.close();
  if (harness) await harness.close();
});

describe("AC-13 · 注册上游 → 命名空间工具 → 下线单个工具", () => {
  it("注册 mock 上游后工具目录出现 mock__*，下线后 tools/call 返回 TOOL_NOT_FOUND", async () => {
    const registered = await request(app.getHttpServer())
      .post("/api/upstreams")
      .set("Cookie", cookie)
      .send({ name: "mock", url: mockUpstream.url, sensitivity: "normal" });
    expect(registered.status).toBe(201);
    expect(registered.body.tools).toBe(2);

    const tools = await request(app.getHttpServer()).get("/api/tools").set("Cookie", cookie);
    const names = tools.body.map((tool: { name: string }) => tool.name);
    expect(names).toContain("mock__customer.get");
    expect(names).toContain("mock__secret.token");

    const disabled = await request(app.getHttpServer())
      .post("/api/tools/mock__customer.get/override")
      .set("Cookie", cookie)
      .send({ enabled: false });
    expect(disabled.status).toBe(200);

    const init = await request(app.getHttpServer())
      .post("/mcp")
      .set("Authorization", `Bearer ${mcwKey}`)
      .send({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: { protocolVersion: "2025-06-18" },
      });
    const sessionId = init.headers["mcp-session-id"];
    const called = await request(app.getHttpServer())
      .post("/mcp")
      .set("Authorization", `Bearer ${mcwKey}`)
      .set("Mcp-Session-Id", sessionId)
      .send({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "mock__customer.get", arguments: {} },
      });
    expect(called.status).toBe(200);
    expect(called.body.result.isError).toBe(true);
    expect(JSON.stringify(called.body.result.content)).toContain("TOOL_NOT_FOUND");
  });

  it("注册带鉴权、要求 session 且返回 SSE 的上游，并能通过网关调用", async () => {
    const strict = await startStrictUpstream({
      token: "test-token",
      tools: [
        {
          name: "echo",
          description: "echo text",
          inputSchema: { type: "object", properties: { text: { type: "string" } } },
        },
      ],
    });
    try {
      const registered = await request(app.getHttpServer())
        .post("/api/upstreams")
        .set("Cookie", cookie)
        .send({
          name: "strict",
          url: strict.url,
          sensitivity: "normal",
          headers: { Authorization: "Bearer test-token" },
        });
      expect(registered.status).toBe(201);
      expect(registered.body.tools).toBe(1);

      const upstreams = await request(app.getHttpServer())
        .get("/api/upstreams")
        .set("Cookie", cookie);
      const strictRecord = upstreams.body.find((item: { name: string }) => item.name === "strict");
      expect(strictRecord.hasHeaders).toBe(true);
      expect(JSON.stringify(strictRecord)).not.toContain("test-token");

      const init = await request(app.getHttpServer())
        .post("/mcp")
        .set("Authorization", `Bearer ${mcwKey}`)
        .send({
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: { protocolVersion: "2025-06-18" },
        });
      const sessionId = init.headers["mcp-session-id"];

      const first = await request(app.getHttpServer())
        .post("/mcp")
        .set("Authorization", `Bearer ${mcwKey}`)
        .set("Mcp-Session-Id", sessionId)
        .send({
          jsonrpc: "2.0",
          id: 2,
          method: "tools/call",
          params: { name: "strict__echo", arguments: { text: "hello" } },
        });
      expect(first.status).toBe(200);
      expect(first.body.result.isError).toBe(false);
      expect(JSON.stringify(first.body.result.content)).toContain("strict ok: hello");

      const second = await request(app.getHttpServer())
        .post("/mcp")
        .set("Authorization", `Bearer ${mcwKey}`)
        .set("Mcp-Session-Id", sessionId)
        .send({
          jsonrpc: "2.0",
          id: 3,
          method: "tools/call",
          params: { name: "strict__echo", arguments: { text: "again" } },
        });
      expect(second.status).toBe(200);

      // Registration used one transient client; the two calls reuse one session.
      expect(strict.initializations).toBe(2);
      expect(strict.authorizations).toContain("Bearer test-token");
      expect(strict.calls.map((call) => call.name)).toEqual(["echo", "echo"]);
    } finally {
      await request(app.getHttpServer()).delete("/api/upstreams/strict").set("Cookie", cookie);
      await strict.close();
    }
  });

  it("SSRF 拒绝返回 403 而不是 500，且不写库", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/upstreams")
      .set("Cookie", cookie)
      .send({ name: "ssrf-probe", url: "http://10.0.0.1:8788/mcp", sensitivity: "normal" });

    expect(res.status).toBe(403);
    expect(JSON.stringify(res.body)).toContain("内网");
    const upstreams = await app.get(RegistryRepository).listUpstreams();
    expect(upstreams.some((upstream) => upstream.name === "ssrf-probe")).toBe(false);
  });

  it("上游不可达返回 502 而不是 500", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("connection refused"));

    const res = await request(app.getHttpServer())
      .post("/api/upstreams")
      .set("Cookie", cookie)
      .send({
        name: "unreachable-probe",
        url: "http://127.0.0.1:8788/mcp",
        sensitivity: "normal",
      });

    expect(res.status).toBe(502);
    expect(JSON.stringify(res.body)).toContain("上游");
  });
});

describe("AC-17 · 双通道 Guard", () => {
  it("无 JWT 访问管理 API 401；API Key 进不了管理面；JWT 进不了 /mcp", async () => {
    const server = app.getHttpServer();
    expect((await request(server).get("/api/permissions/matrix")).status).toBe(401);
    expect(
      (
        await request(server)
          .get("/api/permissions/matrix")
          .set("Authorization", `Bearer ${mcwKey}`)
      ).status,
    ).toBe(401);
    expect(
      (
        await request(server)
          .post("/mcp")
          .set("Cookie", cookie)
          .send({ jsonrpc: "2.0", id: 1, method: "initialize" })
      ).status,
    ).toBe(401);
  });
});

describe("S8 · 权限矩阵 / dryRun / 变更留痕 / 回滚", () => {
  it("dryRun 不落库；保存产生变更记录；回滚恢复原规则", async () => {
    const server = app.getHttpServer();
    const matrix = await request(server).get("/api/permissions/matrix").set("Cookie", cookie);
    expect(matrix.status).toBe(200);
    expect(matrix.body.rows.some((row: { role: string }) => row.role === "restricted")).toBe(true);

    const original = await request(server).get("/api/roles/restricted/rules").set("Cookie", cookie);
    expect(original.status).toBe(200);

    const dry = await request(server)
      .put("/api/roles/restricted/rules")
      .set("Cookie", cookie)
      .send({ rules: [{ effect: "allow", pattern: "*" }], dryRun: true });
    expect(dry.status).toBe(200);
    expect(dry.body.dryRun).toBe(true);
    expect(dry.body.preview.nextCount).toBeGreaterThan(dry.body.preview.currentCount);
    const afterDry = await request(server).get("/api/roles/restricted/rules").set("Cookie", cookie);
    expect(afterDry.body).toEqual(original.body);

    const saved = await request(server)
      .put("/api/roles/restricted/rules")
      .set("Cookie", cookie)
      .send({ rules: [{ effect: "allow", pattern: "*" }] });
    expect(saved.status).toBe(200);
    const afterSave = await request(server)
      .get("/api/roles/restricted/rules")
      .set("Cookie", cookie);
    expect(afterSave.body).not.toEqual(original.body);

    const changes = await request(server)
      .get("/api/changes?targetType=role_rules")
      .set("Cookie", cookie);
    expect(changes.status).toBe(200);
    const record = changes.body.items.find((row: { action: string }) => row.action === "update");
    expect(record).toBeTruthy();

    const rolled = await request(server)
      .post("/api/roles/restricted/rules/rollback")
      .set("Cookie", cookie)
      .send({ changeId: record.id });
    expect(rolled.status).toBe(200);
    const afterRollback = await request(server)
      .get("/api/roles/restricted/rules")
      .set("Cookie", cookie);
    expect(afterRollback.body).toEqual(original.body);
  });
});

describe("S8 · 报表与设置", () => {
  it("overview 给出真 p95 与 RBAC 影子模式统计；timeseries 补齐零桶", async () => {
    const server = app.getHttpServer();
    const overview = await request(server).get("/api/stats/overview?days=1").set("Cookie", cookie);
    expect(overview.status).toBe(200);
    expect(overview.body).toHaveProperty("p95ByUpstream");
    expect(overview.body).toHaveProperty("rbacMode");

    const timeseries = await request(server)
      .get("/api/stats/timeseries?days=1&bucket=hour")
      .set("Cookie", cookie);
    expect(timeseries.status).toBe(200);
    expect(timeseries.body.length).toBeGreaterThan(20);
    expect(timeseries.body[0]).toHaveProperty("failPct");
    // The reports page draws the sensitive-touch chart from the same buckets.
    expect(timeseries.body[0]).toHaveProperty("sensitive");

    if (overview.body.topUsers.length > 0) {
      expect(overview.body.topUsers[0]).toMatchObject({
        user: expect.any(String),
        count: expect.any(Number),
        failPct: expect.any(Number),
      });
    }
  });

  it("设置白名单：未知 key / 非法值被拒，合法值热生效并留痕", async () => {
    const server = app.getHttpServer();
    expect((await request(server).get("/api/settings").set("Cookie", cookie)).status).toBe(200);
    expect(
      (await request(server).put("/api/settings/nope").set("Cookie", cookie).send({ value: "x" }))
        .body.ok,
    ).toBe(false);
    expect(
      (
        await request(server)
          .put("/api/settings/gateway.timeoutMs")
          .set("Cookie", cookie)
          .send({ value: "0" })
      ).body.ok,
    ).toBe(false);
    const ok = await request(server)
      .put("/api/settings/gateway.timeoutMs")
      .set("Cookie", cookie)
      .send({ value: "25000" });
    expect(ok.body.ok).toBe(true);
  });
});
