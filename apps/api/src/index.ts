// Worker entry — app assembly only.
//
// Layering (see .agents/skills/project-guide/backend-architecture.md):
//   routes/        HTTP + OpenAPI declarations
//   services/      business rules, no HTTP types
//   repositories/  the only place SQL lives
//   schemas/       Zod contracts -> validation + types + OpenAPI, one source
//
// `Env` is generated into worker-configuration.d.ts by `wrangler types` from the
// bindings in wrangler.jsonc — declaring it by hand would let the two drift.

import { OpenAPIHono } from "@hono/zod-openapi";
import { Scalar } from "@scalar/hono-api-reference";
import { healthRoutes } from "./routes/health.ts";
import { testSupportRoutes } from "./routes/test-support.ts";

const app = new OpenAPIHono<{ Bindings: Env }>({
  // Schema rejections are turned into the same ApiError shape the rest of the
  // API uses, so a client has exactly one error format to handle. Without this
  // hook, Hono would emit its own default validation body instead.
  defaultHook: (result, c) => {
    if (result.success) return;

    const fields: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const key = issue.path.join(".") || "_";
      // Keep the first message per field; later issues on the same field are
      // usually consequences of the first.
      fields[key] ??= issue.message;
    }

    return c.json({ error: "请求参数校验失败", fields }, 400);
  },
});

app.route("/api", healthRoutes);

// Test-support routes exist ONLY in the E2E stack.
//
// The flag is a wrangler var (E2E_SUPPORT in wrangler.jsonc, absent from
// wrangler.staging.jsonc and wrangler.production.jsonc), so what gets exposed is
// decided by reviewed config rather than an ambient environment variable. The
// guard is per-request because a Worker's env is only available inside fetch.
// test/test-support.test.ts pins both halves: reachable with the var, 404 with
// each deploy config's vars.
app.use("/api/test/*", async (c, next) => {
  if (c.env.E2E_SUPPORT !== "1") return c.json({ error: "未找到该接口" }, 404);
  await next();
});

app.route("/api", testSupportRoutes);

// The machine-readable contract. Generated from the same schemas that validate
// at runtime, so it can never describe an endpoint that does not behave that way.
//
// doc31(), not doc(): doc() emits OpenAPI 3.0 schema syntax even when told
// `openapi: "3.1.0"`, so a nullable field comes out as `nullable: true` — a
// keyword 3.1 removed. Codegen reading the document as 3.1 would then treat
// `dueAt` as non-nullable. doc31() uses the 3.1 generator and emits the correct
// `type: ["integer", "null"]`.
app.doc31("/openapi.json", {
  openapi: "3.1.0",
  info: {
    version: "1.0.0",
    title: "MCP 工具治理网关 API",
    description:
      "Agent 工具调用的治理中间层：统一入口、鉴权、审计、限流。Schema 即契约：校验、类型、文档三者同源。",
  },
  tags: [{ name: "Health", description: "健康检查（uptime 探针）" }],
});

// The human-readable counterpart: an interactive console at /docs. This is the
// backend's analogue of Storybook — you can read every endpoint and call it.
app.get("/docs", Scalar({ url: "/openapi.json", pageTitle: "MCP 工具治理网关 API" }));

// Unknown /api/* paths get the standard error body rather than Hono's text 404.
app.notFound((c) =>
  c.req.path.startsWith("/api/")
    ? c.json({ error: "未找到该接口" }, 404)
    : // Everything else is the SPA; the assets binding handles history-mode fallback.
      c.env.ASSETS.fetch(c.req.raw),
);

app.onError((err, c) => {
  // Never leak stack traces to the client; observability is on in wrangler.jsonc.
  console.error("unhandled API error", err);
  return c.json({ error: "服务器内部错误" }, 500);
});

export default app;
