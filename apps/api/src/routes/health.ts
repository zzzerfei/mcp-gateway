// Routes layer — the public health probe. Layer rules: see backend-architecture.md.
//
// Unauthenticated by design: an uptime monitor has no credentials, and the body
// reveals nothing beyond "up / database reachable". It is the target of the
// post-release checks in project-guide/operations.md.

import { createRoute, OpenAPIHono } from "@hono/zod-openapi";
import { HealthSchema } from "../schemas/health.ts";
import { checkHealth } from "../services/health-service.ts";

const json = "application/json";

const healthRoute = createRoute({
  method: "get",
  path: "/health",
  tags: ["Health"],
  summary: "健康检查",
  description:
    "Worker 在线且 D1 可查询时返回 200；D1 不可用时返回 503。供 uptime 探针与发布后核对使用。",
  responses: {
    200: { content: { [json]: { schema: HealthSchema } }, description: "健康" },
    503: { content: { [json]: { schema: HealthSchema } }, description: "数据库不可用" },
  },
});

export const healthRoutes = new OpenAPIHono<{ Bindings: Env }>().openapi(healthRoute, async (c) => {
  const health = await checkHealth(c.env.DB);
  return health.ok ? c.json(health, 200) : c.json(health, 503);
});
