import { join } from "node:path";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-pool-workers";
import { defineConfig } from "vitest/config";
import { experimental_readRawConfig } from "wrangler";

// Migrations are read from migrations/ and handed to the test worker as a
// binding, so tests run the real schema instead of a hand-maintained duplicate
// that would drift the first time the schema changed.
//
// API note: as of @cloudflare/vitest-pool-workers 0.21 the old
// `defineWorkersConfig` + "./config" subpath is gone — the pool is now a Vite
// plugin (`cloudflareTest`) applied to an ordinary vitest config, and
// `singleWorker` is no longer an option.
const migrations = await readD1Migrations(join(import.meta.dirname, "migrations"));

// The `vars` each DEPLOY config would give the Worker, read from the real files.
// test/test-support.test.ts runs the app with them and asserts the reset route
// 404s — so adding E2E_SUPPORT to a deploy config fails the suite instead of
// shipping a "truncate every table" endpoint. Read here (node) because the
// tests themselves run inside workerd, which has no filesystem.
const deployVars = Object.fromEntries(
  ["staging", "production"].map((name) => [
    name,
    experimental_readRawConfig({ config: join(import.meta.dirname, `wrangler.${name}.jsonc`) })
      .rawConfig.vars ?? {},
  ]),
);

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: {
        // TEST_MIGRATIONS: consumed by test/apply-migrations.ts in beforeAll.
        // DEPLOY_VARS: see deployVars above.
        bindings: { TEST_MIGRATIONS: migrations, DEPLOY_VARS: deployVars },
      },
    }),
  ],
  test: {
    include: ["test/**/*.test.ts"],
    setupFiles: ["./test/apply-migrations.ts"],
  },
});
