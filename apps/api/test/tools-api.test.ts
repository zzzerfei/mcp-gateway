import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AuthService } from "../src/auth/auth.service.ts";
import { IdentityRepository } from "../src/repositories/identity-repository.ts";
import { RegistryRepository } from "../src/repositories/registry-repository.ts";
import { startStrictUpstream, type StrictUpstream } from "./strict-upstream.ts";
import { createTestApp, type TestApp } from "./test-app.ts";

// The console playground is a control-plane route that must reuse the data
// plane's governance chain. These tests pin the wire contract (content,
// isError, errorCode, requestId, durationMs), the capability boundary, and the
// fact that the upstream receives the arguments through the real SDK client.
const RUN = `tools-api-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
const TOKEN = "console-route-token";
const UPSTREAM = "console-strict";

let harness: TestApp;
let app: INestApplication;
let ownerCookie: string[];
let viewerCookie: string[];
let strict: StrictUpstream;

const server = () => app.getHttpServer();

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

  const created = await request(server())
    .post("/api/upstreams")
    .set("Cookie", ownerCookie)
    .send({
      name: UPSTREAM,
      url: strict.url,
      sensitivity: "normal",
      headers: { Authorization: `Bearer ${TOKEN}` },
    });
  expect(created.status).toBe(201);
});

afterAll(async () => {
  if (strict) await strict.close();
  if (harness) await harness.close();
});

describe("POST /api/tools/:name/call · 控制台调用", () => {
  it("owner 调用成功：返回内容、requestId 与耗时，上游收到参数", async () => {
    const res = await request(server())
      .post(`/api/tools/${UPSTREAM}__echo/call`)
      .set("Cookie", ownerCookie)
      .send({ arguments: { text: "hello console" } });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      isError: false,
      errorCode: null,
      content: [{ type: "text", text: "strict ok: hello console" }],
    });
    expect(res.body.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.body.durationMs).toBeGreaterThanOrEqual(0);
    expect(strict.calls.at(-1)).toEqual({
      name: "echo",
      args: { text: "hello console" },
    });
  });

  it("未知工具以 200 + isError 返回 TOOL_NOT_FOUND，不抛 HTTP 500", async () => {
    const res = await request(server())
      .post(`/api/tools/${UPSTREAM}__missing/call`)
      .set("Cookie", ownerCookie)
      .send({ arguments: {} });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ isError: true, errorCode: "TOOL_NOT_FOUND" });
    expect(res.body.requestId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("viewer 没有 tools:call，直接 403", async () => {
    const res = await request(server())
      .post(`/api/tools/${UPSTREAM}__echo/call`)
      .set("Cookie", viewerCookie)
      .send({ arguments: { text: "nope" } });

    expect(res.status).toBe(403);
  });

  it("arguments 必须是对象；数组被 400 拒绝", async () => {
    const res = await request(server())
      .post(`/api/tools/${UPSTREAM}__echo/call`)
      .set("Cookie", ownerCookie)
      .send({ arguments: [] });

    expect(res.status).toBe(400);
  });

  it("OpenAPI 暴露调用路径与结果 DTO", async () => {
    const res = await request(server()).get("/openapi.json");
    expect(res.status).toBe(200);
    expect(res.body.paths).toHaveProperty("/api/tools/{name}/call");
    const schema = res.body.components.schemas.CallToolResultDto;
    expect(schema.properties).toHaveProperty("content");
    expect(schema.properties).toHaveProperty("isError");
    expect(schema.properties).toHaveProperty("errorCode");
    expect(schema.properties).toHaveProperty("requestId");
    expect(schema.properties).toHaveProperty("durationMs");
  });
});
