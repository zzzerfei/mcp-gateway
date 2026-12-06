import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GOVERNANCE_STATE } from "../src/governance/tokens.ts";
import { HealthRepository } from "../src/repositories/health-repository.ts";
import { HealthController } from "../src/routes/health.controller.ts";

let app: INestApplication;

beforeAll(async () => {
  // A deliberately broken DB: health must report 503 rather than crash the
  // process or return a 200 with stale data.
  const module = await Test.createTestingModule({
    controllers: [HealthController],
    providers: [
      { provide: HealthRepository, useValue: { ping: async () => false } },
      { provide: GOVERNANCE_STATE, useValue: { activeSessions: () => 0 } },
    ],
  }).compile();
  app = module.createNestApplication();
  await app.init();
});

afterAll(async () => {
  if (app) await app.close();
});

describe("路由 · 健康检查失败路径", () => {
  it("数据库不可查询时 /api/health 返回 503", async () => {
    const res = await request(app.getHttpServer()).get("/api/health");
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ ok: false, db: "error" });
  });
});
