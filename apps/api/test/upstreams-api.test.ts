import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { AuthService } from "../src/auth/auth.service.ts";
import { decryptJson } from "../src/auth/crypto.ts";
import type { UpstreamRecord } from "../src/domain.ts";
import { IdentityRepository } from "../src/repositories/identity-repository.ts";
import { RegistryRepository } from "../src/repositories/registry-repository.ts";
import { startStrictUpstream, type StrictUpstream } from "./strict-upstream.ts";
import { createTestApp, type TestApp } from "./test-app.ts";

// AC-1/2/3/4/6/7/8/9/10/20/21/22 at the HTTP contract seam: real AppModule,
// real Postgres, a strict MCP upstream whose Authorization header is recorded.
const RUN = `upstreams-api-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
const TOKEN = "route-token";

let harness: TestApp;
let app: INestApplication;
let ownerCookie: string[];
let viewerCookie: string[];
let strict: StrictUpstream;
let otherStrict: StrictUpstream;

const server = () => app.getHttpServer();

async function getUpstream(name: string): Promise<UpstreamRecord | undefined> {
  const res = await request(server()).get("/api/upstreams").set("Cookie", ownerCookie);
  expect(res.status).toBe(200);
  return (res.body as UpstreamRecord[]).find((row) => row.name === name);
}

async function changeCount(targetId: string): Promise<number> {
  const res = await request(server())
    .get("/api/changes?targetType=upstream&limit=200")
    .set("Cookie", ownerCookie);
  expect(res.status).toBe(200);
  // Count only this candidate's changes: other test files run in parallel and
  // may register their own upstreams, which would otherwise move a global total.
  const items = res.body.items as Array<{ targetId: string }>;
  return items.filter((item) => item.targetId === targetId).length;
}

beforeAll(async () => {
  harness = await createTestApp();
  app = harness.app;
  const auth = app.get(AuthService);
  const users = app.get(IdentityRepository);

  const owner = await users.createUser({
    email: `${RUN}-owner@example.com`,
    passwordHash: "",
    adminRole: "owner",
    toolRole: "admin",
    mustChangePassword: false,
  });
  ownerCookie = [`mgw_jwt=${await auth.signToken(owner)}`];

  const viewer = await users.createUser({
    email: `${RUN}-viewer@example.com`,
    passwordHash: "",
    adminRole: "viewer",
    toolRole: "intern",
    mustChangePassword: false,
  });
  viewerCookie = [`mgw_jwt=${await auth.signToken(viewer)}`];

  await app
    .get(RegistryRepository)
    .setSetting("outbound.allowPrivateCidrs", '["127.0.0.1/32"]', "test");

  strict = await startStrictUpstream({
    token: TOKEN,
    tools: [
      { name: "echo", description: "echo", inputSchema: { type: "object" } },
      { name: "sum", description: "sum", inputSchema: { type: "object" } },
    ],
  });
  otherStrict = await startStrictUpstream({
    tools: [{ name: "other", description: "other", inputSchema: { type: "object" } }],
  });
});

afterAll(async () => {
  vi.restoreAllMocks();
  if (strict) await strict.close();
  if (otherStrict) await otherStrict.close();
  if (harness) await harness.close();
});

describe("GET /api/upstreams · 健康读模型与 OpenAPI（AC-20）", () => {
  it("注册带 headers 的上游：返回读模型字段，响应不出现 header 值（AC-1）", async () => {
    const created = await request(server())
      .post("/api/upstreams")
      .set("Cookie", ownerCookie)
      .send({
        name: "route-health",
        url: strict.url,
        sensitivity: "normal",
        headers: { Authorization: `Bearer ${TOKEN}`, "X-Trace": "read-model" },
      });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ name: "route-health", tools: 2 });
    expect(JSON.stringify(created.body)).not.toContain(TOKEN);

    const res = await request(server()).get("/api/upstreams").set("Cookie", ownerCookie);
    expect(res.status).toBe(200);
    const row = (res.body as UpstreamRecord[]).find((item) => item.name === "route-health");
    expect(row).toMatchObject({
      lastStatus: "up",
      lastError: "",
      hasHeaders: true,
    });
    expect(typeof row?.lastCheckedAt).toBe("number");
    expect(["unknown", "up", "down"]).toContain(row?.lastStatus);
    expect(JSON.stringify(res.body)).not.toContain(TOKEN);
    expect(JSON.stringify(res.body)).not.toContain("read-model");
  });

  it("OpenAPI 描述 GET /api/upstreams 的响应 DTO 与 test 路径（AC-20 / AC-9）", async () => {
    const res = await request(server()).get("/openapi.json");
    expect(res.status).toBe(200);
    expect(res.body.paths).toHaveProperty("/api/upstreams");
    expect(res.body.paths).toHaveProperty("/api/upstreams/test");
    const schema = res.body.components.schemas.UpstreamSummaryDto;
    expect(schema.properties).toHaveProperty("lastError");
    expect(schema.properties).toHaveProperty("lastCheckedAt");
    expect(schema.properties).toHaveProperty("hasHeaders");
    expect(schema.properties.lastStatus.enum).toEqual(["unknown", "up", "down"]);
  });
});

describe("POST /api/upstreams · headers 生命周期（AC-2 / AC-3 / AC-4 / AC-7 / AC-8）", () => {
  it("省略 headers 且 origin 未变：用已存 headers 刷新工具（AC-2）", async () => {
    const before = strict.authorizations.filter((auth) => auth === `Bearer ${TOKEN}`).length;

    const refreshed = await request(server())
      .post("/api/upstreams")
      .set("Cookie", ownerCookie)
      .send({ name: "route-health", url: strict.url, sensitivity: "normal" });

    expect(refreshed.status).toBe(201);
    expect(refreshed.body).toMatchObject({ name: "route-health", tools: 2 });
    const after = strict.authorizations.filter((auth) => auth === `Bearer ${TOKEN}`).length;
    expect(after).toBeGreaterThan(before);

    const tools = await request(server()).get("/api/tools").set("Cookie", ownerCookie);
    expect(tools.body.map((tool: { name: string }) => tool.name)).toContain("route-health__echo");
  });

  it("替换凭据：写入新的加密 headers，响应仍不出现值（AC-3）", async () => {
    const res = await request(server())
      .post("/api/upstreams")
      .set("Cookie", ownerCookie)
      .send({
        name: "route-health",
        url: strict.url,
        sensitivity: "normal",
        headers: { Authorization: `Bearer ${TOKEN}`, "X-Rotated": "yes" },
      });
    expect(res.status).toBe(201);
    expect(JSON.stringify(res.body)).not.toContain(TOKEN);

    const encrypted = await app.get(RegistryRepository).headersEncFor("route-health");
    if (!encrypted) throw new Error("replaced headers were not stored");
    expect(decryptJson("test-encryption-secret", encrypted)).toEqual({
      Authorization: `Bearer ${TOKEN}`,
      "X-Rotated": "yes",
    });
  });

  it("省略 headers 但 origin 变化：400 且提示重填或清除（AC-4）", async () => {
    const before = await getUpstream("route-health");

    const res = await request(server())
      .post("/api/upstreams")
      .set("Cookie", ownerCookie)
      .send({
        name: "route-health",
        url: strict.url.replace("127.0.0.1", "localhost"),
        sensitivity: "normal",
      });

    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain("origin");
    const after = await getUpstream("route-health");
    expect(after?.lastCheckedAt).toBe(before?.lastCheckedAt);
  });

  it("清除凭据：401 也保存，返回 warning、保留快照、健康标 down（AC-3 / AC-7）", async () => {
    const registered = await request(server())
      .post("/api/upstreams")
      .set("Cookie", ownerCookie)
      .send({
        name: "route-clear",
        url: strict.url,
        sensitivity: "normal",
        headers: { Authorization: `Bearer ${TOKEN}` },
      });
    expect(registered.status).toBe(201);

    const cleared = await request(server())
      .post("/api/upstreams")
      .set("Cookie", ownerCookie)
      .send({ name: "route-clear", url: strict.url, sensitivity: "normal", headers: {} });

    expect(cleared.status).toBe(201);
    expect(cleared.body.warning).toContain("清除凭据");
    expect(cleared.body.tools).toBe(2);

    const row = await getUpstream("route-clear");
    expect(row).toMatchObject({ hasHeaders: false, lastStatus: "down" });
    expect(row?.lastError).toBeTruthy();
    expect(row?.lastError).not.toContain(TOKEN);
    expect(row?.lastError).not.toContain("Bearer");

    const tools = await request(server()).get("/api/tools").set("Cookie", ownerCookie);
    const names = tools.body.map((tool: { name: string }) => tool.name);
    expect(names).toContain("route-clear__echo");

    const changes = await request(server())
      .get("/api/changes?targetType=upstream&limit=200")
      .set("Cookie", ownerCookie);
    const record = changes.body.items.find(
      (item: { targetId: string; action: string }) =>
        item.targetId === "route-clear" && item.action === "update",
    );
    expect(record).toBeTruthy();
    expect(record.after).toEqual({ hasHeaders: false });
    expect(JSON.stringify(record)).not.toContain(TOKEN);
  });

  it("注册失败不改变已有上游健康；创建失败不写库（AC-8）", async () => {
    const before = await getUpstream("route-health");

    const failed = await request(server())
      .post("/api/upstreams")
      .set("Cookie", ownerCookie)
      .send({
        name: "route-health",
        url: strict.url,
        sensitivity: "normal",
        headers: { Authorization: "Bearer wrong-token" },
      });
    expect(failed.status).toBe(502);

    const after = await getUpstream("route-health");
    expect(after).toMatchObject({
      lastStatus: before?.lastStatus,
      lastError: before?.lastError,
      lastCheckedAt: before?.lastCheckedAt,
    });

    const missing = await request(server())
      .post("/api/upstreams")
      .set("Cookie", ownerCookie)
      .send({
        name: "route-unreachable",
        url: "http://127.0.0.1:1/mcp",
        sensitivity: "normal",
        headers: { Authorization: "Bearer x" },
      });
    expect(missing.status).toBe(502);
    expect(await getUpstream("route-unreachable")).toBeUndefined();
  });
});

describe("headers 校验（AC-6 / AC-21）", () => {
  const cases: Array<[string, Record<string, string>, string, string]> = [
    ["reserved", { Accept: "application/json" }, "headers.Accept", "该 header 由传输层管理"],
    [
      "duplicate",
      { Authorization: "a", authorization: "b" },
      "headers.authorization",
      "header 名重复",
    ],
    ["crlf", { "X-Test": "a\r\nX-Injected: 1" }, "headers.X-Test", "header 值不能包含换行"],
    ["token", { "Bad Header": "v" }, "headers.Bad Header", "header 名只允许 RFC token 字符"],
  ];

  it("注册接口逐项返回 400 与字段错误，不写库", async () => {
    for (const [label, headers, field, message] of cases) {
      const res = await request(server())
        .post("/api/upstreams")
        .set("Cookie", ownerCookie)
        .send({ name: `route-invalid-${label}`, url: strict.url, sensitivity: "normal", headers });
      expect(res.status, label).toBe(400);
      expect(res.body.error, label).toBe("请求参数校验失败");
      expect(res.body.fields[field], label).toBe(message);
      expect(await getUpstream(`route-invalid-${label}`)).toBeUndefined();
    }
  });

  it("测试连接接口使用同一份名单（AC-21）", async () => {
    const reserved = await request(server())
      .post("/api/upstreams/test")
      .set("Cookie", ownerCookie)
      .send({ url: strict.url, headers: { Host: "evil.example" } });
    expect(reserved.status).toBe(400);
    expect(reserved.body.fields["headers.Host"]).toBe("该 header 由传输层管理");

    const overLimit: Record<string, string> = {};
    for (let i = 0; i < 21; i++) overLimit[`x-h-${i}`] = "v";
    const tooMany = await request(server())
      .post("/api/upstreams/test")
      .set("Cookie", ownerCookie)
      .send({ url: strict.url, headers: overLimit });
    expect(tooMany.status).toBe(400);
    expect(JSON.stringify(tooMany.body.fields)).toContain("header 最多 20 条");
  });
});

describe("POST /api/upstreams/test · 只测不存（AC-9 / AC-10）", () => {
  it("返回工具数与耗时，不写快照、不写 change_log、不创建上游（AC-9）", async () => {
    const toolsBefore = await request(server()).get("/api/tools").set("Cookie", ownerCookie);
    const changesBefore = await changeCount("route-candidate");

    const res = await request(server())
      .post("/api/upstreams/test")
      .set("Cookie", ownerCookie)
      .send({
        name: "route-candidate",
        url: strict.url,
        headers: { Authorization: `Bearer ${TOKEN}` },
      });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, tools: 2 });
    expect(typeof res.body.latencyMs).toBe("number");

    const toolsAfter = await request(server()).get("/api/tools").set("Cookie", ownerCookie);
    expect(toolsAfter.body).toEqual(toolsBefore.body);
    expect(await changeCount("route-candidate")).toBe(changesBefore);
    expect(await getUpstream("route-candidate")).toBeUndefined();
  });

  it("同名且 URL 完全相同：成功置 up、失败置 down 并脱敏（AC-10 / AC-22）", async () => {
    await request(server())
      .post("/api/upstreams")
      .set("Cookie", ownerCookie)
      .send({
        name: "route-probe",
        url: strict.url,
        sensitivity: "normal",
        headers: { Authorization: `Bearer ${TOKEN}` },
      });
    await app.get(RegistryRepository).setUpstreamStatus("route-probe", "down", "old error", 1);

    const ok = await request(server())
      .post("/api/upstreams/test")
      .set("Cookie", ownerCookie)
      .send({
        name: "route-probe",
        url: strict.url,
        headers: { Authorization: `Bearer ${TOKEN}` },
      });
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ ok: true, tools: 2 });
    expect(await getUpstream("route-probe")).toMatchObject({ lastStatus: "up", lastError: "" });

    const failed = await request(server())
      .post("/api/upstreams/test")
      .set("Cookie", ownerCookie)
      .send({
        name: "route-probe",
        url: strict.url,
        headers: { Authorization: "Bearer wrong-token" },
      });
    expect(failed.status).toBe(502);
    expect(JSON.stringify(failed.body)).not.toContain("wrong-token");
    const row = await getUpstream("route-probe");
    expect(row?.lastStatus).toBe("down");
    expect(row?.lastError).toBeTruthy();
    expect(row?.lastError).not.toContain("wrong-token");
    expect(row?.lastError).not.toContain("Bearer");
  });

  it("同名但 URL 不同：不更新已存上游的健康", async () => {
    await request(server())
      .post("/api/upstreams")
      .set("Cookie", ownerCookie)
      .send({
        name: "route-other-target",
        url: strict.url,
        sensitivity: "normal",
        headers: { Authorization: `Bearer ${TOKEN}` },
      });
    const before = await getUpstream("route-other-target");

    // Explicit headers bypass the stored-credential origin guard: this test is
    // about the health write not following a *different* target.
    const res = await request(server())
      .post("/api/upstreams/test")
      .set("Cookie", ownerCookie)
      .send({ name: "route-other-target", url: otherStrict.url, headers: {} });

    expect(res.status).toBe(200);
    expect(res.body.tools).toBe(1);
    const after = await getUpstream("route-other-target");
    expect(after?.lastCheckedAt).toBe(before?.lastCheckedAt);
    expect(after?.lastStatus).toBe(before?.lastStatus);
  });

  it("viewer 写接口 403、读接口 200（AC-9 / AC-23）", async () => {
    const write = await request(server())
      .post("/api/upstreams/test")
      .set("Cookie", viewerCookie)
      .send({ url: strict.url });
    expect(write.status).toBe(403);

    const register = await request(server())
      .post("/api/upstreams")
      .set("Cookie", viewerCookie)
      .send({ name: "route-viewer", url: strict.url, sensitivity: "normal" });
    expect(register.status).toBe(403);

    const read = await request(server()).get("/api/upstreams").set("Cookie", viewerCookie);
    expect(read.status).toBe(200);
  });
});
