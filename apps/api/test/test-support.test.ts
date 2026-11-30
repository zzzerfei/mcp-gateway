// The test-support guard, tested at the route-and-contract seam.
//
// POST /api/test/reset truncates every table. It must be reachable in the local
// E2E stack and unreachable everywhere that is deployed. Both halves are
// asserted, and the "unreachable" half runs the app with the vars the REAL
// deploy configs define (read by vitest.config.ts), so this fails if someone
// adds E2E_SUPPORT to wrangler.staging.jsonc or wrangler.production.jsonc.
//
// Skeleton, not sample: INSTANTIATE.md keeps this file.

import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import app from "../src/index.ts";

const reset = (bindings: Env) =>
  app.fetch(new Request("https://example.com/api/test/reset", { method: "POST" }), bindings);

/** The test env with E2E_SUPPORT removed and `vars` laid over it. */
function envWith(vars: Record<string, unknown>): Env {
  const { E2E_SUPPORT: _dropped, ...rest } = env;
  return { ...rest, ...vars } as unknown as Env;
}

describe("POST /api/test/reset", () => {
  it("is reachable when E2E_SUPPORT=1 (wrangler.jsonc, the local stack)", async () => {
    const res = await reset(env);

    expect(res.status).toBe(204);
  });

  it("404s with the uniform error body when E2E_SUPPORT is absent", async () => {
    const res = await reset(envWith({}));

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "未找到该接口" });
  });

  it.each(["staging", "production"] as const)(
    "404s with the vars wrangler.%s.jsonc deploys",
    async (name) => {
      const vars = env.DEPLOY_VARS[name];

      expect(vars).not.toHaveProperty("E2E_SUPPORT");
      expect((await reset(envWith(vars))).status).toBe(404);
    },
  );
});
