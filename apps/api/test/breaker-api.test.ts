import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AuthService } from "../src/auth/auth.service.ts";
import { BreakerService } from "../src/governance/breaker.service.ts";
import { BREAKER_COOLDOWN_MS, BREAKER_FAILURE_THRESHOLD } from "../src/governance/state.ts";
import { IdentityRepository } from "../src/repositories/identity-repository.ts";
import { RegistryRepository } from "../src/repositories/registry-repository.ts";
import { createTestApp, type TestApp } from "./test-app.ts";

// The read model is SQL plus runtime state, so this suite runs against the real
// throwaway Postgres. The upstream name is run-unique so parallel test files
// sharing the database cannot move the counters or event totals.
let harness: TestApp;
let app: INestApplication;
let cookie: string[];
let upstream: string;

const RUN = `brk-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

beforeAll(async () => {
  harness = await createTestApp();
  app = harness.app;

  const auth = app.get(AuthService);
  const users = app.get(IdentityRepository);
  const restricted = await users.findUserByEmail("restricted@example.com");
  if (!restricted) throw new Error("seed user restricted@example.com is missing");
  const token = await auth.signToken({ ...restricted, mustChangePassword: false });
  cookie = [`mgw_jwt=${token}`];

  upstream = RUN;
  await app.get(RegistryRepository).upsertUpstream(upstream, "http://127.0.0.1:9/mcp", "normal");
});

afterAll(async () => {
  if (harness) await harness.close();
});

function get(path: string) {
  return request(app.getHttpServer()).get(path).set("Cookie", cookie);
}

describe("GET /api/breaker-state · 认证、形状与运行时读数", () => {
  it("未登录返回 401", async () => {
    expect((await request(app.getHttpServer()).get("/api/breaker-state")).status).toBe(401);
  });

  it("返回阈值、冷却、服务端时钟与每个上游的一条状态", async () => {
    const res = await get("/api/breaker-state");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      threshold: BREAKER_FAILURE_THRESHOLD,
      cooldownMs: BREAKER_COOLDOWN_MS,
    });
    expect(res.body.generatedAt).toBeTypeOf("number");

    const item = res.body.items.find((row: { upstream: string }) => row.upstream === upstream);
    expect(item).toMatchObject({
      upstream,
      displayName: upstream,
      enabled: true,
      state: "closed",
      consecutiveFailures: 0,
      failureThreshold: BREAKER_FAILURE_THRESHOLD,
      openedAt: null,
      retryAt: null,
      lastProbeAt: null,
      lastEvent: null,
    });
    // Seeded upstreams are reported too; "missing" never means closed.
    expect(res.body.items.some((row: { upstream: string }) => row.upstream === "crm")).toBe(true);
  });

  it("连续失败达阈值后返回 open、倒计时起点与最新事件", async () => {
    const breaker = app.get(BreakerService);
    for (let i = 0; i < BREAKER_FAILURE_THRESHOLD; i++) {
      await breaker.onFailure(upstream, "UPSTREAM_ERROR", "upstream-error");
    }

    const res = await get("/api/breaker-state");
    expect(res.status).toBe(200);
    const item = res.body.items.find((row: { upstream: string }) => row.upstream === upstream);

    expect(item.state).toBe("open");
    expect(item.consecutiveFailures).toBe(BREAKER_FAILURE_THRESHOLD);
    expect(item.openedAt).toBeTypeOf("number");
    expect(item.retryAt).toBe(item.openedAt + BREAKER_COOLDOWN_MS);
    expect(item.lastEvent).toMatchObject({
      upstream,
      from: "closed",
      to: "open",
      reason: "UPSTREAM_ERROR",
    });
  });
});

describe("GET /api/breaker-events · 筛选、分页与总数", () => {
  it("返回 { items, total, page, limit } 信封，并按上游与目标状态筛选", async () => {
    const res = await get(
      `/api/breaker-events?upstream=${encodeURIComponent(upstream)}&state=open&limit=1`,
    );
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 1, limit: 1 });
    expect(res.body.total).toBe(1);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({ upstream, to: "open" });

    const miss = await get(
      `/api/breaker-events?upstream=${encodeURIComponent(upstream)}&state=closed`,
    );
    expect(miss.body.total).toBe(0);
  });

  it("非法查询参数由 Zod 拦成 400", async () => {
    for (const query of ["limit=abc", "page=-1", "from=1.5", "state=bogus"]) {
      const res = await get(`/api/breaker-events?${query}`);
      expect(res.status, query).toBe(400);
      expect(res.body.fields).toBeTruthy();
    }
  });

  it("未登录返回 401", async () => {
    expect((await request(app.getHttpServer()).get("/api/breaker-events")).status).toBe(401);
  });

  it("OpenAPI 文档包含两个路径与筛选参数", async () => {
    const res = await request(app.getHttpServer()).get("/openapi.json");
    expect(res.status).toBe(200);
    expect(res.body.paths).toHaveProperty("/api/breaker-state");
    expect(res.body.paths).toHaveProperty("/api/breaker-events");
    const parameters = res.body.paths["/api/breaker-events"].get.parameters.map(
      (parameter: { name: string }) => parameter.name,
    );
    expect(parameters).toEqual(
      expect.arrayContaining(["upstream", "state", "from", "to", "page", "limit"]),
    );
  });
});
