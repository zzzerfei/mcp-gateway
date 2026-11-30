// GET /api/health at the route-and-contract seam: status codes, body, and the
// published OpenAPI entry. The uptime probe and the post-release checklist in
// project-guide/operations.md depend on exactly this shape.
//
// Skeleton, not sample: INSTANTIATE.md keeps this file.

import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import app from "../src/index.ts";
import { brokenD1 } from "./broken-d1.ts";

const call = (path: string, bindings: Env = env) =>
  app.fetch(new Request(`https://example.com${path}`), bindings);

describe("GET /api/health", () => {
  it("answers 200 with ok + db ok when D1 responds", async () => {
    const res = await call("/api/health");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, db: "ok" });
  });

  it("answers 503 with db error when D1 fails", async () => {
    const res = await call("/api/health", { ...env, DB: brokenD1() });

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ok: false, db: "error" });
  });

  it("is documented in the OpenAPI contract with both outcomes", async () => {
    const doc = (await (await call("/openapi.json")).json()) as {
      paths: Record<string, Record<string, { responses: Record<string, unknown> }>>;
      components: { schemas: Record<string, unknown> };
    };

    expect(Object.keys(doc.paths["/api/health"].get.responses)).toEqual(
      expect.arrayContaining(["200", "503"]),
    );
    expect(doc.components.schemas).toHaveProperty("Health");
  });
});
