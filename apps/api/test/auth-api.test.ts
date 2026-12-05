import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.ts";
import { seed } from "../src/seed.ts";
import { cookieHeader, createTestApp, type TestApp } from "./test-app.ts";

let harness: TestApp;
let app: INestApplication;
const config = loadConfig();

beforeAll(async () => {
  await seed();
  harness = await createTestApp();
  app = harness.app;
});

afterAll(async () => {
  if (harness) await harness.close();
});

describe("路由 · 健康与鉴权（真实 Postgres）", () => {
  it("GET /api/health 在库可查时返回 200", async () => {
    const res = await request(app.getHttpServer()).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, db: "ok" });
  });

  it("GET /api/metrics 含事件循环延迟指标", async () => {
    const res = await request(app.getHttpServer()).get("/api/metrics");
    expect(res.status).toBe(200);
    expect(res.body.eventLoop).toHaveProperty("p99Ms");
  });

  it("验证码错误码拒绝、正确码登录成功并写 httpOnly Cookie", async () => {
    const server = app.getHttpServer();
    const sent = await request(server)
      .post("/api/auth/send-code")
      .send({ email: config.bootstrapEmail });
    expect(sent.status).toBe(200);
    const devCode = sent.body.value?.devCode ?? "";
    expect(devCode).toMatch(/^\d{6}$/);

    const wrong = await request(server)
      .post("/api/auth/login/code")
      .send({ email: config.bootstrapEmail, code: devCode === "000000" ? "111111" : "000000" });
    expect(wrong.status).toBe(401);

    const logged = await request(server)
      .post("/api/auth/login/code")
      .send({ email: config.bootstrapEmail, code: devCode });
    expect(logged.status).toBe(200);
    const cookies = cookieHeader(logged);
    expect(cookies.some((value) => value.startsWith("mgw_jwt="))).toBe(true);
    expect(/HttpOnly/i.test(String(logged.headers["set-cookie"] ?? ""))).toBe(true);
  });

  it("未登录访问管理 API 401；首次登录强制改密；登出后旧 JWT 失效", async () => {
    const server = app.getHttpServer();
    expect((await request(server).get("/api/keys")).status).toBe(401);

    const logged = await request(server)
      .post("/api/auth/login/password")
      .send({ email: config.bootstrapEmail, password: config.bootstrapPassword });
    expect(logged.status).toBe(200);
    const cookies = cookieHeader(logged);

    // Bootstrap owner is forced to change the temporary password first.
    expect((await request(server).get("/api/keys").set("Cookie", cookies)).status).toBe(412);
    const changed = await request(server)
      .post("/api/auth/change-password")
      .set("Cookie", cookies)
      .send({
        currentPassword: config.bootstrapPassword,
        newPassword: "a-brand-new-password-2026",
      });
    expect(changed.status).toBe(200);
    const freshCookies = cookieHeader(changed);
    expect((await request(server).get("/api/keys").set("Cookie", freshCookies)).status).toBe(200);

    const logout = await request(server).post("/api/auth/logout").set("Cookie", freshCookies);
    expect(logout.status).toBe(200);
    expect((await request(server).get("/api/auth/me").set("Cookie", freshCookies)).status).toBe(
      401,
    );
  });

  it("API Key 进不了 /api/*（双通道隔离）", async () => {
    const server = app.getHttpServer();
    const res = await request(server).get("/api/keys").set("Authorization", "Bearer mgw_live_fake");
    expect(res.status).toBe(401);
  });
});
