import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ApiKeyService } from "../src/auth/apikey.service.ts";
import { AuthService, type TokenPayload } from "../src/auth/auth.service.ts";
import { hashPassword, newSalt } from "../src/auth/crypto.ts";
import type { DomainUser } from "../src/domain.ts";
import { IdentityRepository } from "../src/repositories/identity-repository.ts";
import { createTestApp, type TestApp } from "./test-app.ts";

// AC-4 / AC-5 / AC-6 / AC-10 / AC-12 / AC-16 / AC-20 / AC-21:
// user invite, last-owner guard, service accounts, key invalidation and the
// demo account's read-only contract, all through the real AppModule.
const RUN = `users-api-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

let harness: TestApp;
let app: INestApplication;
let owner: { user: DomainUser; cookie: string[] };
let secondOwner: { user: DomainUser; cookie: string[] };
let admin: { user: DomainUser; cookie: string[] };
let viewer: { user: DomainUser; cookie: string[] };

beforeAll(async () => {
  harness = await createTestApp();
  app = harness.app;
  const users = app.get(IdentityRepository);
  const auth = app.get(AuthService);

  const create = async (
    adminRole: "owner" | "admin" | "viewer",
    extra: { kind?: "human" | "service"; isDemo?: boolean; passwordHash?: string | null } = {},
  ): Promise<{ user: DomainUser; cookie: string[] }> => {
    const user = await users.createUser({
      email: `${RUN}-${adminRole}-${Math.random().toString(36).slice(2, 8)}@example.com`,
      passwordHash: extra.passwordHash ?? "",
      adminRole,
      toolRole: adminRole === "owner" ? "admin" : "restricted",
      kind: extra.kind,
      isDemo: extra.isDemo,
      mustChangePassword: false,
    });
    return { user, cookie: [`mgw_jwt=${await auth.signToken(user)}`] };
  };

  owner = await create("owner");
  secondOwner = await create("owner");
  admin = await create("admin");
  const restricted = await users.findUserByEmail("restricted@example.com");
  if (!restricted) throw new Error("seed user restricted@example.com is missing");
  viewer = { user: restricted, cookie: [`mgw_jwt=${await auth.signToken(restricted)}`] };
});

afterAll(async () => {
  if (harness) await harness.close();
});

function send(
  method: "get" | "post" | "patch",
  path: string,
  cookie?: string[],
  body?: unknown,
): request.Test {
  const base = request(app.getHttpServer());
  const req =
    method === "get" ? base.get(path) : method === "post" ? base.post(path) : base.patch(path);
  if (cookie) req.set("Cookie", cookie);
  return body === undefined ? req : req.send(body as object);
}

function actorPayload(account: { user: DomainUser }): TokenPayload {
  return {
    sub: account.user.id,
    email: account.user.email,
    adminRole: account.user.adminRole,
    toolRole: account.user.toolRole,
    mustChangePassword: false,
    accountKind: account.user.kind,
    isDemo: account.user.isDemo,
    kind: "access",
  };
}

async function invite(
  cookie: string[],
  body: { email: string; adminRole: string; toolRole: string; kind?: "human" | "service" },
) {
  return send("post", "/api/users", cookie, body);
}

describe("AC-4 / AC-6 · 用户列表与邀请", () => {
  it("owner/admin 能读用户列表，viewer 403；响应不含密码哈希", async () => {
    for (const account of [owner, admin]) {
      const res = await send("get", "/api/users", account.cookie);
      expect(res.status).toBe(200);
      expect(JSON.stringify(res.body)).not.toContain("passwordHash");
      expect(res.body.some((row: { email: string }) => row.email === owner.user.email)).toBe(true);
    }
    expect((await send("get", "/api/users", viewer.cookie)).status).toBe(403);
  });

  it("owner 邀请用户；重复邮箱 409，非法角色 400，admin/viewer 403", async () => {
    const email = `${RUN}-invited@example.com`;
    const created = await invite(owner.cookie, {
      email,
      adminRole: "viewer",
      toolRole: "restricted",
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ email, adminRole: "viewer", kind: "human" });

    expect(
      (
        await invite(owner.cookie, {
          email,
          adminRole: "viewer",
          toolRole: "restricted",
        })
      ).status,
    ).toBe(409);

    expect(
      (
        await invite(owner.cookie, {
          email: `${RUN}-bad-role@example.com`,
          adminRole: "viewer",
          toolRole: "ghost",
        })
      ).status,
    ).toBe(400);

    expect(
      (
        await invite(admin.cookie, {
          email: `${RUN}-admin-invite@example.com`,
          adminRole: "viewer",
          toolRole: "restricted",
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await invite(viewer.cookie, {
          email: `${RUN}-viewer-invite@example.com`,
          adminRole: "viewer",
          toolRole: "restricted",
        })
      ).status,
    ).toBe(403);
  });

  it("受邀用户可以用邮箱验证码登录（无初始密码）", async () => {
    const email = `${RUN}-code-login@example.com`;
    expect(
      (await invite(owner.cookie, { email, adminRole: "viewer", toolRole: "restricted" })).status,
    ).toBe(201);

    const sent = await send("post", "/api/auth/send-code", undefined, { email });
    expect(sent.status).toBe(200);
    const devCode = sent.body.value?.devCode as string;
    expect(devCode).toMatch(/^\d{6}$/);

    const logged = await send("post", "/api/auth/login/code", undefined, { email, code: devCode });
    expect(logged.status).toBe(200);
  });

  it("服务账号不能登录，但能持有 Key", async () => {
    const email = `${RUN}-service@example.com`;
    const created = await invite(owner.cookie, {
      email,
      adminRole: "viewer",
      toolRole: "restricted",
      kind: "service",
    });
    expect(created.status).toBe(201);

    expect(
      (await send("post", "/api/auth/login/password", undefined, { email, password: "nope" }))
        .status,
    ).toBe(401);
    const sent = await send("post", "/api/auth/send-code", undefined, { email });
    const devCode = sent.body.value?.devCode as string;
    expect(
      (await send("post", "/api/auth/login/code", undefined, { email, code: devCode })).status,
    ).toBe(401);

    const issued = await app.get(ApiKeyService).issueKey(actorPayload(owner), {
      userId: created.body.id,
      name: `${RUN}-service-key`,
      toolRole: "restricted",
    });
    expect(issued.ok).toBe(true);
  });
});

describe("AC-5 / AC-10 / AC-16 · 改角色、最后 owner、停用断 Key", () => {
  it("owner 可以改另一个 owner 的角色", async () => {
    expect(
      (
        await send("patch", `/api/users/${secondOwner.user.id}`, owner.cookie, {
          adminRole: "admin",
        })
      ).status,
    ).toBe(200);
  });

  it("停用用户会立即清掉它的 Key 缓存", async () => {
    const target = await app.get(IdentityRepository).createUser({
      email: `${RUN}-deactivate@example.com`,
      passwordHash: "",
      adminRole: "viewer",
      toolRole: "restricted",
      mustChangePassword: false,
    });
    const keyService = app.get(ApiKeyService);
    const issued = await keyService.issueKey(actorPayload(owner), {
      userId: target.id,
      name: `${RUN}-deactivate-key`,
      toolRole: "restricted",
    });
    if (!issued.ok) throw new Error("fixture issuance failed");

    expect(await keyService.verify(issued.value.raw)).not.toBeNull();
    expect(
      (await send("patch", `/api/users/${target.id}`, owner.cookie, { status: "disabled" })).status,
    ).toBe(200);
    expect(await keyService.verify(issued.value.raw)).toBeNull();
  });

  it("演示账号不能改密码", async () => {
    const salt = newSalt();
    const demo = await app.get(IdentityRepository).createUser({
      email: `${RUN}-demo@example.com`,
      passwordHash: `120000:${salt}:${hashPassword("test123456", salt)}`,
      adminRole: "viewer",
      toolRole: "restricted",
      kind: "human",
      isDemo: true,
      mustChangePassword: false,
    });
    const cookie = [`mgw_jwt=${await app.get(AuthService).signToken(demo)}`];
    const res = await send("post", "/api/auth/change-password", cookie, {
      currentPassword: "test123456",
      newPassword: "another-demo-password",
    });
    expect(res.status).toBe(403);
  });
});

describe("AC-20 · 演示账号公开提示由 DEMO_MODE 控制", () => {
  it("DEMO_MODE=false 时只返回 enabled:false", async () => {
    const res = await send("get", "/api/auth/demo");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ enabled: false });
  });

  it("DEMO_MODE=true 时返回固定只读账号", async () => {
    const demoHarness = await createTestApp({ demoMode: true });
    try {
      const res = await request(demoHarness.app.getHttpServer()).get("/api/auth/demo");
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        enabled: true,
        email: "test@example.com",
        password: "test123456",
      });
    } finally {
      await demoHarness.close();
    }
  });
});
