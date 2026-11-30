// Applies migrations/ to the test D1 once per test file, before any test runs.
//
// applyD1Migrations respects the migrations table, so it is idempotent — and it
// runs inside the isolated-storage stack each file gets, meaning one file's
// schema and data never leak into another's.

import { applyD1Migrations, env } from "cloudflare:test";
import type { D1Migration } from "@cloudflare/vitest-pool-workers";
import { beforeAll } from "vitest";

// As of pool-workers 0.21, `env` from "cloudflare:test" is typed as
// `Cloudflare.Env` (the older `ProvidedEnv` interface is gone), so test-only
// bindings are declared by augmenting that namespace. DB and ASSETS come from
// `wrangler types`, so they track wrangler.jsonc on their own.
declare global {
  namespace Cloudflare {
    interface Env {
      TEST_MIGRATIONS: D1Migration[];
      /** `vars` of wrangler.{staging,production}.jsonc — see vitest.config.ts. */
      DEPLOY_VARS: Record<"staging" | "production", Record<string, unknown>>;
    }
  }
}

beforeAll(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
});
