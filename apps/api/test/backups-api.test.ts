import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AuthService } from "../src/auth/auth.service.ts";
import type { DomainUser } from "../src/domain.ts";
import { IdentityRepository } from "../src/repositories/identity-repository.ts";
import { createTestApp, type TestApp } from "./test-app.ts";

// A manual backup is a real pg_dump, so the file assertions are real too. The
// directory override keeps the dump out of the checkout (and out of .gitignore
// changes). This machine has PostgreSQL's client tools because the test
// Postgres cluster is started with initdb/pg_ctl; the deployment image needs
// postgresql-client (B5c note).
let harness: TestApp;
let app: INestApplication;
let cookie: string[];
let creator: DomainUser;
const backupDir = mkdtempSync(join(tmpdir(), "mgw-backup-api-"));

beforeAll(async () => {
  harness = await createTestApp({ backupDir });
  app = harness.app;

  const auth = app.get(AuthService);
  const users = app.get(IdentityRepository);
  // POST /api/backups is owner-only now; a dedicated owner keeps this file
  // independent of the bootstrap account's password-change state.
  creator = await users.createUser({
    email: `backups-api-owner-${Date.now()}@example.com`,
    passwordHash: "",
    adminRole: "owner",
    toolRole: "admin",
    mustChangePassword: false,
  });
  const token = await auth.signToken(creator);
  cookie = [`mgw_jwt=${token}`];
});

afterAll(async () => {
  if (harness) await harness.close();
  rmSync(backupDir, { recursive: true, force: true });
});

function get(path: string) {
  return request(app.getHttpServer()).get(path).set("Cookie", cookie);
}

describe("GET /api/backups · 历史与摘要", () => {
  it("未登录返回 401", async () => {
    expect((await request(app.getHttpServer()).get("/api/backups")).status).toBe(401);
  });

  it("返回 { items, total, page, limit, summary } 信封", async () => {
    const res = await get("/api/backups?page=1&limit=20");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 1, limit: 20 });
    expect(Array.isArray(res.body.items)).toBe(true);
    expect(res.body.total).toBeTypeOf("number");
    expect(res.body.summary).toHaveProperty("lastSuccess");
    expect(res.body.summary).toHaveProperty("lastFailure");
  });

  it("非法分页参数由 Zod 拦成 400", async () => {
    for (const query of ["limit=abc", "page=-1"]) {
      const res = await get(`/api/backups?${query}`);
      expect(res.status, query).toBe(400);
      expect(res.body.fields).toBeTruthy();
    }
  });
});

describe("POST /api/backups · 真实手动备份", () => {
  it("未登录返回 401", async () => {
    expect((await request(app.getHttpServer()).post("/api/backups")).status).toBe(401);
  });

  it("写出一份 pg_dump 文件并记录成功行；列表与摘要立即可见", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/backups")
      .set("Cookie", cookie)
      .send({});
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      createdBy: creator.email,
      status: "ok",
    });
    expect(created.body.id).toBeTypeOf("number");
    expect(created.body.filename).toMatch(/^mgw-.*\.dump$/);
    expect(created.body.sizeBytes).toBeGreaterThan(0);

    const file = join(backupDir, created.body.filename);
    expect(existsSync(file)).toBe(true);
    expect(statSync(file).size).toBe(created.body.sizeBytes);
    // A custom-format archive starts with the PGDMP magic — proof this is a
    // real pg_dump file, not a placeholder written to satisfy the row.
    expect(readFileSync(file).subarray(0, 5).toString("latin1")).toBe("PGDMP");

    const list = await get("/api/backups?page=1&limit=20");
    expect(list.body.total).toBeGreaterThanOrEqual(1);
    expect(list.body.items[0]).toMatchObject({
      id: created.body.id,
      filename: created.body.filename,
      status: "ok",
    });
    expect(list.body.summary.lastSuccess).toMatchObject({ id: created.body.id });
  });
});

describe("Backups · OpenAPI 契约", () => {
  it("文档包含 GET 与 POST /api/backups", async () => {
    const res = await request(app.getHttpServer()).get("/openapi.json");
    expect(res.status).toBe(200);
    expect(res.body.paths).toHaveProperty("/api/backups");
    expect(res.body.paths["/api/backups"]).toHaveProperty("get");
    expect(res.body.paths["/api/backups"]).toHaveProperty("post");
    const parameters = res.body.paths["/api/backups"].get.parameters.map(
      (parameter: { name: string }) => parameter.name,
    );
    expect(parameters).toEqual(expect.arrayContaining(["page", "limit"]));
  });
});
