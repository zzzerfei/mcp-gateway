import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiKeyService } from "../src/auth/apikey.service.ts";
import type { TokenPayload } from "../src/auth/auth.service.ts";
import { loadConfig } from "../src/config.ts";
import { UpstreamClientService } from "../src/gateway/upstream-client.service.ts";
import { IdentityRepository } from "../src/repositories/identity-repository.ts";
import { RegistryRepository } from "../src/repositories/registry-repository.ts";
import { createTestApp, type TestApp } from "./test-app.ts";

// BOT-2 follow-up: in a fresh process the caller's RBAC rules load lazily on
// the first tools/list. A client is allowed to call tools/call first, and that
// path used to decide against an empty (default-deny) rule cache. This file
// owns a dedicated app so no earlier test can warm the cache — otherwise the
// assertion would pass for the wrong reason.
//
let harness: TestApp;
let app: INestApplication;
let restrictedKey: string;
let upstreamClient: UpstreamClientService;

const initialize = () => ({
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: { protocolVersion: "2025-06-18", clientInfo: { name: "call-first-test" } },
});

beforeAll(async () => {
  harness = await createTestApp();
  app = harness.app;
  upstreamClient = app.get(UpstreamClientService);
  const users = app.get(IdentityRepository);
  const owner = await users.findUserByEmail(loadConfig().bootstrapEmail);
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
  const issued = await app.get(ApiKeyService).issueKey(ownerActor, {
    userId: restricted.id,
    name: "call-first-test",
    toolRole: "restricted",
  });
  if (!issued.ok) throw new Error("test key issuance failed");
  restrictedKey = issued.value.raw;
  // The seeded mock upstream is loopback. SSRF protection blocks it by default;
  // this is the same test-only exception admin-api.test.ts makes.
  await app
    .get(RegistryRepository)
    .setSetting("outbound.allowPrivateCidrs", '["127.0.0.1/32"]', "test");
});

beforeEach(() => {
  // Each test asserts on its own fetch call count; a spy left from the
  // previous test would carry its calls over.
  vi.restoreAllMocks();
});

afterAll(async () => {
  vi.restoreAllMocks();
  if (harness) await harness.close();
});

describe("BOT-2 · 新进程直接 tools/call，不依赖先前的 tools/list", () => {
  it("initialize 预热调用者规则后，已授权工具直接调用成功", async () => {
    const callSpy = vi
      .spyOn(upstreamClient, "callTool")
      .mockResolvedValue({ content: [{ type: "text", text: "mock ok" }], isError: false });
    const server = app.getHttpServer();
    const init = await request(server)
      .post("/mcp")
      .set("Authorization", `Bearer ${restrictedKey}`)
      .send(initialize());
    expect(init.status).toBe(200);
    const sessionId = init.headers["mcp-session-id"];
    expect(sessionId).toBeTruthy();

    // No tools/list was ever sent. Before the fix this returned FORBIDDEN.
    const called = await request(server)
      .post("/mcp")
      .set("Authorization", `Bearer ${restrictedKey}`)
      .set("Mcp-Session-Id", sessionId)
      .send({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "crm__customer.get", arguments: {} },
      });

    expect(called.status).toBe(200);
    expect(called.body.result.isError).toBe(false);
    expect(JSON.stringify(called.body.result.content)).toContain("mock ok");
    expect(callSpy).toHaveBeenCalledTimes(1);
  });

  it("规则未覆盖的工具仍默认拒绝，且不会打到上游", async () => {
    const callSpy = vi
      .spyOn(upstreamClient, "callTool")
      .mockResolvedValue({ content: [{ type: "text", text: "mock ok" }], isError: false });
    const server = app.getHttpServer();
    const init = await request(server)
      .post("/mcp")
      .set("Authorization", `Bearer ${restrictedKey}`)
      .send(initialize());
    const sessionId = init.headers["mcp-session-id"];

    const forbidden = await request(server)
      .post("/mcp")
      .set("Authorization", `Bearer ${restrictedKey}`)
      .set("Mcp-Session-Id", sessionId)
      .send({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "crm__secret.token", arguments: {} },
      });

    expect(forbidden.status).toBe(200);
    expect(forbidden.body.result.isError).toBe(true);
    expect(JSON.stringify(forbidden.body.result.content)).toContain("FORBIDDEN");
    expect(callSpy).not.toHaveBeenCalled();
  });
});
