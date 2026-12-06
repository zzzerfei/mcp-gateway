import type { INestApplication } from "@nestjs/common";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { ApiKeyService } from "../src/auth/apikey.service.ts";
import { AuthService, type TokenPayload } from "../src/auth/auth.service.ts";
import type { DomainUser } from "../src/domain.ts";
import { IdentityRepository } from "../src/repositories/identity-repository.ts";
import { RegistryRepository } from "../src/repositories/registry-repository.ts";
import { createTestApp, type TestApp } from "./test-app.ts";

// AC-1 / AC-2 / AC-3 / AC-23 / AC-25: the control-plane matrix is enforced on
// the real AppModule. Three real users, every route annotated, no mocked guard.
//
// Bootstrap-owner mustChangePassword is deliberately left to auth-api.test.ts;
// this file creates its own owner/admin so it never depends on test ordering.
const RUN = `authz-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
const backupDir = mkdtempSync(join(tmpdir(), "mgw-authz-backup-"));

type AdminRole = "owner" | "admin" | "viewer";
type Method = "get" | "post" | "put" | "delete";

interface Account {
  user: DomainUser;
  cookie: string[];
}

let harness: TestApp;
let app: INestApplication;
let owner: Account;
let admin: Account;
let viewer: Account;

const roles: Record<AdminRole, Account> = {} as Record<AdminRole, Account>;

beforeAll(async () => {
  harness = await createTestApp({ backupDir });
  app = harness.app;
  const users = app.get(IdentityRepository);
  const auth = app.get(AuthService);

  const create = async (adminRole: AdminRole): Promise<Account> => {
    const user = await users.createUser({
      email: `${RUN}-${adminRole}@example.com`,
      passwordHash: "",
      adminRole,
      toolRole: adminRole === "owner" ? "admin" : "intern",
      mustChangePassword: false,
    });
    return { user, cookie: [`mgw_jwt=${await auth.signToken(user)}`] };
  };

  owner = await create("owner");
  admin = await create("admin");
  // The spec pins the data-plane viewer fixture to the seeded account.
  const restricted = await users.findUserByEmail("restricted@example.com");
  if (!restricted) throw new Error("seed user restricted@example.com is missing");
  viewer = { user: restricted, cookie: [`mgw_jwt=${await auth.signToken(restricted)}`] };
  roles.owner = owner;
  roles.admin = admin;
  roles.viewer = viewer;

  // Registration talks to a loopback upstream in this test DB.
  await app
    .get(RegistryRepository)
    .setSetting("outbound.allowPrivateCidrs", '["127.0.0.1/32"]', "test");
});

afterAll(async () => {
  vi.restoreAllMocks();
  if (harness) await harness.close();
  rmSync(backupDir, { recursive: true, force: true });
});

function send(method: Method, path: string, cookie?: string[], body?: unknown): request.Test {
  const base = request(app.getHttpServer());
  const req =
    method === "get"
      ? base.get(path)
      : method === "post"
        ? base.post(path)
        : method === "put"
          ? base.put(path)
          : base.delete(path);
  if (cookie) req.set("Cookie", cookie);
  return body === undefined ? req : req.send(body as object);
}

function actorPayload(account: Account): TokenPayload {
  return {
    sub: account.user.id,
    email: account.user.email,
    adminRole: account.user.adminRole,
    toolRole: account.user.toolRole,
    mustChangePassword: false,
    kind: "access",
  };
}

const READ_ROUTES: Array<{ method: Method; path: string; body?: unknown }> = [
  { method: "get", path: "/api/tools" },
  { method: "get", path: "/api/upstreams" },
  { method: "get", path: "/api/permissions/matrix" },
  { method: "get", path: "/api/roles" },
  { method: "get", path: "/api/roles/restricted/rules" },
  { method: "get", path: "/api/keys" },
  { method: "get", path: "/api/audit" },
  { method: "get", path: "/api/audit/export" },
  { method: "get", path: "/api/changes" },
  { method: "get", path: "/api/stats/overview" },
  { method: "get", path: "/api/stats/timeseries" },
  { method: "get", path: "/api/breaker-state" },
  { method: "get", path: "/api/breaker-events" },
  { method: "get", path: "/api/backups" },
  { method: "get", path: "/api/settings" },
  // Read capabilities behind POST.
  { method: "post", path: "/api/rbac/preview", body: { rules: [] } },
  { method: "post", path: "/api/permissions/preview", body: { role: "restricted", rules: [] } },
];

describe("AC-1 · 未登录访问受保护端点一律 401", () => {
  it("reads, writes and /api/auth/me 都要求登录", async () => {
    for (const route of READ_ROUTES) {
      const res = await send(route.method, route.path, undefined, route.body);
      expect(res.status, `${route.method} ${route.path}`).toBe(401);
    }
    for (const [method, path] of [
      ["post", "/api/tools/crm__customer.get/override"],
      ["post", "/api/upstreams"],
      ["delete", "/api/upstreams/nope"],
      ["put", "/api/roles/restricted/rules"],
      ["post", "/api/roles/restricted/rules/rollback"],
      ["post", "/api/keys"],
      ["post", "/api/keys/1/revoke"],
      ["post", "/api/keys/1/rotate"],
      ["put", "/api/settings/gateway.timeoutMs"],
      ["post", "/api/backups"],
      ["get", "/api/auth/me"],
    ] as Array<[Method, string]>) {
      const res = await send(method, path, undefined, {});
      expect(res.status, `${method} ${path}`).toBe(401);
    }
  });
});

describe("AC-1 / AC-3 · 三种角色都能读取全部控制台数据", () => {
  it("owner / admin / viewer 的读请求都是 200", async () => {
    for (const route of READ_ROUTES) {
      for (const role of ["owner", "admin", "viewer"] as AdminRole[]) {
        const res = await send(route.method, route.path, roles[role].cookie, route.body);
        expect(res.status, `${role} ${route.method} ${route.path}`).toBe(200);
      }
    }
  });

  it("GET /api/auth/me 返回数据库中的最新角色", async () => {
    const me = await send("get", "/api/auth/me", admin.cookie);
    expect(me.status).toBe(200);
    expect(me.body).toMatchObject({ email: admin.user.email, adminRole: "admin" });
  });
});

describe("AC-2 · admin 能运行网关，不能碰用户/角色/RBAC/设置/备份", () => {
  it("工具覆写与上游注册/下线上 admin 与 owner 都通过，viewer 403", async () => {
    const override = { enabled: true };
    for (const role of ["owner", "admin"] as AdminRole[]) {
      const res = await send(
        "post",
        "/api/tools/crm__customer.get/override",
        roles[role].cookie,
        override,
      );
      expect(res.status, `override ${role}`).toBe(200);
    }
    const denied = await send(
      "post",
      "/api/tools/crm__customer.get/override",
      viewer.cookie,
      override,
    );
    expect(denied.status).toBe(403);

    vi.spyOn(globalThis, "fetch").mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            result: { tools: [{ name: "read.echo", inputSchema: { type: "object" } }] },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
    );
    for (const role of ["owner", "admin"] as AdminRole[]) {
      const res = await send("post", "/api/upstreams", roles[role].cookie, {
        name: `${RUN.slice(-6)}${role.slice(0, 1)}`,
        url: "http://127.0.0.1:8788/mcp",
      });
      expect(res.status, `register ${role}`).toBe(201);
    }
    expect(
      (
        await send("post", "/api/upstreams", viewer.cookie, {
          name: "viewer-up",
          url: "http://127.0.0.1:8788/mcp",
        })
      ).status,
    ).toBe(403);

    for (const role of ["owner", "admin"] as AdminRole[]) {
      const res = await send("delete", "/api/upstreams/not-registered", roles[role].cookie);
      expect(res.status, `disable ${role}`).toBe(200);
    }
    expect((await send("delete", "/api/upstreams/not-registered", viewer.cookie)).status).toBe(403);
  });

  it("RBAC 保存/回滚仅 owner；设置与备份写入仅 owner", async () => {
    const rules = { rules: [], dryRun: true };
    for (const [method, path, body] of [
      ["put", "/api/roles/restricted/rules", rules],
      ["post", "/api/roles/restricted/rules/rollback", { changeId: 1 }],
      ["put", "/api/settings/gateway.timeoutMs", { value: "25000" }],
      ["post", "/api/backups", {}],
    ] as Array<[Method, string, unknown]>) {
      const ownerRes = await send(method, path, owner.cookie, body);
      expect([200, 201], `owner ${path}`).toContain(ownerRes.status);
      for (const role of ["admin", "viewer"] as AdminRole[]) {
        const denied = await send(method, path, roles[role].cookie, body);
        expect(denied.status, `${role} ${path}`).toBe(403);
        expect(denied.body).toMatchObject({ statusCode: 403 });
      }
    }
  });
});

describe("AC-15 · Key 签发、撤销、轮换的角色与归属", () => {
  it("签发：owner/admin 通过，viewer 403；admin 不能授予 admin toolRole", async () => {
    for (const role of ["owner", "admin"] as AdminRole[]) {
      const res = await send("post", "/api/keys", roles[role].cookie, {
        name: `${RUN}-${role}-issue`,
        toolRole: "restricted",
      });
      expect(res.status, `issue ${role}`).toBe(201);
    }
    expect(
      (
        await send("post", "/api/keys", viewer.cookie, {
          name: `${RUN}-viewer-issue`,
          toolRole: "restricted",
        })
      ).status,
    ).toBe(403);

    const adminEscalation = await send("post", "/api/keys", admin.cookie, {
      name: `${RUN}-admin-toolrole`,
      toolRole: "admin",
    });
    expect(adminEscalation.status).toBe(403);
    const ownerGrant = await send("post", "/api/keys", owner.cookie, {
      name: `${RUN}-owner-admin-key`,
      toolRole: "admin",
    });
    expect(ownerGrant.status).toBe(201);
  });

  it("撤销：owner 任意；admin 不能动 owner 的 Key；viewer 只能撤销自己的", async () => {
    const keys = app.get(ApiKeyService);
    const ownerKey = await keys.issueKey(actorPayload(owner), {
      userId: owner.user.id,
      name: `${RUN}-owner-revoke`,
      toolRole: "restricted",
    });
    const viewerKey = await keys.issueKey(actorPayload(owner), {
      userId: viewer.user.id,
      name: `${RUN}-viewer-revoke`,
      toolRole: "restricted",
    });
    if (!ownerKey.ok || !viewerKey.ok) throw new Error("fixture issuance failed");

    const revoke = (id: number, account: Account) =>
      send("post", `/api/keys/${id}/revoke`, account.cookie, { reason: "manual" });

    expect((await revoke(ownerKey.value.key.id, admin)).status).toBe(403);
    expect((await revoke(ownerKey.value.key.id, viewer)).status).toBe(403);
    expect((await revoke(viewerKey.value.key.id, owner)).status).toBe(200);
  });

  it("viewer 可以撤销自己的 Key", async () => {
    const keys = app.get(ApiKeyService);
    const issued = await keys.issueKey(actorPayload(owner), {
      userId: viewer.user.id,
      name: `${RUN}-viewer-own`,
      toolRole: "restricted",
    });
    if (!issued.ok) throw new Error("fixture issuance failed");
    const res = await send("post", `/api/keys/${issued.value.key.id}/revoke`, viewer.cookie, {
      reason: "manual",
    });
    expect(res.status).toBe(200);
  });

  it("轮换：owner 任意；admin 不能动 owner 的 Key；viewer 403", async () => {
    const keys = app.get(ApiKeyService);
    const ownerKey = await keys.issueKey(actorPayload(owner), {
      userId: owner.user.id,
      name: `${RUN}-owner-rotate`,
      toolRole: "restricted",
    });
    const viewerKey = await keys.issueKey(actorPayload(owner), {
      userId: viewer.user.id,
      name: `${RUN}-viewer-rotate`,
      toolRole: "restricted",
    });
    if (!ownerKey.ok || !viewerKey.ok) throw new Error("fixture issuance failed");

    const rotate = (id: number, account: Account) =>
      send("post", `/api/keys/${id}/rotate`, account.cookie, { graceMs: 0 });

    expect((await rotate(ownerKey.value.key.id, admin)).status).toBe(403);
    expect((await rotate(viewerKey.value.key.id, viewer)).status).toBe(403);
    expect((await rotate(viewerKey.value.key.id, admin)).status).toBe(200);
  });

  it("admin 不能通过轮换刷新 admin toolRole 的 Key，owner 可以", async () => {
    const keys = app.get(ApiKeyService);
    // Only the owner may create an admin-toolRole key; the admin then must not
    // be able to refresh it into a new credential.
    const adminToolKey = await keys.issueKey(actorPayload(owner), {
      userId: viewer.user.id,
      name: `${RUN}-admin-tool-rotate`,
      toolRole: "admin",
    });
    if (!adminToolKey.ok) throw new Error("fixture issuance failed");

    const rotate = (account: Account) =>
      send("post", `/api/keys/${adminToolKey.value.key.id}/rotate`, account.cookie, { graceMs: 0 });

    expect((await rotate(admin)).status).toBe(403);
    expect((await rotate(owner)).status).toBe(200);
  });

  it("不存在的 Key 返回 404", async () => {
    expect(
      (await send("post", "/api/keys/999999/revoke", owner.cookie, { reason: "manual" })).status,
    ).toBe(404);
    expect(
      (await send("post", "/api/keys/999999/rotate", owner.cookie, { graceMs: 0 })).status,
    ).toBe(404);
  });
});
