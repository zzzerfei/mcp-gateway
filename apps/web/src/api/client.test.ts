import { afterEach, describe, expect, it, vi } from "vitest";
import { api, ApiRequestError, setUnauthorizedHandler } from "./client.ts";

// The API client is the single fetch site. These tests pin the error
// normalisation that every 对接层 relies on: one error type, the server's
// message when available, a generic fallback otherwise, and one 401 policy
// (redirect for expired sessions, not for a failed login).

afterEach(() => {
  vi.unstubAllGlobals();
  setUnauthorizedHandler(null);
});

describe("API client error normalisation", () => {
  it("turns a non-2xx JSON body into ApiRequestError with the server message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: "无权调用该工具", fields: { name: "必填" } }), {
            status: 403,
            headers: { "content-type": "application/json" },
          }),
      ),
    );

    await expect(api.get("/tools")).rejects.toMatchObject({
      name: "ApiRequestError",
      status: 403,
      message: "无权调用该工具",
      fields: { name: "必填" },
    } satisfies Partial<ApiRequestError>);
  });

  it("reads the NestJS exception shape ({ message, error })", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              message: "首次登录请先修改密码",
              error: "Precondition Failed",
              statusCode: 412,
            }),
            { status: 412, headers: { "content-type": "application/json" } },
          ),
      ),
    );

    await expect(api.get("/keys")).rejects.toMatchObject({
      status: 412,
      message: "首次登录请先修改密码",
    });
  });

  it("falls back to a generic message when the error body is not JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<html>502</html>", { status: 502 })),
    );
    await expect(api.get("/health")).rejects.toMatchObject({
      status: 502,
      message: "请求失败（502）",
    });
  });

  it("returns undefined for 204 and parses JSON for 200", async () => {
    const del = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", del);
    await expect(api.del("/keys/1")).resolves.toBeUndefined();

    const get = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal("fetch", get);
    await expect(api.get("/health")).resolves.toEqual({ ok: true });
  });

  it("text() returns the CSV body and still normalizes a failed export", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("ts,time\n1,2026-12-05T02:41:58.000Z\n", { status: 200 })),
    );
    await expect(api.text("/audit/export?result=forbidden")).resolves.toContain("ts,time");

    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () => new Response(JSON.stringify({ error: "导出超过 100000 行" }), { status: 400 }),
      ),
    );
    await expect(api.text("/audit/export")).rejects.toMatchObject({
      status: 400,
      message: "导出超过 100000 行",
    });
  });
});

describe("API client auth wiring", () => {
  it("sends cookies on every request", async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await api.get("/auth/me");

    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.credentials).toBe("include");
  });

  it("calls the unauthorized handler for a 401 outside /auth", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ message: "未登录" }), { status: 401 })),
    );
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);

    await expect(api.get("/stats/overview")).rejects.toBeInstanceOf(ApiRequestError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it("does not redirect on a failed login", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: "登录失败", reason: "invalid" }), {
            status: 401,
            headers: { "content-type": "application/json" },
          }),
      ),
    );
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);

    await expect(
      api.post("/auth/login/password", { email: "a@b.c", password: "x" }),
    ).rejects.toMatchObject({ status: 401, reason: "invalid" });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});
