import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cookieHeader, createTestApp, type TestApp } from "./test-app.ts";

// The page issues, rotates and revokes keys; these are the contract details it
// depends on: the plaintext appears only in the mutation response, the list
// never contains a hash, grace keeps the old key alive, and the revoke reason
// reaches the change ledger.
let harness: TestApp;
let app: INestApplication;
let cookie: string[];
const RUN = `keys-api-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

interface KeyDto {
  id: number;
  keyPrefix: string;
  name: string;
  toolRole: string;
  revoked: boolean;
  expiresAt: number | null;
}

beforeAll(async () => {
  harness = await createTestApp();
  app = harness.app;
  const login = await request(app.getHttpServer())
    .post("/api/auth/login/password")
    .send({ email: "restricted@example.com", password: "restricted-demo-password" });
  expect(login.status).toBe(200);
  cookie = cookieHeader(login);
});

afterAll(async () => {
  if (harness) await harness.close();
});

async function listKeys(): Promise<KeyDto[]> {
  const res = await request(app.getHttpServer()).get("/api/keys").set("Cookie", cookie);
  expect(res.status).toBe(200);
  return res.body as KeyDto[];
}

async function findKey(name: string): Promise<KeyDto> {
  const key = (await listKeys()).find((item) => item.name === name);
  if (!key) throw new Error(`key ${name} not found`);
  return key;
}

describe("POST /api/keys · 签发 / 轮换 / 吊销", () => {
  it("签发只返回一次明文；列表里没有哈希字段", async () => {
    const issued = await request(app.getHttpServer())
      .post("/api/keys")
      .set("Cookie", cookie)
      .send({ name: `${RUN}-issue`, toolRole: "restricted", expiresInDays: 30 });
    expect(issued.status).toBe(201);
    expect(issued.body.raw).toMatch(/^mgw_live_/);

    const keys = await listKeys();
    const created = await findKey(`${RUN}-issue`);
    expect(Object.keys(created)).not.toContain("keyHash");
    expect(JSON.stringify(keys)).not.toContain(issued.body.raw);
  });

  it("吊销原因进入变更记录", async () => {
    const issued = await request(app.getHttpServer())
      .post("/api/keys")
      .set("Cookie", cookie)
      .send({ name: `${RUN}-revoke`, toolRole: "restricted" });
    expect(issued.status).toBe(201);

    const created = await findKey(`${RUN}-revoke`);

    const revoked = await request(app.getHttpServer())
      .post(`/api/keys/${created.id}/revoke`)
      .set("Cookie", cookie)
      .send({ reason: "leave" });
    expect(revoked.status).toBe(200);
    expect(revoked.body).toEqual({ ok: true });

    const after = (await listKeys()).find((key) => key.id === created.id);
    expect(after?.revoked).toBe(true);

    const changes = await request(app.getHttpServer())
      .get("/api/changes?targetType=api_key&limit=100")
      .set("Cookie", cookie);
    expect(changes.status).toBe(200);
    const record = (changes.body as { items: Array<Record<string, unknown>> }).items.find(
      (row) => String(row.targetId) === String(created.id) && row.action === "revoke",
    );
    expect(record).toBeTruthy();
    expect(record?.after).toMatchObject({ revoked: true, reason: "leave" });
  });

  it("轮换设置宽限期：旧 Key 未吊销且到期在未来，新 Key 立即可用", async () => {
    const issued = await request(app.getHttpServer())
      .post("/api/keys")
      .set("Cookie", cookie)
      .send({ name: `${RUN}-rotate`, toolRole: "restricted" });
    expect(issued.status).toBe(201);
    const created = await findKey(`${RUN}-rotate`);

    const before = Date.now();
    const rotated = await request(app.getHttpServer())
      .post(`/api/keys/${created.id}/rotate`)
      .set("Cookie", cookie)
      .send({ graceMs: 3_600_000 });
    expect(rotated.status).toBe(200);
    expect(rotated.body.raw).toMatch(/^mgw_live_/);

    const old = (await listKeys()).find((key) => key.id === created.id);
    expect(old?.revoked).toBe(false);
    expect(old?.expiresAt).toBeGreaterThan(before);
  });

  it("非法吊销原因由 Zod 拦成 400", async () => {
    const issued = await request(app.getHttpServer())
      .post("/api/keys")
      .set("Cookie", cookie)
      .send({ name: `${RUN}-bad-reason`, toolRole: "restricted" });
    expect(issued.status).toBe(201);
    const created = await findKey(`${RUN}-bad-reason`);

    const res = await request(app.getHttpServer())
      .post(`/api/keys/${created.id}/revoke`)
      .set("Cookie", cookie)
      .send({ reason: "because" });
    expect(res.status).toBe(400);
    expect(res.body.fields).toBeTruthy();
  });
});
