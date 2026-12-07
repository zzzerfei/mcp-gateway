import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ApiKeyService } from "../src/auth/apikey.service.ts";
import type { TokenPayload } from "../src/auth/auth.service.ts";
import { loadConfig } from "../src/config.ts";
import { IdentityRepository } from "../src/repositories/identity-repository.ts";
import { createTestApp, type TestApp } from "./test-app.ts";

let harness: TestApp;
let app: INestApplication;
let adminKey: string;
let restrictedKey: string;
const config = loadConfig();

const initialize = () => ({
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: { protocolVersion: "2025-06-18", clientInfo: { name: "test" } },
});

beforeAll(async () => {
  harness = await createTestApp();
  app = harness.app;
  const keys = app.get(ApiKeyService);
  const users = app.get(IdentityRepository);
  const owner = await users.findUserByEmail(config.bootstrapEmail);
  const restricted = await users.findUserByEmail("restricted@example.com");
  if (!owner || !restricted) throw new Error("seed users are missing");
  const ownerActor: TokenPayload = {
    sub: owner.id,
    email: owner.email,
    adminRole: owner.adminRole,
    toolRole: owner.toolRole,
    mustChangePassword: false,
    kind: "access",
  };
  const admin = await keys.issueKey(ownerActor, {
    userId: owner.id,
    name: "test-admin",
    toolRole: "admin",
  });
  const restrictedIssued = await keys.issueKey(ownerActor, {
    userId: restricted.id,
    name: "test-restricted",
    toolRole: "restricted",
  });
  if (!admin.ok || !restrictedIssued.ok) throw new Error("test key issuance failed");
  adminKey = admin.value.raw;
  restrictedKey = restrictedIssued.value.raw;
});

afterAll(async () => {
  if (harness) await harness.close();
});

describe("路由 · MCP 传输与会话（真实 Postgres）", () => {
  it("initialize 返回会话头与协议版本 2025-06-18，非法 Origin 403", async () => {
    const server = app.getHttpServer();
    const good = await request(server)
      .post("/mcp")
      .set("Authorization", `Bearer ${adminKey}`)
      .send(initialize());
    expect(good.status).toBe(200);
    expect(good.headers["mcp-session-id"]).toBeTruthy();
    expect(good.headers["mcp-protocol-version"]).toBe("2025-06-18");
    expect(good.body.result.protocolVersion).toBe("2025-06-18");

    const bad = await request(server)
      .post("/mcp")
      .set("Authorization", `Bearer ${adminKey}`)
      .set("Origin", "https://evil.example")
      .send(initialize());
    expect(bad.status).toBe(403);
  });

  it("JWT 进不了 /mcp；带旧会话 ID 换 Key 时 caller 仍按原会话判定", async () => {
    const server = app.getHttpServer();
    expect(
      (await request(server).post("/mcp").set("Cookie", "mgw_jwt=fake").send(initialize())).status,
    ).toBe(401);

    // Admin initializes, then a restricted key reuses the same session.
    const init = await request(server)
      .post("/mcp")
      .set("Authorization", `Bearer ${adminKey}`)
      .send(initialize());
    const sessionId = init.headers["mcp-session-id"];
    const list = await request(server)
      .post("/mcp")
      .set("Authorization", `Bearer ${restrictedKey}`)
      .set("Mcp-Session-Id", sessionId)
      .send({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    expect(list.status).toBe(200);
    const names = list.body.result.tools.map((tool: { name: string }) => tool.name);
    expect(names).toContain("crm__secret.token");
    expect(names.length).toBeGreaterThan(2);
  });

  it("restricted 角色 tools/list 与 tools/call 同源：未列出的工具返回 FORBIDDEN", async () => {
    const server = app.getHttpServer();
    const init = await request(server)
      .post("/mcp")
      .set("Authorization", `Bearer ${restrictedKey}`)
      .send(initialize());
    const sessionId = init.headers["mcp-session-id"];
    const list = await request(server)
      .post("/mcp")
      .set("Authorization", `Bearer ${restrictedKey}`)
      .set("Mcp-Session-Id", sessionId)
      .send({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    const names = list.body.result.tools.map((tool: { name: string }) => tool.name);
    expect(names.sort()).toEqual(["crm__customer.get", "crm__customer.list"]);

    const forbidden = await request(server)
      .post("/mcp")
      .set("Authorization", `Bearer ${restrictedKey}`)
      .set("Mcp-Session-Id", sessionId)
      .send({
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: { name: "crm__secret.token", arguments: {} },
      });
    expect(forbidden.status).toBe(200);
    expect(forbidden.body.result.isError).toBe(true);
    expect(JSON.stringify(forbidden.body.result.content)).toContain("FORBIDDEN");
  });

  it("tools/list 返回 MCP 客户端可校验的 inputSchema", async () => {
    const server = app.getHttpServer();
    const init = await request(server)
      .post("/mcp")
      .set("Authorization", `Bearer ${adminKey}`)
      .send(initialize());
    const sessionId = init.headers["mcp-session-id"];
    const list = await request(server)
      .post("/mcp")
      .set("Authorization", `Bearer ${adminKey}`)
      .set("Mcp-Session-Id", sessionId)
      .send({ jsonrpc: "2.0", id: 2, method: "tools/list" });

    expect(list.status).toBe(200);
    const tools = list.body.result.tools as Array<{
      name: string;
      inputSchema: Record<string, unknown>;
    }>;
    expect(tools.length).toBeGreaterThan(0);
    for (const tool of tools) {
      // The official MCP SDK validates tools/list and rejects a schema without
      // type: "object"; an empty object is not a valid tool input schema.
      expect(tool.inputSchema, tool.name).toMatchObject({ type: "object" });
    }
  });

  it("DELETE /mcp 终止会话，之后再带该会话 ID 返回 404", async () => {
    const server = app.getHttpServer();
    const init = await request(server)
      .post("/mcp")
      .set("Authorization", `Bearer ${adminKey}`)
      .send(initialize());
    const sessionId = init.headers["mcp-session-id"];
    expect((await request(server).delete("/mcp").set("Mcp-Session-Id", sessionId)).status).toBe(
      200,
    );
    expect((await request(server).get("/mcp").set("Mcp-Session-Id", sessionId)).status).toBe(404);
    expect(
      (
        await request(server)
          .post("/mcp")
          .set("Authorization", `Bearer ${adminKey}`)
          .set("Mcp-Session-Id", sessionId)
          .send({ jsonrpc: "2.0", id: 4, method: "ping" })
      ).status,
    ).toBe(404);
  });

  it("OpenAPI 契约与 Zod 注册路径同源", async () => {
    const res = await request(app.getHttpServer()).get("/openapi.json");
    expect(res.status).toBe(200);
    expect(res.body.openapi).toMatch(/^3\./);
    const paths = res.body.paths as Record<string, unknown>;
    expect(paths).toHaveProperty("/api/health");
    expect(paths).toHaveProperty("/api/auth/login/code");
    expect(paths).toHaveProperty("/api/keys");
  });
});
