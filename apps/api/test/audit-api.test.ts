import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AuthService } from "../src/auth/auth.service.ts";
import type { AuditEntry } from "../src/domain.ts";
import { AuditRepository } from "../src/repositories/audit-repository.ts";
import { IdentityRepository } from "../src/repositories/identity-repository.ts";
import { createTestApp, type TestApp } from "./test-app.ts";

// The ledger filters are SQL, so this suite runs against the real throwaway
// Postgres. Rows are tagged with a run-unique user so other test files (which
// share the database) cannot move the totals.
let harness: TestApp;
let app: INestApplication;
let cookie: string[];

const RUN = `audit-route-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
const USER = `${RUN}@example.com`;
const BASE = Date.now() - 60_000;

function row(index: number, patch: Partial<AuditEntry> = {}): AuditEntry {
  return {
    ts: BASE + index * 1_000,
    requestId: `${RUN}-req-${index}`,
    event: "tool_call",
    channel: "mcp",
    keyId: null,
    userId: null,
    userName: USER,
    role: "restricted",
    sessionId: null,
    tool: `${RUN}__tool_${index}`,
    upstream: RUN,
    argsDigest: `${RUN}-digest-${index}`,
    argsFull: '{"phone":"138****0000"}',
    resultOk: true,
    errorCode: null,
    durationMs: 10 + index,
    sensitive: false,
    redacted: false,
    callerIp: "10.0.0.1",
    ...patch,
  };
}

beforeAll(async () => {
  harness = await createTestApp();
  app = harness.app;

  const auth = app.get(AuthService);
  const users = app.get(IdentityRepository);
  const restricted = await users.findUserByEmail("restricted@example.com");
  if (!restricted) throw new Error("seed user restricted@example.com is missing");
  const token = await auth.signToken({ ...restricted, mustChangePassword: false });
  cookie = [`mgw_jwt=${token}`];

  const repo = app.get(AuditRepository);
  await repo.insertMany([
    row(0, { resultOk: true }),
    row(1, { resultOk: false, errorCode: "FORBIDDEN", sensitive: true }),
    row(2, { resultOk: false, errorCode: "UPSTREAM_TIMEOUT" }),
    row(3, { resultOk: false, errorCode: "RATE_LIMITED" }),
    row(4, { event: "rbac_would_forbid", resultOk: true }),
    row(5, { resultOk: true }),
    row(6, { event: "auth_fail", resultOk: false, errorCode: "UNAUTHORIZED" }),
  ]);
});

afterAll(async () => {
  if (harness) await harness.close();
});

async function ledger(query: string) {
  return request(app.getHttpServer())
    .get(`/api/audit?user=${encodeURIComponent(USER)}&event=tool_call,rbac_would_forbid&${query}`)
    .set("Cookie", cookie);
}

describe("GET /api/audit · 筛选、分页与聚合", () => {
  it("返回 { items, total, page, limit } 与全筛选集的 failed/sensitive 汇总", async () => {
    const res = await ledger("limit=50");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      total: 6,
      page: 1,
      limit: 50,
      failed: 3,
      sensitive: 1,
    });
    expect(res.body.items).toHaveLength(6);
    // auth_fail belongs to the audit table but not to the frozen ledger events.
    expect(res.body.items.some((item: AuditEntry) => item.event === "auth_fail")).toBe(false);
  });

  it("按工具名模糊筛选", async () => {
    const res = await ledger(`tool=${encodeURIComponent(`${RUN}__tool_1`)}`);
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
    expect(res.body.items[0].requestId).toBe(`${RUN}-req-1`);
  });

  it("按使用者模糊筛选", async () => {
    const res = await request(app.getHttpServer())
      .get(
        `/api/audit?user=${encodeURIComponent(RUN.slice(0, 20))}&event=tool_call,rbac_would_forbid`,
      )
      .set("Cookie", cookie);
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(6);
  });

  it("按事件白名单筛选（单值与逗号列表）", async () => {
    const single = await request(app.getHttpServer())
      .get(`/api/audit?user=${encodeURIComponent(USER)}&event=rbac_would_forbid`)
      .set("Cookie", cookie);
    expect(single.body.total).toBe(1);

    const both = await request(app.getHttpServer())
      .get(`/api/audit?user=${encodeURIComponent(USER)}&event=tool_call,rbac_would_forbid`)
      .set("Cookie", cookie);
    expect(both.body.total).toBe(6);
  });

  it("按结果分类筛选：五种状态各自命中", async () => {
    for (const [result, count] of [
      ["success", 2],
      ["forbidden", 1],
      ["timeout", 1],
      ["busy", 1],
      ["observe", 1],
    ] as const) {
      const res = await ledger(`result=${result}`);
      expect(res.status).toBe(200);
      expect(res.body.total, result).toBe(count);
    }
  });

  it("关键词命中工具名 / 请求 ID / 参数摘要", async () => {
    expect((await ledger(`q=${encodeURIComponent(`${RUN}__tool_3`)}`)).body.total).toBe(1);
    expect((await ledger(`q=${encodeURIComponent(`${RUN}-req-5`)}`)).body.total).toBe(1);
    expect((await ledger(`q=${encodeURIComponent(`${RUN}-digest-2`)}`)).body.total).toBe(1);
  });

  it("时间范围 from/to 是闭区间", async () => {
    const res = await ledger(`from=${BASE + 1_000}&to=${BASE + 1_000}`);
    expect(res.body.total).toBe(1);
    expect(res.body.items[0].requestId).toBe(`${RUN}-req-1`);
  });

  it("分页按时间倒序切页", async () => {
    const res = await ledger("page=2&limit=2");
    expect(res.body.total).toBe(6);
    expect(res.body.page).toBe(2);
    expect(res.body.limit).toBe(2);
    // Newest first: page 1 is req-5, req-4; page 2 is req-3, req-2.
    expect(res.body.items.map((item: AuditEntry) => item.requestId)).toEqual([
      `${RUN}-req-3`,
      `${RUN}-req-2`,
    ]);
  });

  it("非法查询参数由 Zod 拦成 400", async () => {
    for (const query of ["limit=abc", "event=bogus", "result=nope", "page=-1"]) {
      const res = await ledger(query);
      expect(res.status, query).toBe(400);
      expect(res.body.fields).toBeTruthy();
    }
  });

  it("未登录返回 401", async () => {
    expect((await request(app.getHttpServer()).get("/api/audit")).status).toBe(401);
  });
});

describe("GET /api/audit/export · CSV 沿用同一筛选", () => {
  it("导出与列表使用相同筛选，且包含当前筛选的全部行", async () => {
    const filters = `tool=${encodeURIComponent(`${RUN}__tool`)}`;
    const list = await ledger(`${filters}&limit=2`);
    const exported = await request(app.getHttpServer())
      .get(
        `/api/audit/export?user=${encodeURIComponent(USER)}&event=tool_call,rbac_would_forbid&${filters}`,
      )
      .set("Cookie", cookie);

    expect(exported.status).toBe(200);
    expect(String(exported.headers["content-type"])).toContain("text/csv");
    expect(String(exported.headers["content-disposition"])).toContain("attachment");
    const bom = String.fromCharCode(0xfeff);
    expect(exported.text.startsWith(bom)).toBe(true);

    const lines = exported.text.slice(bom.length).trim().split("\n");
    expect(lines).toHaveLength(list.body.total + 1); // header + every matching row
    expect(lines[0]).toContain("request_id");
    for (const item of list.body.items) {
      expect(exported.text).toContain(item.requestId);
    }
    // A filter that selects one row must not leak the others into the file.
    const single = await request(app.getHttpServer())
      .get(`/api/audit/export?user=${encodeURIComponent(USER)}&result=forbidden`)
      .set("Cookie", cookie);
    expect(single.text).toContain(`${RUN}-req-1`);
    expect(single.text).not.toContain(`${RUN}-req-0`);
  });

  it("OpenAPI 文档包含筛选与导出路径", async () => {
    const res = await request(app.getHttpServer()).get("/openapi.json");
    expect(res.status).toBe(200);
    expect(res.body.paths).toHaveProperty("/api/audit");
    expect(res.body.paths).toHaveProperty("/api/audit/export");
    expect(
      res.body.paths["/api/audit"].get.parameters.map((p: { name: string }) => p.name),
    ).toEqual(
      expect.arrayContaining([
        "from",
        "to",
        "user",
        "tool",
        "event",
        "result",
        "q",
        "page",
        "limit",
      ]),
    );
  });
});
