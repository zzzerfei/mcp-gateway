import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ApiKeyService } from "../src/auth/apikey.service.ts";
import { AuthService, type TokenPayload } from "../src/auth/auth.service.ts";
import type { DomainUser } from "../src/domain.ts";
import { IdentityRepository } from "../src/repositories/identity-repository.ts";
import { createTestApp, type TestApp } from "./test-app.ts";

// AC-7: owner-only custom-role lifecycle. Built-ins are immutable; a role that
// still has active keys cannot be deleted.
const RUN = `roles-api-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

let harness: TestApp;
let app: INestApplication;
let owner: { user: DomainUser; cookie: string[] };
let admin: { user: DomainUser; cookie: string[] };
let viewer: { user: DomainUser; cookie: string[] };

beforeAll(async () => {
  harness = await createTestApp();
  app = harness.app;
  const users = app.get(IdentityRepository);
  const auth = app.get(AuthService);

  const create = async (
    adminRole: "owner" | "admin",
  ): Promise<{ user: DomainUser; cookie: string[] }> => {
    const user = await users.createUser({
      email: `${RUN}-${adminRole}@example.com`,
      passwordHash: "",
      adminRole,
      toolRole: adminRole === "owner" ? "admin" : "restricted",
      mustChangePassword: false,
    });
    return { user, cookie: [`mgw_jwt=${await auth.signToken(user)}`] };
  };
  owner = await create("owner");
  admin = await create("admin");
  const restricted = await users.findUserByEmail("restricted@example.com");
  if (!restricted) throw new Error("seed user restricted@example.com is missing");
  viewer = { user: restricted, cookie: [`mgw_jwt=${await auth.signToken(restricted)}`] };
});

afterAll(async () => {
  if (harness) await harness.close();
});

function send(
  method: "get" | "post" | "delete",
  path: string,
  cookie?: string[],
  body?: unknown,
): request.Test {
  const base = request(app.getHttpServer());
  const req =
    method === "get" ? base.get(path) : method === "post" ? base.post(path) : base.delete(path);
  if (cookie) req.set("Cookie", cookie);
  return body === undefined ? req : req.send(body as object);
}

function ownerActor(): TokenPayload {
  return {
    sub: owner.user.id,
    email: owner.user.email,
    adminRole: "owner",
    toolRole: owner.user.toolRole,
    mustChangePassword: false,
    accountKind: "human",
    isDemo: false,
    kind: "access",
  };
}

describe("AC-7 · 自定义角色 CRUD", () => {
  it("owner 建/删自定义角色；admin/viewer 403", async () => {
    const name = `custom_${RUN.slice(-6)}`;
    const created = await send("post", "/api/roles", owner.cookie, {
      name,
      description: "custom role",
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ name, isBuiltin: false });

    expect((await send("post", "/api/roles", owner.cookie, { name })).status).toBe(409);
    expect((await send("post", "/api/roles", admin.cookie, { name: `${name}_x` })).status).toBe(
      403,
    );
    expect((await send("post", "/api/roles", viewer.cookie, { name: `${name}_y` })).status).toBe(
      403,
    );

    expect((await send("delete", `/api/roles/${name}`, owner.cookie)).status).toBe(200);
    expect((await send("delete", `/api/roles/${name}`, owner.cookie)).status).toBe(404);
  });

  it("内置角色不可删；非法角色名 400", async () => {
    expect((await send("delete", "/api/roles/intern", owner.cookie)).status).toBe(409);
    expect((await send("post", "/api/roles", owner.cookie, { name: "Bad Name" })).status).toBe(400);
  });

  it("仍被活动 Key 引用的角色不能删", async () => {
    const name = `inuse_${RUN.slice(-6)}`;
    expect((await send("post", "/api/roles", owner.cookie, { name })).status).toBe(201);

    const issued = await app.get(ApiKeyService).issueKey(ownerActor(), {
      name: `${RUN}-in-use-key`,
      toolRole: name,
    });
    if (!issued.ok) throw new Error("fixture issuance failed");

    expect((await send("delete", `/api/roles/${name}`, owner.cookie)).status).toBe(409);

    await app.get(ApiKeyService).revokeKey(ownerActor(), issued.value.key.id, "test");
    expect((await send("delete", `/api/roles/${name}`, owner.cookie)).status).toBe(200);
  });
});
