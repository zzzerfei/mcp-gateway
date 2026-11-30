import { afterEach, describe, expect, it, vi } from "vitest";
import { type ApiRequestError, api } from "./client.ts";

// The API client is the single fetch site. These tests pin the error
// normalisation that every 对接层 relies on: one error type, message from the
// server when available, generic fallback otherwise.

afterEach(() => vi.unstubAllGlobals());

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
});
