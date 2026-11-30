// The health rule at the service seam — no HTTP, so no status codes here.
// The route test owns the 200/503 mapping.
//
// Skeleton, not sample: INSTANTIATE.md keeps this file, so layer ③ still has a
// test after the Todo example is deleted.

import { env } from "cloudflare:test";
import { describe, expect, it, vi } from "vitest";
import { checkHealth } from "../src/services/health-service.ts";
import { brokenD1 } from "./broken-d1.ts";

describe("health service", () => {
  it("reports the database as ok when a query succeeds", async () => {
    expect(await checkHealth(env.DB)).toEqual({ ok: true, db: "ok" });
  });

  it("reports the database as error, and logs it as structured JSON, when a query fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await checkHealth(brokenD1())).toEqual({ ok: false, db: "error" });
    expect(JSON.parse(String(log.mock.calls[0][0]))).toMatchObject({ event: "health.db_error" });

    log.mockRestore();
  });
});
