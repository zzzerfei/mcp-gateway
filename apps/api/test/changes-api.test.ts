import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AuthService } from "../src/auth/auth.service.ts";
import type { ChangeRecord } from "../src/domain.ts";
import { ChangeLogService } from "../src/governance/change-log.service.ts";
import { IdentityRepository } from "../src/repositories/identity-repository.ts";
import { createTestApp, type TestApp } from "./test-app.ts";

// GET /api/changes is SQL, so this suite runs against the real throwaway
// Postgres. Every row is tagged with a run-unique actor and targetId so parallel
// test files (which share the database) cannot move the totals.
let harness: TestApp;
let app: INestApplication;
let cookie: string[];

const RUN = `changes-route-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
const ACTOR = `${RUN}-admin`;
const OPS = `${RUN}-ops`;
const BASE = Date.now() - 60_000;

function change(index: number, patch: Partial<ChangeRecord> = {}): ChangeRecord {
  return {
    ts: BASE + index * 1_000,
    actor: ACTOR,
    actorIp: "10.0.0.1",
    targetType: "role_rules",
    targetId: `${RUN}-role-${index}`,
    action: "update",
    before: [{ effect: "allow", pattern: "crm__customer.*", sort: 10 }],
    after: [{ effect: "allow", pattern: "crm__*", sort: 10 }],
    diffSummary: `update role ${index}: +1 -0`,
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

  const changes = app.get(ChangeLogService);
  // Three role-rule updates, one key revoke, one upstream disable.
  for (let index = 0; index < 3; index++) await changes.record(change(index));
  await changes.record(
    change(3, {
      actor: OPS,
      targetType: "api_key",
      targetId: `${RUN}-key-1`,
      action: "revoke",
      before: null,
      after: { revoked: true, reason: "leave" },
      diffSummary: "revoke key",
    }),
  );
  await changes.record(
    change(4, {
      actor: OPS,
      targetType: "upstream",
      targetId: `${RUN}-upstream`,
      action: "disable",
      before: { enabled: true },
      after: { enabled: false },
      diffSummary: "disable upstream",
    }),
  );
});

afterAll(async () => {
  if (harness) await harness.close();
});

async function changesQuery(query: string) {
  return request(app.getHttpServer()).get(`/api/changes?${query}`).set("Cookie", cookie);
}

describe("GET /api/changes · 筛选、分页与总数", () => {
  it("返回 { items, total, page, limit } 信封，而不是裸数组", async () => {
    const res = await changesQuery(`actor=${encodeURIComponent(ACTOR)}&limit=50`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ total: 3, page: 1, limit: 50 });
    expect(res.body.items).toHaveLength(3);
    expect(res.body.items[0]).toMatchObject({
      actor: ACTOR,
      targetType: "role_rules",
      action: "update",
    });
    // Snapshots survive the JSON round-trip in both directions.
    expect(Array.isArray(res.body.items[0].before)).toBe(true);
    expect(res.body.items[0].after[0].pattern).toBe("crm__*");
  });

  it("按操作人模糊匹配（不区分大小写，转义 % 与 _）", async () => {
    const upper = await changesQuery(`actor=${encodeURIComponent(RUN.toUpperCase())}`);
    expect(upper.body.total).toBe(5);

    const literal = await changesQuery(`actor=${encodeURIComponent("%")}`);
    expect(literal.body.total).toBe(0);
  });

  it("按对象类型与动作筛选；两者叠加取交集", async () => {
    const roleRules = await changesQuery(
      `actor=${encodeURIComponent(ACTOR)}&targetType=role_rules`,
    );
    expect(roleRules.body.total).toBe(3);

    const revokes = await changesQuery(
      `actor=${encodeURIComponent(OPS)}&action=revoke&targetType=api_key`,
    );
    expect(revokes.body.total).toBe(1);
    expect(revokes.body.items[0].targetId).toBe(`${RUN}-key-1`);

    const mismatched = await changesQuery(`actor=${encodeURIComponent(OPS)}&action=create`);
    expect(mismatched.body.total).toBe(0);
  });

  it("时间范围 from/to 是闭区间", async () => {
    const res = await changesQuery(
      `actor=${encodeURIComponent(ACTOR)}&from=${BASE + 1_000}&to=${BASE + 1_000}`,
    );
    expect(res.body.total).toBe(1);
    expect(res.body.items[0].ts).toBe(BASE + 1_000);
  });

  it("分页按变更 id 倒序切页，total 是筛选集总数", async () => {
    const res = await changesQuery(`actor=${encodeURIComponent(ACTOR)}&page=2&limit=2`);
    expect(res.body).toMatchObject({ total: 3, page: 2, limit: 2 });
    expect(res.body.items).toHaveLength(1);
    // Newest first: page 1 is rows 2 and 1; page 2 is row 0.
    expect(res.body.items[0].targetId).toBe(`${RUN}-role-0`);
  });

  it("pageSize 作为 limit 别名生效", async () => {
    const res = await changesQuery(`actor=${encodeURIComponent(ACTOR)}&pageSize=1`);
    expect(res.body.limit).toBe(1);
    expect(res.body.items).toHaveLength(1);
  });

  it("非法查询参数由 Zod 拦成 400", async () => {
    for (const query of ["limit=abc", "page=-1", "from=1.5", "pageSize=x"]) {
      const res = await changesQuery(query);
      expect(res.status, query).toBe(400);
      expect(res.body.fields).toBeTruthy();
    }
  });

  it("未登录返回 401", async () => {
    expect((await request(app.getHttpServer()).get("/api/changes")).status).toBe(401);
  });

  it("OpenAPI 文档列出全部筛选与分页参数", async () => {
    const res = await request(app.getHttpServer()).get("/openapi.json");
    expect(res.status).toBe(200);
    const parameters = res.body.paths["/api/changes"].get.parameters.map(
      (parameter: { name: string }) => parameter.name,
    );
    expect(parameters).toEqual(
      expect.arrayContaining([
        "actor",
        "targetType",
        "action",
        "from",
        "to",
        "page",
        "limit",
        "pageSize",
      ]),
    );
  });
});
