import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AuthService } from "../src/auth/auth.service.ts";
import type { DomainUser } from "../src/domain.ts";
import { IdentityRepository } from "../src/repositories/identity-repository.ts";
import { createTestApp, type TestApp } from "./test-app.ts";

// The page issues, rotates and revokes keys; these are the contract details it
// depends on: the plaintext appears only in the mutation response, the list
// never contains a hash, grace keeps the old key alive, and the revoke reason
// reaches the change ledger. Viewer cases assert the new 403 boundary.
let harness: TestApp;
let app: INestApplication;
let owner: DomainUser;
let admin: DomainUser;
let viewer: DomainUser;
let ownerCookie: string[];
let adminCookie: string[];
let viewerCookie: string[];
const RUN = `keys-api-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

interface KeyDto {
  id: number;
  userId: number;
  userEmail: string;
  canManage: boolean;
  keyPrefix: string;
  name: string;
  toolRole: string;
  revoked: boolean;
  expiresAt: number | null;
}

beforeAll(async () => {
  harness = await createTestApp();
  app = harness.app;
  const users = app.get(IdentityRepository);
  const auth = app.get(AuthService);

  const create = async (adminRole: string, toolRole: string): Promise<DomainUser> =>
    users.createUser({
      email: `${RUN}-${adminRole}@example.com`,
      passwordHash: "",
      adminRole,
      toolRole,
      mustChangePassword: false,
    });

  owner = await create("owner", "admin");
  admin = await create("admin", "intern");
  const restricted = await users.findUserByEmail("restricted@example.com");
  if (!restricted) throw new Error("seed user restricted@example.com is missing");
  viewer = restricted;

  const cookie = async (user: DomainUser) => [`mgw_jwt=${await auth.signToken(user)}`];
  ownerCookie = await cookie(owner);
  adminCookie = await cookie(admin);
  viewerCookie = await cookie(viewer);
});

afterAll(async () => {
  if (harness) await harness.close();
});

async function listKeys(cookie: string[]): Promise<KeyDto[]> {
  const res = await request(app.getHttpServer()).get("/api/keys").set("Cookie", cookie);
  expect(res.status).toBe(200);
  return res.body as KeyDto[];
}

async function findKey(cookie: string[], name: string): Promise<KeyDto> {
  const key = (await listKeys(cookie)).find((item) => item.name === name);
  if (!key) throw new Error(`key ${name} not found`);
  return key;
}

describe("POST /api/keys · 角色、授予与明文一次性", () => {
  it("owner 签发只返回一次明文；列表有 userEmail/canManage 且没有哈希", async () => {
    const issued = await request(app.getHttpServer())
      .post("/api/keys")
      .set("Cookie", ownerCookie)
      .send({ name: `${RUN}-issue`, toolRole: "restricted", expiresInDays: 30 });
    expect(issued.status).toBe(201);
    expect(issued.body.raw).toMatch(/^mgw_live_/);

    const keys = await listKeys(ownerCookie);
    const created = await findKey(ownerCookie, `${RUN}-issue`);
    expect(created).toMatchObject({ userEmail: owner.email, canManage: true });
    expect(Object.keys(created)).not.toContain("keyHash");
    expect(JSON.stringify(keys)).not.toContain(issued.body.raw);
  });

  it("viewer 签发 403；admin 不能授予 admin toolRole，owner 可以", async () => {
    const denied = await request(app.getHttpServer())
      .post("/api/keys")
      .set("Cookie", viewerCookie)
      .send({ name: `${RUN}-viewer`, toolRole: "restricted" });
    expect(denied.status).toBe(403);

    const escalation = await request(app.getHttpServer())
      .post("/api/keys")
      .set("Cookie", adminCookie)
      .send({ name: `${RUN}-escalate`, toolRole: "admin" });
    expect(escalation.status).toBe(403);

    const adminGrant = await request(app.getHttpServer())
      .post("/api/keys")
      .set("Cookie", adminCookie)
      .send({ name: `${RUN}-support`, toolRole: "support" });
    expect(adminGrant.status).toBe(201);

    const ownerGrant = await request(app.getHttpServer())
      .post("/api/keys")
      .set("Cookie", ownerCookie)
      .send({ name: `${RUN}-admin-role`, toolRole: "admin" });
    expect(ownerGrant.status).toBe(201);
  });

  it("owner 可以给他人签发；目标不存在 404，toolRole 不存在 400", async () => {
    const forViewer = await request(app.getHttpServer())
      .post("/api/keys")
      .set("Cookie", ownerCookie)
      .send({ userId: viewer.id, name: `${RUN}-for-viewer`, toolRole: "restricted" });
    expect(forViewer.status).toBe(201);
    expect(forViewer.body.key.userId).toBe(viewer.id);

    const missingUser = await request(app.getHttpServer())
      .post("/api/keys")
      .set("Cookie", ownerCookie)
      .send({ userId: 999999, name: `${RUN}-missing`, toolRole: "restricted" });
    expect(missingUser.status).toBe(404);

    const missingRole = await request(app.getHttpServer())
      .post("/api/keys")
      .set("Cookie", ownerCookie)
      .send({ name: `${RUN}-missing-role`, toolRole: "ghost" });
    expect(missingRole.status).toBe(400);
  });
});

describe("GET /api/keys · 可见性", () => {
  it("owner/admin 看到全部；viewer 只看到自己的", async () => {
    const all = await listKeys(ownerCookie);
    expect(all.some((key) => key.userId === viewer.id)).toBe(true);

    const viewerKeys = await listKeys(viewerCookie);
    expect(viewerKeys.length).toBeGreaterThan(0);
    expect(viewerKeys.every((key) => key.userId === viewer.id)).toBe(true);
    expect(viewerKeys.every((key) => key.canManage)).toBe(true);
  });
});

describe("POST /api/keys/:id/revoke · 归属与变更记录", () => {
  it("owner 可以吊销任何 Key，原因进入变更记录", async () => {
    const issued = await request(app.getHttpServer())
      .post("/api/keys")
      .set("Cookie", ownerCookie)
      .send({ name: `${RUN}-revoke`, toolRole: "restricted" });
    expect(issued.status).toBe(201);
    const created = await findKey(ownerCookie, `${RUN}-revoke`);

    const revoked = await request(app.getHttpServer())
      .post(`/api/keys/${created.id}/revoke`)
      .set("Cookie", ownerCookie)
      .send({ reason: "leave" });
    expect(revoked.status).toBe(200);
    expect(revoked.body).toEqual({ ok: true });

    const after = (await listKeys(ownerCookie)).find((key) => key.id === created.id);
    expect(after?.revoked).toBe(true);

    const changes = await request(app.getHttpServer())
      .get("/api/changes?targetType=api_key&limit=100")
      .set("Cookie", ownerCookie);
    expect(changes.status).toBe(200);
    const record = (changes.body as { items: Array<Record<string, unknown>> }).items.find(
      (row) => String(row.targetId) === String(created.id) && row.action === "revoke",
    );
    expect(record).toBeTruthy();
    expect(record?.after).toMatchObject({ revoked: true, reason: "leave" });
  });

  it("admin 不能吊销 owner 的 Key；admin 可以吊销 viewer 的 Key", async () => {
    const ownerKey = await request(app.getHttpServer())
      .post("/api/keys")
      .set("Cookie", ownerCookie)
      .send({ name: `${RUN}-owner-key`, toolRole: "restricted" });
    expect(ownerKey.status).toBe(201);
    const ownerKeyRow = await findKey(ownerCookie, `${RUN}-owner-key`);
    expect(
      (
        await request(app.getHttpServer())
          .post(`/api/keys/${ownerKeyRow.id}/revoke`)
          .set("Cookie", adminCookie)
          .send({ reason: "manual" })
      ).status,
    ).toBe(403);

    const viewerKey = await request(app.getHttpServer())
      .post("/api/keys")
      .set("Cookie", ownerCookie)
      .send({ userId: viewer.id, name: `${RUN}-viewer-key`, toolRole: "restricted" });
    expect(viewerKey.status).toBe(201);
    const viewerKeyRow = await findKey(adminCookie, `${RUN}-viewer-key`);
    expect(
      (
        await request(app.getHttpServer())
          .post(`/api/keys/${viewerKeyRow.id}/revoke`)
          .set("Cookie", adminCookie)
          .send({ reason: "manual" })
      ).status,
    ).toBe(200);
  });

  it("viewer 可以撤销自己的 Key，但不能撤销他人的", async () => {
    const own = await request(app.getHttpServer())
      .post("/api/keys")
      .set("Cookie", ownerCookie)
      .send({ userId: viewer.id, name: `${RUN}-own-revoke`, toolRole: "restricted" });
    expect(own.status).toBe(201);
    const ownKey = await findKey(viewerCookie, `${RUN}-own-revoke`);
    expect(
      (
        await request(app.getHttpServer())
          .post(`/api/keys/${ownKey.id}/revoke`)
          .set("Cookie", viewerCookie)
          .send({ reason: "manual" })
      ).status,
    ).toBe(200);

    const adminKey = await findKey(adminCookie, `${RUN}-support`);
    expect(
      (
        await request(app.getHttpServer())
          .post(`/api/keys/${adminKey.id}/revoke`)
          .set("Cookie", viewerCookie)
          .send({ reason: "manual" })
      ).status,
    ).toBe(403);
  });

  it("非法吊销原因由 Zod 拦成 400；不存在的 Key 404", async () => {
    const issued = await request(app.getHttpServer())
      .post("/api/keys")
      .set("Cookie", ownerCookie)
      .send({ name: `${RUN}-bad-reason`, toolRole: "restricted" });
    expect(issued.status).toBe(201);
    const created = await findKey(ownerCookie, `${RUN}-bad-reason`);

    const res = await request(app.getHttpServer())
      .post(`/api/keys/${created.id}/revoke`)
      .set("Cookie", ownerCookie)
      .send({ reason: "because" });
    expect(res.status).toBe(400);
    expect(res.body.fields).toBeTruthy();

    expect(
      (
        await request(app.getHttpServer())
          .post("/api/keys/999999/revoke")
          .set("Cookie", ownerCookie)
          .send({ reason: "manual" })
      ).status,
    ).toBe(404);
  });
});

describe("POST /api/keys/:id/rotate · 归属与宽限期", () => {
  it("轮换设置宽限期：旧 Key 未吊销且到期在未来，新 Key 立即可用", async () => {
    const issued = await request(app.getHttpServer())
      .post("/api/keys")
      .set("Cookie", ownerCookie)
      .send({ name: `${RUN}-rotate`, toolRole: "restricted" });
    expect(issued.status).toBe(201);
    const created = await findKey(ownerCookie, `${RUN}-rotate`);

    const before = Date.now();
    const rotated = await request(app.getHttpServer())
      .post(`/api/keys/${created.id}/rotate`)
      .set("Cookie", ownerCookie)
      .send({ graceMs: 3_600_000 });
    expect(rotated.status).toBe(200);
    expect(rotated.body.raw).toMatch(/^mgw_live_/);

    const old = (await listKeys(ownerCookie)).find((key) => key.id === created.id);
    expect(old?.revoked).toBe(false);
    expect(old?.expiresAt).toBeGreaterThan(before);
  });

  it("viewer 轮换 403；admin 不能轮换 owner 的 Key；admin 可以轮换 viewer 的 Key", async () => {
    const viewerOwn = await request(app.getHttpServer())
      .post("/api/keys")
      .set("Cookie", ownerCookie)
      .send({ userId: viewer.id, name: `${RUN}-viewer-own`, toolRole: "restricted" });
    expect(viewerOwn.status).toBe(201);
    const viewerOwnKey = await findKey(viewerCookie, `${RUN}-viewer-own`);
    expect(
      (
        await request(app.getHttpServer())
          .post(`/api/keys/${viewerOwnKey.id}/rotate`)
          .set("Cookie", viewerCookie)
          .send({ graceMs: 0 })
      ).status,
    ).toBe(403);

    const ownerKey = await findKey(ownerCookie, `${RUN}-owner-key`);
    expect(
      (
        await request(app.getHttpServer())
          .post(`/api/keys/${ownerKey.id}/rotate`)
          .set("Cookie", adminCookie)
          .send({ graceMs: 0 })
      ).status,
    ).toBe(403);

    expect(
      (
        await request(app.getHttpServer())
          .post(`/api/keys/${viewerOwnKey.id}/rotate`)
          .set("Cookie", adminCookie)
          .send({ graceMs: 0 })
      ).status,
    ).toBe(200);

    expect(
      (
        await request(app.getHttpServer())
          .post("/api/keys/999999/rotate")
          .set("Cookie", ownerCookie)
          .send({ graceMs: 0 })
      ).status,
    ).toBe(404);
  });
});
