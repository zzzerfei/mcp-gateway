// Test-support routes. NOT mounted in production.
//
// The E2E layer needs each spec to start from a known-empty database. Doing
// that through the public API is not possible: deleting every todo leaves the
// activity log behind (by design — it is history), so the feed accumulates rows
// across specs and assertions start matching several elements at once.
//
// Rather than let tests reach into D1 directly (which would couple them to the
// table structure and bypass the layering), the reset is a route: it goes through
// the same stack as everything else, and it is only reachable when enabled.

import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import { truncateAll } from "../repositories/test-support-repository.ts";

const resetRoute = createRoute({
  method: "post",
  path: "/test/reset",
  tags: ["Test support"],
  summary: "清空所有表（仅测试环境）",
  description: "只在 E2E_SUPPORT=1 时可达；生产配置不带这个 var，因此返回 404。",
  responses: {
    204: { description: "已清空" },
  },
});

export const testSupportRoutes = new OpenAPIHono<{ Bindings: Env }>().openapi(
  resetRoute,
  async (c) => {
    await truncateAll(c.env.DB);
    return c.body(null, 204);
  },
);
